---
name: jubeline-team
description: Small team check for Jubeline that looks at the whole app from three sides (architect, product person, doubter) and reports what works, what does not and at most three ideas worth doing. Use it whenever the user asks "what should we add or improve", "what's next", "check the architecture", "is the app healthy", "what works and what doesn't", "is this idea worth it", "what can we remove" or "team check", even without the word "team". For "is this safe" or a security check use jubeline-security instead.
---

# Jubeline team check

Find the few things that would really make Jubeline better, prove them, and say honestly what does not work. Jubeline is a small project and should stay small. "Nothing needs changing" is a good answer.

By default, only report. Do not edit files, open PRs or post anything.

## 1. Start

1. Read `docs/decisions.md`. What is settled there stays settled, and a dropped idea comes back only with a new reason that you can name.
2. Check that the code is current: `git fetch origin main`, then `git log --oneline HEAD..origin/main`. If that lists commits, read from `origin/main`. If your copy has work that is not in `main` yet, say so in the hand-over.
3. List the open pull requests: `gh api "repos/sayron123/jubeline/pulls?state=open" --jq '.[]|"\(.number) \(.title)"'` (`gh pr` does not work in the cloud). Someone may already be changing what you are about to suggest. Look again just before the hand-over.
4. Pick the size. A question about one idea or one area needs only that part. "Team check" means the whole app.

## 2. Three points of view

If you can start subagents, give each view its own, read-only (`Explore` fits). Run the first two together, then give both lists to the doubter. Without subagents, do them one after the other. Tell each one its view, the proof rule below, the decisions page, and to return at most five points, so the doubter can check each one.

**Architect:** is the code easy and safe to change?

- The largest files, the same logic in two places, and parts that could go.
- What breaks most: files that many recent `fix` commits touch.
- Slow parts: work on every frame or every second, large downloads, calls that wait for each other.
- Rules in `AGENTS.md` that the code breaks.

**Product person:** what would a user notice?

- Go through the main ways of use: find a song, play it, save it, come back later, use it on a phone, connect a phone to the PC.
- What is missing, confusing, says something untrue in `content/docs`, or could be removed.
- Use the running app in a browser if you can, also when things go wrong: a blocked song, no search results, no connection. Reading alone misses this. If YouTube is blocked, use a pretend player and pretend search from a temporary folder, and say so. If you only read the code, say that.

**Doubter:** are the other two wrong?

- Open every file and run every command they name. Drop what does not hold.
- Look for the reason it is like this: the decisions page, `git log -S`, the PR text.
- Check ideas about playing, showing, saving or searching videos against YouTube's current [developer policies](https://developers.google.com/youtube/terms/developer-policies) and [player rules](https://developers.google.com/youtube/player_parameters). If you can't open them, search the web with results only from `developers.google.com`, and say that you read a summary. Do not answer from memory.
- Ask what each idea costs to keep, and who would miss it if we never did it.
- Say what is not worth doing, and why.

Security belongs to the `jubeline-security` skill. If you come across a possible hole, tell the user to run it, and do not write the steps down anywhere public.

## 3. Proof

Every claim needs one of these, or it is called a **guess**:

- a file and line,
- a command and what it showed,
- a source with a link.

"The file is long" is a fact. "The file is a problem" needs an example, such as a bug that came from it. A passing test proves only what the test checks.

## 4. Hand-over

This is all the user gets. Use simple English, short sentences, and one page at most. No file tour, no list of everything you read.

- **What I did:** one or two sentences, with the commit you looked at.
- **What works, and how I know:** only what you checked now, or what the decisions page says with its "how sure".
- **What does not work:** each with its proof.
- **Suggestions:** at most three, best first. Each has: why, the smallest version, the size (small: under an hour, medium: a day, large: more), the risk, and what could go wrong. Removing something counts. None is fine.
- **Not worth doing:** one line for each idea the doubter stopped.
- **Not tested:** what nobody tried.
- **What I need from you:** the one decision to make, or "nothing".

## 5. When the user says yes

Yes to one item means that item only. Make one PR for each, with the smallest version. Update `docs/decisions.md` in the same PR if a choice changed. Never merge, tag, release, or change Vercel, Supabase or Google settings. Those stay with the owner.

## In the cloud

Start a cloud session on this repository and ask for a "team check". The skill comes with the repository.

- Use Node 24, as CI does (`node -v`). On Node 22 two API tests fail only because Node prints an extra warning. This works without changing the machine: `npx -y -p node@24 npm test`. Run `npm ci` first.
- Other checks are in `.github/workflows/ci.yml`. Run only those that prove something you claim.
- If other work goes on in the same folder, install and build in a copy, so nothing changes under it.

A cloud session can't check a real phone, real sign-in, real YouTube playback, the Windows or Mac app, or how it feels to use. Put these under **Not tested**, or ask the owner to try one exact thing.
