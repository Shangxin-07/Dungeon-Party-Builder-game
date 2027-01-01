import type {MaterialCost} from "../../content/types";
import type {Index} from "../library";
import {shardSetOpen,stoneOf} from "../shards";
import {queuedStone} from "./workshops";
import type {TownState} from "./state";

export type Policy={mode:"free"|"story"|"custom";town:MaterialCost;below:MaterialCost};

export function storyParts(ix:Index,t:TownState){
  const parts:Record<string,number>={};
  const add=(cost:MaterialCost)=>{for(const [k,n] of Object.entries(cost))parts[k]=(parts[k]??0)+n};
  const stored=new Set(Object.keys(t.materials).filter(id=>t.materials[id]).map(id=>stoneOf(ix,id)?.set.floor));
  for(const set of ix.lib.shards){
    if(shardSetOpen(t.dungeon.floors.length,set)&&!t.dungeon.stones[set.floor]&&!stored.has(set.floor)&&!queuedStone(ix,t,set.floor))
      add(set.forge.materials);
  }
  for(const h of ix.lib.hearts){
    // Chartering floor 5 opens regular lamp and infirmary deliveries.
    // Start saving for either ending then, even before the Kiln opens.
    if((h.floor>t.dungeon.floors.length&&!(h.id==="emberstone"&&t.foothold))||t.dungeon.hearts[h.id]?.way)continue;
    const choice:Record<string,number>={};
    for(const w of h.ways??[])for(const [k,n] of Object.entries(w.materials??{}))choice[k]=Math.max(choice[k]??0,n);
    add(choice);
  }
  return parts;
}

export function townReserve(ix:Index,t:TownState):MaterialCost{
  const p=t.supplyPolicy;
  return p?.mode==="free"?{}:p?.mode==="custom"?p.town:storyParts(ix,t);
}
