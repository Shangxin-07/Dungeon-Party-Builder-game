/**
 * Browser preferences, tutorial progress and the local campaign fallback.
 * Normal campaigns use campaignDB. The optional town study uses scratch storage.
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

/** Use for replacement checks where a failed read cannot count as an empty slot. */
export function readValue(key: string): string | null {
  return scratch ? scratch.get(key)??null : localStorage.getItem(key);
}

export function readStored(key: string): string | null {
  try {
    return readValue(key);
  } catch {
    return null;
  }
}

/** Count the origin's local storage only on demand. Never write a probe to a player's storage. */
export function localUsage(): number | undefined {
  try {
    if (scratch) return [...scratch].reduce((n,[k,v])=>n+k.length+v.length,0);
    let units=0;
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i);
      if(key!==null) units+=key.length+(localStorage.getItem(key)?.length??0);
    }
    return units;
  } catch {
    return undefined;
  }
}

export type StorageFailure = "quota" | "blocked" | "unknown" | "conflict";

/** A single atomic replacement. In particular, never clear a slot to make room for a retry. */
export function storeValue(key:string,value:string|null):StorageFailure | undefined {
  try {
    if(scratch){
      if(value===null)scratch.delete(key);
      else scratch.set(key,value);
    } else if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch(e) {
    const name=e instanceof Error ? e.name : "";
    if(name==="QuotaExceededError" || name==="NS_ERROR_DOM_QUOTA_REACHED")return "quota";
    return name==="SecurityError"?"blocked":"unknown";
  }
}

export function writeStored(key:string,value:string|null):boolean{
  return storeValue(key,value)===undefined;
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
