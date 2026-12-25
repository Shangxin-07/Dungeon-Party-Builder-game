/**
 * Things kept in this browser only, never in the save: settings, which panels
 * and tabs were open, the tutorial's place, the save slots themselves. Every
 * read and write goes through here, so a private window or blocked storage
 * just means nothing is remembered.
 */
import { useState } from "react";

/** The keys that only remember where the screen was left (Menu > Config > Reset layout). */
export const LAYOUT_KEYS = {
  stores: "dpb-ui-stores",
  valley: "dpb-ui-valley",
  open: "dpb-ui-open",
  paneOpen: "dpb-ui-pane-open",
  tab: "dpb-ui-tab",
  centre: "dpb-ui-centre",
  buildTab: "dpb-ui-build-tab",
  heroTab: "dpb-ui-hero-tab",
} as const;

// One throwaway document for the optional town study. Never fall through to a real slot.
let scratch:Map<string,string>|undefined;
export function isolatePracticeStorage(){
  scratch=new Map();
}

export function readStored(key: string): string | null {
  try {
    return scratch ? scratch.get(key)??null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Store `value` under `key` (null removes it). False if the browser wouldn't. */
export function writeStored(key: string, value: string | null): boolean {
  try {
    if(scratch){
      if(value===null)scratch.delete(key);
      else scratch.set(key,value);
    } else if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** JSON kept under `key`, or `fallback` if there's none or it won't parse. */
export function readStoredJson<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(readStored(key) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}

export const writeStoredJson = (key: string, value: unknown): boolean =>
  writeStored(key, JSON.stringify(value));

/**
 * One of a few choices (a tab, a subscreen), remembered under `key`: starts
 * from what was stored if `valid` accepts it, else `fallback`.
 */
export function useStoredChoice<T extends string>(
  key: string,
  valid: (s: string) => boolean,
  fallback: T,
): [T, (t: T) => void] {
  const [value, setValue] = useState<T>(() => {
    const s = readStored(key);
    return s !== null && valid(s) ? (s as T) : fallback;
  });
  const pick = (t: T) => {
    setValue(t);
    writeStored(key, t);
  };
  return [value, pick];
}
