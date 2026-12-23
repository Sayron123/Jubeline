package com.sayron123.jubeline;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import androidx.core.content.IntentCompat;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;

/**
 * Updates the app from its own GitHub releases. The page takes no part in what is installed: the addresses are
 * fixed here, and a file is only handed to Android when it is this app, signed with the same certificate, and newer.
 * Android checks the same again and always asks the person first.
 *
 * Calls fail with one of the words features/update/updater.ts knows: offline, failed, bad, allow, blocked, cancelled.
 */
@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {

    private static final String RELEASE = "https://github.com/Sayron123/Jubeline/releases/latest/download/";
    private static final String MANIFEST = RELEASE + "latest.json";
    private static final String APK = RELEASE + "jubeline.apk";
    private static final int MAX_MANIFEST = 64 * 1024;
    private static final long MAX_APK = 300L * 1024 * 1024;

    private final AtomicBoolean busy = new AtomicBoolean();
    private BroadcastReceiver receiver;

    /** Why an update stopped, as the word the page gets. */
    private static class Stop extends Exception {

        Stop(String word) {
            super(word);
        }
    }

    /** Clears a download that was cut off when the app was closed. */
    @Override
    public void load() {
        file().delete();
    }

    @Override
    protected void handleOnDestroy() {
        forget();
    }

    /** Resolves with the installed version and the text of the newest release's manifest, which the page reads. */
    @PluginMethod
    public void check(PluginCall call) {
        new Thread(() -> {
            try {
                HttpsURLConnection web = open(MANIFEST);
                try (InputStream in = web.getInputStream()) {
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    for (int n; (n = in.read(buf)) > 0; ) {
                        out.write(buf, 0, n);
                        if (out.size() > MAX_MANIFEST) throw new Stop("failed");
                    }
                    call.resolve(installed().put("manifest", new String(out.toByteArray(), StandardCharsets.UTF_8)));
                } finally {
                    web.disconnect();
                }
            } catch (Exception e) {
                call.reject(word(e));
            }
        }).start();
    }

    /** Resolves with the installed version, without using the network. */
    @PluginMethod
    public void current(PluginCall call) {
        try {
            call.resolve(installed());
        } catch (Exception e) {
            call.reject("failed");
        }
    }

    /** Opens Android's "Install unknown apps" page for Jubeline. Resolves with { ok } when the person comes back. */
    @PluginMethod
    public void allow(PluginCall call) {
        Uri app = Uri.parse("package:" + getContext().getPackageName());
        try {
            startActivityForResult(call, new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, app), "allowed");
        } catch (Exception e) {
            call.reject("failed");
        }
    }

    @ActivityCallback
    private void allowed(PluginCall call, ActivityResult result) {
        if (call != null) call.resolve(new JSObject().put("ok", mayInstall()));
    }

    /**
     * Downloads, checks and hands over the newest release. Sends "progress" events: { percent } while it downloads,
     * then { confirm: true } when Android's own question is on screen. A success ends the app, so it seldom resolves.
     */
    @PluginMethod
    public void install(PluginCall call) {
        if (!mayInstall()) {
            call.reject("allow");
            return;
        }
        if (!busy.compareAndSet(false, true)) {
            call.reject("failed");
            return;
        }
        new Thread(() -> {
            File apk = file();
            try {
                download(apk);
                verify(apk);
                commit(apk, call);
            } catch (Exception e) {
                call.reject(word(e));
            } finally {
                apk.delete(); // the installer has its own copy by now
                busy.set(false);
            }
        }).start();
    }

    private boolean mayInstall() {
        return getContext().getPackageManager().canRequestPackageInstalls();
    }

    private File file() {
        return new File(getContext().getCacheDir(), "update.apk");
    }

    /** A network failure means offline. Everything unexpected is just a failure. */
    private static String word(Exception e) {
        if (e instanceof Stop) return e.getMessage();
        return e instanceof IOException ? "offline" : "failed";
    }

    private JSObject installed() throws PackageManager.NameNotFoundException {
        PackageInfo app = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
        return new JSObject().put("version", app.versionName).put("code", PackageInfoCompat.getLongVersionCode(app));
    }

    /** Opens an address and follows GitHub's redirect. Java never follows one from HTTPS to HTTP. */
    private static HttpsURLConnection open(String url) throws IOException, Stop {
        HttpsURLConnection web = (HttpsURLConnection) new URL(url).openConnection();
        web.setConnectTimeout(15_000);
        web.setReadTimeout(30_000);
        if (web.getResponseCode() != 200) {
            web.disconnect();
            throw new Stop("failed");
        }
        return web;
    }

    private void download(File apk) throws IOException, Stop {
        HttpsURLConnection web = open(APK);
        long total = web.getContentLengthLong();
        // Android's installer makes a second copy.
        if (total > MAX_APK || apk.getParentFile().getUsableSpace() < 2 * Math.max(total, 0)) {
            web.disconnect();
            throw new Stop("failed");
        }
        try (InputStream in = web.getInputStream(); OutputStream out = new FileOutputStream(apk)) {
            byte[] buf = new byte[64 * 1024];
            long got = 0;
            int last = -1;
            for (int n; (n = in.read(buf)) > 0; ) {
                out.write(buf, 0, n);
                got += n;
                if (got > MAX_APK) throw new Stop("failed");
                int percent = total > 0 ? (int) Math.min(100, (got * 100) / total) : 0;
                if (percent != last) notifyListeners("progress", new JSObject().put("percent", last = percent));
            }
            if (total > 0 && got != total) throw new IOException("cut off");
        } finally {
            web.disconnect();
        }
    }

    /** Lets a file through only when it is this app, signed by the same maker, and newer than the installed one. */
    @SuppressWarnings("deprecation") // GET_SIGNATURES: the only flag before Android 9, and Android 9 needs it for files
    private void verify(File apk) throws PackageManager.NameNotFoundException, Stop {
        int flags = PackageManager.GET_SIGNATURES;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) flags |= PackageManager.GET_SIGNING_CERTIFICATES;
        PackageManager packages = getContext().getPackageManager();
        PackageInfo mine = packages.getPackageInfo(getContext().getPackageName(), flags);
        PackageInfo next = packages.getPackageArchiveInfo(apk.getPath(), flags);
        if (next == null || !mine.packageName.equals(next.packageName)) throw new Stop("bad");
        Set<Signature> signers = signers(mine);
        if (signers.isEmpty() || !signers.equals(signers(next))) throw new Stop("bad");
        if (PackageInfoCompat.getLongVersionCode(next) <= PackageInfoCompat.getLongVersionCode(mine)) throw new Stop("bad");
    }

    @SuppressWarnings("deprecation")
    private static Set<Signature> signers(PackageInfo app) {
        Signature[] found = app.signatures;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && app.signingInfo != null) {
            found = app.signingInfo.getApkContentsSigners();
        }
        return found == null ? new HashSet<>() : new HashSet<>(Arrays.asList(found));
    }

    /** Copies the checked file into an install session and starts it. The answer arrives in listen(). */
    private void commit(File apk, PluginCall call) throws IOException {
        Context context = getContext();
        PackageInstaller installer = context.getPackageManager().getPackageInstaller();
        // Sessions left by an earlier try, such as a question the person walked away from.
        for (PackageInstaller.SessionInfo old : installer.getMySessions()) {
            try {
                installer.abandonSession(old.getSessionId());
            } catch (SecurityException ignored) {} // it has just ended by itself
        }
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(
            PackageInstaller.SessionParams.MODE_FULL_INSTALL
        );
        params.setAppPackageName(context.getPackageName());
        params.setSize(apk.length());
        int id = installer.createSession(params);
        try (PackageInstaller.Session session = installer.openSession(id)) {
            try (InputStream in = new FileInputStream(apk); OutputStream out = session.openWrite("jubeline", 0, apk.length())) {
                byte[] buf = new byte[64 * 1024];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                session.fsync(out);
            }
            String action = context.getPackageName() + ".UPDATE_" + id;
            listen(action, call);
            // Android fills in the answer, so the intent must be mutable. It can only reach this app.
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_MUTABLE;
            Intent answer = new Intent(action).setPackage(context.getPackageName());
            session.commit(PendingIntent.getBroadcast(context, id, answer, flags).getIntentSender());
        } catch (IOException | RuntimeException e) {
            installer.abandonSession(id);
            throw new IllegalStateException(e); // the network is not to blame here
        }
    }

    private synchronized void listen(String action, PluginCall call) {
        forget();
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
                if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                    Intent question = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_INTENT, Intent.class);
                    if (question != null && getActivity() != null) {
                        notifyListeners("progress", new JSObject().put("confirm", true));
                        getActivity().startActivity(question);
                        return;
                    }
                }
                forget();
                if (status == PackageInstaller.STATUS_SUCCESS) call.resolve();
                else call.reject(answer(status, intent));
            }
        };
        ContextCompat.registerReceiver(
            getContext(),
            receiver,
            new IntentFilter(action),
            ContextCompat.RECEIVER_NOT_EXPORTED
        );
    }

    private static String answer(int status, Intent intent) {
        // Android can refuse apps whose maker it has not verified. That also arrives as "aborted".
        if (intent.hasExtra(PackageInstaller.EXTRA_DEVELOPER_VERIFICATION_FAILURE_REASON)) return "blocked";
        if (status == PackageInstaller.STATUS_FAILURE_BLOCKED) return "blocked";
        if (status == PackageInstaller.STATUS_FAILURE_ABORTED) return "cancelled";
        return status == PackageInstaller.STATUS_FAILURE_INVALID ? "bad" : "failed";
    }

    private synchronized void forget() {
        if (receiver != null) getContext().unregisterReceiver(receiver);
        receiver = null;
    }
}
