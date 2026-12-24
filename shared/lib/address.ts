/**
 * Changes the address in the bar without a new history entry, for example to take a sign-in answer out of it.
 *
 * It waits one microtask. On a full page load this is called before Next.js has patched `replaceState`, and a call
 * then would throw away Next's data on the entry: Back would later load the whole page again. Once patched, Next
 * copies its data itself and takes the new address as its own, but only when the state lacks its mark, so the mark
 * is left out here. What others keep on the entry stays. The bundled apps have no Next.js, and lose nothing.
 */
export function replaceAddress(url: string) {
  queueMicrotask(() => {
    const { __NA, __PRIVATE_NEXTJS_INTERNALS_TREE, ...ours } = window.history.state ?? {};
    window.history.replaceState(ours, "", url);
  });
}
