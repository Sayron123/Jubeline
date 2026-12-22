import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { CALLBACK, RETURN, readCallback } from "./callback.ts";
import { PAGE, SCRIPT } from "./handoff.ts";

const id = "0123456789abcdef".repeat(2);
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const DESKTOP_LINUX = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36";

/** Runs the page's script and reports which part it shows and where its button leads. */
function open(rest: string, userAgent = WINDOWS, maxTouchPoints = 0, path = `${RETURN}/${id}`) {
  const parts = Object.fromEntries(["ready", "phone", "broken", "open"].map((name) => [name, { hidden: true, href: "" }]));
  const { pathname, search } = new URL("https://site.example" + path + rest);
  const steps: string[] = [];
  runInNewContext(SCRIPT, {
    history: { replaceState: (_: null, __: string, to: string) => void steps.push(to) },
    addEventListener: (_: string, ready: () => void) => {
      // Nothing may be shown, or wait for the page, while the code is still in the address.
      assert.deepEqual(steps, [path]);
      ready();
    },
    document: { getElementById: (name: string) => parts[name] },
    location: { pathname, search },
    navigator: { userAgent, maxTouchPoints },
    URLSearchParams,
  });
  return { shown: ["ready", "phone", "broken"].filter((name) => !parts[name].hidden), link: parts.open.href };
}

test("on a computer the button leads to the app with the code", () => {
  for (const [ua, touch] of [[WINDOWS, 0], [WINDOWS, 10], [MAC, 0]] as const) {
    const { shown, link } = open("?code=4c1f-88", ua, touch);
    assert.deepEqual(shown, ["ready"], ua);
    assert.deepEqual(readCallback(link, id), { code: "4c1f-88" });
  }
});

test("a phone or tablet never gets a link to the app", () => {
  const phones: [string, string, number][] = [
    ["iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1", 5],
    ["iPad as a Mac", MAC, 5],
    ["Android phone", "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/149.0.0.0 Mobile Safari/537.36", 5],
    ["Android tablet", "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/149.0.0.0 Safari/537.36", 5],
    ["Android asking for desktop sites", DESKTOP_LINUX, 5],
    ["Android without a touchscreen asking for desktop sites", DESKTOP_LINUX, 0],
    ["Android television", "Mozilla/5.0 (Linux; Android 12; TV) AppleWebKit/537.36 Chrome/149.0.0.0 Safari/537.36", 0],
    ["Chromebook, which runs Android apps", "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/149.0.0.0 Safari/537.36", 0],
    ["unknown", "", 0],
  ];
  for (const [name, ua, touch] of phones)
    for (const rest of ["?code=abc", "?error=access_denied"]) assert.deepEqual(open(rest, ua, touch), { shown: ["phone"], link: "" }, name);
});

test("a refused sign-in goes back to the app too", () => {
  const { link } = open("?error=access_denied&error_description=Visit+evil.example&code=abc");
  assert.equal(link, `${CALLBACK}/${id}?error=access_denied`);
});

test("passes on nothing but the code", () => {
  assert.equal(open("?code=a%26next%3Dx%23y&state=s&access_token=t").link, `${CALLBACK}/${id}?code=a%26next%3Dx%23y`);
});

test("shows no button without a code or with a wrong id", () => {
  for (const got of [open(""), open("?code="), open("#access_token=a&refresh_token=b"), open("?code=abc", WINDOWS, 0, `${RETURN}/x`), open("?code=abc", WINDOWS, 0, `${RETURN}/${id}/more`)])
    assert.deepEqual(got, { shown: ["broken"], link: "" });
});

test("the page shows nothing until its script has decided, and holds no link of its own", () => {
  assert.equal(PAGE.match(/<section id="\w+" hidden>/g)?.length, 3);
  assert.ok(!PAGE.replace(SCRIPT, "").includes(CALLBACK));
  assert.ok(!SCRIPT.includes("</"));
});
