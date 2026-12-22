import { api } from "@/shared/lib/site";
import { makeLoader } from "./loader";

export type { Guide } from "./loader";

const guides = makeLoader(() => api("/api/docs"));

/** Loads the guides from the site the first time the Docs pop-up needs them. */
export const loadGuides = guides.load;

/** Call from an event (opening the pop-up, "Try again") to allow a new request after a failure. */
export const retryGuides = guides.retry;
