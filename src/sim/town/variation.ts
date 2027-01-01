import {createRng, hashText} from "../rng";
import type {TownState} from "./state";

/** Reconstruct a shuffled deck from a stable seed and a saved cursor.
 * Keep the last card stable within a cycle so the next shuffle can check it. */
function at(seed:string, n:number, size:number){
  const shuffle = (salt: string) => {
    const rng = createRng(hashText(seed + salt));
    const deck = Array.from({ length: size }, (_, i) => i);
    for (let i = size - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [deck[i], deck[j]] = [deck[j]!, deck[i]!];
    }
    return deck;
  };
  const cycle = Math.floor(n / size);
  const deck = shuffle("|" + (size === 2 ? 0 : cycle));
  if (size > 2 && cycle > 0 && deck[0] === shuffle("|" + (cycle - 1)).at(-1))
    [deck[0], deck[1]] = [deck[1]!, deck[0]!];
  return deck[n % size]!;
}

// Keep the original draw keys and fallback for existing episode decks.
export function draw(t: TownState, key: string, size: number) {
  const counts = (t.sceneCounts ??= {});
  const n = counts[key] ?? 0;
  counts[key] = n + 1;
  return at((t.advisor?.seed ?? t.seed) + "|" + key,n,size);
}

// A cursor represents the locked prefix of a guild-wide shuffle. Looking at
// a panel, advancing the combat seed or saving must never change the next path.
export function previewPath(t:TownState,key:string,count=6){
  if(!Number.isInteger(count)||count<1)throw new RangeError("Missing story paths");
  return at((t.advisor?.seed??0)+"|variation/"+key,t.sceneCounts?.["variation/"+key]??0,count);
}
export function takePath(t:TownState,key:string,count=6){
  const next=previewPath(t,key,count);
  const counts=t.sceneCounts??={};
  counts["variation/"+key]=(counts["variation/"+key]??0)+1;
  return next;
}
export function takeLine(t:TownState,key:string,choices:readonly string[]){
  return choices[takePath(t,key,choices.length)]!;
}
export function previewLine(t:TownState,key:string,choices:readonly string[]){
  return choices[previewPath(t,key,choices.length)]!;
}

// Older campaigns have no cursors in this namespace. Leave legacy episode
// counters and dated memories in the same ledger untouched.
export function validVariations(t:TownState){
  const counts=t.sceneCounts;
  if(counts===undefined)return true;
  if(!counts||typeof counts!=="object"||Array.isArray(counts))return false;
  for(const [key,value] of Object.entries(counts)){
    if(key.startsWith("variation/")&&(!Number.isSafeInteger(value)||value<0))return false;
    if(key.startsWith("remembrance/")&&(!Number.isSafeInteger(value)||value<1||value>t.day))return false;
  }
  return true;
}
