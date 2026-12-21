const raw = (process.env.APP_URL || "").trim();
if (!/^https:\/\/[\w.-]+(:\d+)?\/?$/i.test(raw)) {
  throw new Error("Set APP_URL to a single HTTPS origin.");
}

module.exports = {
  appId: "com.sayron123.jubeline",
  appName: "Jubeline",
  webDir: "shell",
  loggingBehavior: "none",
  server: {
    url: new URL(raw).origin,
    appStartPath: "/player",
    cleartext: false
  },
  android: { allowMixedContent: false },
  ios: { contentInset: "automatic" }
};
