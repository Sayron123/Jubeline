<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Effects

Do not add `useEffect` or `useLayoutEffect`. Use, in this order:

- a value worked out while rendering
- the event handler that caused the change
- `useSyncExternalStore` for browser state, stores and subscriptions
- a `key` that resets a component's state
- a React 19 ref callback that returns a cleanup, for work on a DOM node

`shared/effects.test.ts` fails when the number of calls in `features/`, `app/` and `shared/` goes above 25.

## Website and apps

`app/` is the hosted website and API on Next.js. `spa/` is the UI bundled into the desktop and mobile apps, built with Vite. Both use `features/`, `shared/` and `styles/`, so code there must work in both:

- Import `Link`, `usePath` and `Redirect` from `@/shared/nav`, never from `next/*`.
- Call API routes with `api()` and build links to the hosted site with `siteUrl()`, both from `@/shared/lib/site`.
- A new variable that the browser reads must also be listed in `spa/vite.config.ts`. Only public values belong there.

## Decisions

`docs/decisions.md` says what we chose, why, and what we will not build. Read it before you suggest or change how something works. A PR that changes one of those choices also updates that page.
