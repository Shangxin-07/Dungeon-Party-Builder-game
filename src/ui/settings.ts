/**
 * The player's own settings (M9.23), kept in this browser only and never in
 * the save, like the other dpb-ui-* keys. The menu (src/ui/Menu.tsx) shows
 * them; the parts of the game they change read them here.
 */
import { LAYOUT_KEYS, readStored, writeStored } from "./stored";

const IDLE_WARN_KEY = "dpb-ui-idle-warn";
const SPEED_KEY = "dpb-ui-watch-speed";
const WIDTH_KEY = "dpb-ui-page-width";

const get = readStored;
const set = writeStored;

/** Whether to ask before a second Next day with nothing done in between (M9.13). */
export const idleWarnOn = (): boolean => get(IDLE_WARN_KEY) !== "off";

export const setIdleWarn = (on: boolean) => set(IDLE_WARN_KEY, on ? null : "off");

/** How fast trips and raids play back, in ms per line. */
export const SPEEDS = { slow: 450, normal: 200, fast: 40 } as const;
export type Speed = keyof typeof SPEEDS;

/** The playback speed a trip or raid starts at. */
export function watchSpeed(): Speed {
  const s = get(SPEED_KEY);
  return s && s in SPEEDS ? (s as Speed) : "normal";
}

export const setWatchSpeed = (s: Speed) => set(SPEED_KEY, s === "normal" ? null : s);

/** Forget which panels and tabs were open; the page reloads to show it. */
export function resetLayout() {
  for (const k of Object.values(LAYOUT_KEYS)) set(k, null);
}

/**
 * How wide the town may spread (M9.24). "normal" stops at 2200px and centres
 * the rest; "full" fills any screen, for very wide monitors.
 */
export const PAGE_WIDTHS = { normal: "Up to 2200 px, centred", full: "The whole window" } as const;
export type PageWidth = keyof typeof PAGE_WIDTHS;

export const pageWidth = (): PageWidth => (get(WIDTH_KEY) === "full" ? "full" : "normal");

/** Put the page width on <html> (data-width), where the stylesheet reads it. */
export function applyPageWidth(w: PageWidth = pageWidth()) {
  if (w === "full") document.documentElement.dataset.width = "full";
  else delete document.documentElement.dataset.width;
}

export function setPageWidth(w: PageWidth) {
  set(WIDTH_KEY, w === "full" ? w : null);
  applyPageWidth(w);
}

/** How the roster is sorted (M9.26), as one of ROSTER_SORTS' keys ("hired" when unset). */
export const ROSTER_SORT_KEY = "dpb-ui-roster-sort";
