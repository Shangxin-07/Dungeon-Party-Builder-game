/**
 * Save slots in the browser (IndexedDB with a localStorage fallback). Each slot holds one town as an
 * exported save file (src/sim/save.ts), so old saves are upgraded on load.
 * The town being played autosaves into its slot after every action.
 */
import { exportSave, importSave } from "../sim/save";
import type { TownState } from "../sim/town";
import { ix } from "./game";
import { localUsage, readStored, storeValue, type StorageFailure, writeStored } from "./stored";

import {campaignRaw,commitSlot,indexed,slotKey,SLOTS,missingPrimary,type Replacement} from "./campaignDB";
export {SLOTS};
const ACTIVE_KEY = "dpb-active-slot";
/** Where M3 kept its single autosave. */
const LEGACY_KEY = "dpb-town";

export interface SlotInfo {
  town: TownState;
  savedAt: Date;
}

// Private windows and full storage: the game still plays, it just won't remember.
const get = readStored;
const set = writeStored;

/**
 * What's in a slot. A slot that holds something the game can't read
 * ("unreadable") is never treated as empty: the player decides what happens
 * to it, so a save from a newer version (an old tab still open after an
 * update) or one a future change breaks is never played over by accident.
 */
export type SlotState =
  | { state: "empty" }
  | ({ state: "ok" } & SlotInfo)
  | { state: "unreadable"; raw: string; reason: string };

export function rawSlot(slot:number){
  return indexed()?campaignRaw(slot):get(slotKey(slot));
}

export function inspectSlot(slot: number, raw=rawSlot(slot)): SlotState {
  if(raw===null && missingPrimary.has(slot))return {state:"unreadable",raw:"",reason:"The live save is missing. Check the recovery points below."};
  if (raw===null) return { state: "empty" };
  try {
    const town = importSave(ix, raw);
    const savedAt = new Date((JSON.parse(raw) as { savedAt?: string }).savedAt ?? 0);
    return { state: "ok", town, savedAt };
  } catch (e) {
    return { state: "unreadable", raw, reason: (e as Error).message };
  }
}

// Planning reference in UTF-16 code units, including keys. The browser may
// enforce a different limit. An origin-wide disk quota cannot predict this.
export const LOCAL_BUDGET=5*1024*1024;

export function fileSize(raw:string){
  return formatBytes(new Blob([raw]).size);
}

function formatBytes(bytes:number){
  return bytes<1024 ? bytes+" B" : bytes<1024*1024 ?
    (bytes/1024).toFixed(1)+" KiB" : (bytes/(1024*1024)).toFixed(2)+" MiB";
}

export function storageReport(town:TownState){
  const live=exportSave(town,new Date());
  const liveBytes=new Blob([live]).size;
  const used=indexed()?undefined:localUsage();
  const slots=SLOTS.map(n=>{
    const raw=rawSlot(n);
    const delta=live.length-(raw?.length??0)+(raw===null?slotKey(n).length:0);
    const projected=used===undefined?undefined:used+delta;
    const bytes=raw===null?0:new Blob([raw]).size;
    return {n,raw,projected,bytes,size:raw===null?undefined:formatBytes(bytes)};
  });
  return {used,slots,size:formatBytes(liveBytes),liveBytes};
}

export function storageMessage(issue:StorageFailure){
  if(issue==="conflict")return "Another tab changed this slot. Download your guild before reloading.";
  if(issue==="quota")return "The browser refused the save because of its storage limit.";
  if(issue==="blocked")return "This browser is blocking local storage.";
  return "This browser could not update the save.";
}

export function saveSlot(slot:number,town:TownState,reason?:Replacement){
  const raw=exportSave(town,new Date());
  return indexed()?commitSlot(slot,raw,{day:town.day,version:town.version},reason):storeValue(slotKey(slot),raw);
}

export function clearSlot(slot: number) {
  if(indexed())return commitSlot(slot,null).then(issue=>!issue);
  return set(slotKey(slot), null);
}

export function activeSlot(): number {
  const n = Number(get(ACTIVE_KEY));
  return (SLOTS as readonly number[]).includes(n) ? n : 1;
}

export function setActiveSlot(slot: number): boolean {
  return set(ACTIVE_KEY, String(slot));
}

/** Move an M3 autosave into slot 1 (if slot 1 is free), upgrading it on the way. */
export function adoptLegacySave(): TownState | undefined {
  if(indexed())return;
  const raw = get(LEGACY_KEY);
  if (!raw) return;
  if (rawSlot(1)===null) {
    try {
      const wrapped = JSON.stringify({ game: "dungeon-party-builder", town: JSON.parse(raw) });
      const guild=importSave(ix,wrapped);
      // If the upgrade cannot fit, let the player export the original campaign.
      if(saveSlot(1,guild))return guild;
      set(LEGACY_KEY, null);
    } catch {
      return; // Unreadable: leave it where it is.
    }
  }
}

/** Offer the town as a file download. */
export function downloadSave(town: TownState): void {
  download(exportSave(town, new Date()), `dungeon-party-day-${town.day}.json`);
}

/** Preserve the original save payload when exporting recovery points. */
export function downloadPoint(slot:number,raw:string,at:number){
  download(raw,`dungeon-party-slot-${slot}-recovery-${at}.json`);
}

export function downloadRaw(slot: number, raw: string): void {
  download(raw, `dungeon-party-slot-${slot}.json`);
}

function download(text: string, name: string): void {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The playing slot's save exactly as stored, if there is one (for the crash screen). */
export function activeRaw(): { slot: number; raw: string } | undefined {
  const slot = activeSlot();
  const raw = rawSlot(slot);
  return raw ? { slot, raw } : undefined;
}
