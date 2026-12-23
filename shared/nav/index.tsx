"use client";

import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, type ComponentProps } from "react";

/*
 * Navigation for code shared by the website and the bundled apps. This is the website version.
 * spa/vite.config.ts swaps in spa/nav.tsx, which exports the same names.
 */

export type LinkProps = ComponentProps<"a"> & { href: string };

export function Link(props: LinkProps) {
  return <NextLink {...props} />;
}

export function usePath(): string {
  return usePathname();
}

/** Opens a page as a link would, after something else is done. */
export function useGo(): (to: string) => void {
  const router = useRouter();
  return useCallback((to) => router.push(to), [router]);
}

/** Replaces the current page once this is on screen. */
export function Redirect({ to }: { to: string }) {
  const router = useRouter();
  const go = useCallback(() => {
    router.replace(to);
    return () => {}; // without a cleanup React calls this again on unmount
  }, [router, to]);
  return <span hidden ref={go} />;
}
