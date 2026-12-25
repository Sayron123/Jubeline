import { CALLBACK } from "./callback.ts";

/*
 * The page of the hosted site that a browser sign-in for the desktop app ends on. It hands the code to the
 * installed app. app/auth/return/[id]/route.ts serves it. The Android app never needs it: it gets the address before
 * this page opens (SignInPlugin.java). A phone that does show it could not be sure which app asked.
 *
 * On a phone, a malicious app can start a sign-in in Jubeline's name and wait for the code, so there:
 * - The code leaves the address at once. An app that opened this tab can read the address through a button
 *   it adds to the browser.
 * - The page never builds the app's link, which any app can claim. A computer is recognized by what it is,
 *   not by "not a phone": an iPad says it is a Mac, but it reports touch. Android devices can say they are
 *   desktop Linux, so Linux is refused. There is no Linux app to open.
 */
export const SCRIPT = `(() => {
  const { pathname, search } = location;
  history.replaceState(null, "", pathname);
  const show = (id) => { document.getElementById(id).hidden = false; };
  const ua = navigator.userAgent;
  const computer = /Windows NT/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints === 0);
  addEventListener("DOMContentLoaded", () => {
    if (!computer) return show("phone");
    const id = pathname.split("/").pop();
    const params = new URLSearchParams(search);
    const error = params.get("error_code") || params.get("error");
    const answer = error ? "error=" + encodeURIComponent(error) : params.get("code") && "code=" + encodeURIComponent(params.get("code"));
    if (!answer || !/^[0-9a-f]{32}$/.test(id)) return show("broken");
    document.getElementById("open").href = ${JSON.stringify(CALLBACK)} + "/" + id + "?" + answer;
    show("ready");
  });
})();`;

export const STYLE = `
:root { color-scheme: dark; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; color: #fff; background: linear-gradient(160deg, #3b2a63, #14306b); font: 16px/1.5 system-ui, sans-serif; }
main { box-sizing: border-box; width: min(440px, calc(100vw - 32px)); padding: 32px 28px; border: 1px solid #ffffff2e; border-radius: 24px; background: #1c1640; text-align: center; }
img { height: 64px; }
h1 { margin: 20px 0 8px; font-size: 22px; }
p { margin: 0 0 16px; color: #d5d0ea; }
a { display: block; margin: 20px 0; padding: 14px; border-radius: 14px; color: #1a1330; background: linear-gradient(90deg, #b5a4ff, #dd8fd8); font-weight: 700; text-decoration: none; }
a:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
[hidden] { display: none; }
`;

export const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<script>${SCRIPT}</script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Back to Jubeline</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<img src="/logo-j.webp" alt="">
<section id="ready" hidden>
<h1>Go back to Jubeline</h1>
<a id="open">Open Jubeline</a>
<p>Continue only if you just started signing in from the Jubeline app on this computer.</p>
<p>Then you can close this tab.</p>
</section>
<section id="phone" hidden>
<h1>Sign-in could not go back to the app</h1>
<p>Close this page and try again in Jubeline. If it happens again, update Jubeline, or sign in with your email and password.</p>
</section>
<section id="broken" hidden>
<h1>This link is not complete</h1>
<p>Go back to Jubeline and start signing in again.</p>
</section>
<noscript><h1>JavaScript is off</h1><p>Turn it on for this site and reload the page to finish signing in.</p></noscript>
</main>
</body>
</html>`;
