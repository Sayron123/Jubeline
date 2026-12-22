import { api } from "@/shared/lib/site";

export type Guide = { title: string; href: string; body: string };

let loading: Promise<Guide[] | null> | null = null;

/**
 * Loads the guides from the site, once, the first time the Docs pop-up opens.
 * Never rejects: `null` means they could not be loaded, and the next call tries again.
 */
export function loadGuides(): Promise<Guide[] | null> {
  loading ??= api("/api/docs")
    .then((res) => (res.ok ? (res.json() as Promise<{ guides: Guide[] }>) : Promise.reject(new Error(String(res.status)))))
    .then((data) => (Array.isArray(data.guides) && data.guides.length ? data.guides : Promise.reject(new Error("empty"))))
    .catch(() => {
      loading = null;
      return null;
    });
  return loading;
}
