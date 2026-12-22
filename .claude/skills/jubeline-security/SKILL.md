---
name: jubeline-security
description: OWASP-based security check made for Jubeline (Next.js site and API, Supabase, Tauri desktop app, Capacitor phone apps, Puff AI). Use it before opening a PR that touches sign-in, accounts, API routes, SQL or permissions, pairing and the phone remote, API keys, AI calls, links that open the app, the desktop bridge, dependencies or CI, and before every release. Also use it when the user asks "is this safe", "security check", "OWASP", "threat" or "can someone hack this".
---

# Jubeline security check

Find real ways to harm Jubeline's users or its owner, prove them, and say what was not checked. No check can promise an app is safe, so never write "secure" or "no threats".

## Pick the size

- **PR check:** read `git diff origin/main...HEAD`, plus every caller of what changed. Do the sections below that the change touches.
- **Release check:** do every section on the whole code, then "Commands".

Use a Deep model (Opus, high effort) for sign-in, permissions, SQL and pairing. A Standard model (Sonnet) is enough for the rest.

## What must not happen

1. Someone reads, changes or deletes another person's account, library or settings.
2. Someone takes over a sign-in, or controls a player they were not invited to.
3. A key leaks: the service role key, the owner's YouTube or Gemini key, or a user's own keys.
4. One person uses up a shared daily limit, so a feature stops for everyone.
5. A web page or a song title gets the desktop app to run native commands it should not.

## Where to look

| Area | Files | Check |
|---|---|---|
| API routes | `app/api/*/route.ts`, `proxy.ts`, `shared/lib/cors.ts` | Every input has a type, a size limit and a format. Every route that spends a shared key has a per-person **and** a total daily limit. Compare routes with each other: a limit on one is often missing on its neighbour. |
| Who is calling | `features/auth/identity.ts`, `app/api/account/route.ts` | The user id comes from the verified token, never from the request. Deleting needs a live session and a matching confirmation. |
| Database | `supabase/migrations/*.sql` | Each table has row level security, and policies compare the owner with `auth.uid()`, including `with check` for writes. Each `security definer` function sets `search_path = ''`, checks the caller, and is revoked from `public` and `anon`. Anonymous guests also have the `authenticated` role, so ask of each grant: "is this fine for a guest?" |
| Sign-in return | `features/auth/`, `app/auth/`, `desktop/src-tauri/src/link.rs` | Codes are single use, tied to the device that asked, and removed from the address. Never accept `com.sayron123.jubeline://` as a Supabase redirect address: any phone app can claim that scheme and take the account. |
| Pairing and remote | `claim_pair_code`, `create_pair_code`, `features/remote/` | Codes expire, work once and limit guesses. A limit shared by everyone can itself be used to lock everyone out. Messages from a phone are checked before the player acts on them. |
| Keys | `features/auth/keys.ts`, `headers.ts`, `personal.ts`, `desktop/src-tauri/src/keys.rs` | Keys travel only in headers over HTTPS, and never in addresses, logs, errors or `/api/health`. Nothing secret is listed in `spa/vite.config.ts` or starts with `NEXT_PUBLIC_`. |
| Puff AI | `features/puff/`, `app/api/puff/route.ts` | Song titles and channel names are written by strangers. Whatever they say, Puff can only do the listed player actions. Answers are shown as text, never as HTML. |
| Desktop bridge | `desktop/src-tauri/tauri.conf.json`, `permissions/`, `src/*.rs` | Only bundled pages can call commands. A new command or window gets the fewest permissions it needs. Rust checks every argument again. |
| Browser protection | `next.config.ts`, `spa/index.html`, `tauri.conf.json` | A content security policy, `frame-ancestors`, `nosniff` and a referrer policy are set and still let YouTube play. No `dangerouslySetInnerHTML`, `innerHTML` or `eval`. Each `message` listener checks who sent the message (`origin` or `source`). |
| Build and release | `.github/workflows/`, lock files, `docker/` | Actions are pinned to a full commit, permissions are the smallest possible, and secrets are not available to pull requests. |

## OWASP lists

Use these so nothing is skipped, not as a form to fill in. Write "not affected" only with a reason.

- **Web, Top 10:2025:** A01 Broken Access Control (includes server-side request forgery), A02 Security Misconfiguration, A03 Software Supply Chain Failures, A04 Cryptographic Failures, A05 Injection, A06 Insecure Design, A07 Authentication Failures, A08 Software or Data Integrity Failures, A09 Security Logging and Alerting Failures, A10 Mishandling of Exceptional Conditions (does it fail closed when Supabase is down?).
- **AI, LLM Top 10:2025:** LLM01 Prompt Injection, LLM02 Sensitive Information Disclosure, LLM05 Improper Output Handling, LLM06 Excessive Agency and LLM10 Unbounded Consumption matter most for Puff.
- **Phone apps, MASVS:** STORAGE, CRYPTO, AUTH, NETWORK, PLATFORM, CODE, PRIVACY.

Check https://owasp.org/Top10/ and https://genai.owasp.org/llm-top-10/ for newer editions before a release check.

## Commands

Run from the repository root:

```sh
npm audit
npm --prefix desktop audit
npm --prefix mobile audit
python .claude/skills/jubeline-security/scripts/rust_deps.py
curl -sI https://jubeline.vercel.app/player
npm test
```

An alert is only a finding if the package reaches users. Check before reporting it:

- npm: run the audit again with `--omit=dev`. If it is then clean, only build tools are affected.
- Rust: in `desktop/src-tauri`, run `cargo tree --locked --target x86_64-pc-windows-msvc -i <package>`, then the same for `aarch64-apple-darwin` and `x86_64-apple-darwin`. "Nothing to print" means that app does not contain it.
- Read the notice. "Unmaintained" is not a hole.
- Never run `npm audit fix --force`. It can swap in a very old version.

## Rules

- Prove a finding with a small local test that uses a fake `fetch` and made-up keys. Delete the test after, or turn it into a regression test with the fix.
- Do not attack, flood or sign in to the live site. Reading public headers is fine. Never touch a live Supabase project.
- If you find a real secret, do not repeat it. Give the file and tell the user to replace it now.
- Before reporting, try to prove yourself wrong. Look for a check elsewhere that already stops it.
- Report first. Change code only if the task is to fix it.

## Threat levels

| Level | Meaning | What to do |
|---|---|---|
| **High** | A stranger can get into accounts, keys or private data | Do not merge or release |
| **Medium** | A stranger can stop a feature for everyone, or a user is harmed after an unlikely step | Fix before the next release |
| **Low** | Extra protection is missing, with no known way to use it | Put it on the list |

**Pass** means no open High or Medium.

## Report

Start with the result: **Pass** or **Not yet**, and how many of each level. Then, for each finding, worst first:

- **Level and title**, and the OWASP number
- **Where:** `file:line`
- **How it happens:** who does what, and what goes wrong
- **Proof:** what you ran and what it showed, or "suspected, from reading"
- **Fix:** the smallest change that stops it

End with **Not checked**: real sign-in, live database settings, real phones, or whatever applies. In a PR, put this under "Verification" in the body. If the hole is live now, leave out the steps to use it, because the repository is public.
