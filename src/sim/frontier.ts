import type { Fighter } from "./combat";
import type { Index } from "./library";

// Benchmarks for a first visit, never inputs to monster growth.
export function frontier(floor:number) {
  const size=floor<=5?4:floor<=7?5:floor<=9?6:8;
  return {size,level:floor,quality:floor>=9?4:floor>=6?3:floor>=3?2:1};
}

export type Rank="normal"|"veteran"|"elite"|"champion";
export function monsterRank(ix:Index,id:string,floor:number,roll:number):Rank {
  const def=ix.monster(id);
  if(ix.lib.lairs.some(l=>l.monster===id)||ix.lib.hearts.some(h=>h.guardian===id))return "champion";
  if(def.variant||def.tags.includes("shard-bearer"))return "elite";
  if(floor<2||def.summonOnly)return "normal";
  return roll<4&&floor>=3?"elite":roll<24?"veteran":"normal";
}

// One ranked regular per group. Variants, guardians and lair bosses retain their identity.
export function muster(ix:Index,foes:Fighter[],depth:number,seed:number){
  let promoted=false;
  for(const [i,f] of foes.entries()){
    if(!f.monsterId)continue;
    const rank=monsterRank(ix,f.monsterId,depth,promoted?100:((seed>>>0)+i*37)%100);
    const d=f.derived;
    const boss=rank==="champion"||f.tags.includes("shard-bearer");
    if(!boss&&(depth===2||depth===3)){
      d.maxHp=f.hp=Math.ceil(f.hp*(depth===2?1.32:1.14));
      d.attack+=depth===2?2:1;
    }
    // The deep floors already grow in numbers. Trim individual burst damage.
    // The named deep bearers fight alone or with their own summons.
    // Apply only the named-foe adjustment below, not the pack reduction too.
    if(depth>=5&&rank!=="champion"&&!(boss&&depth>=6&&depth<=8)){
      const factor=Math.max(.48,1-(depth-4)*.085-(depth === 6 ? .04 : 0));
      d.attack=Math.max(1,Math.round(d.attack*factor));
      d.spellPower=Math.round(d.spellPower*factor);
      d.maxHp=f.hp=Math.ceil(f.hp*(.5+factor*.5));
      if(depth>=7)d.armor=Math.max(0,d.armor-1);
    }
    if(rank==="normal")continue;
    promoted=true;
    f.tags.push(rank);
    f.name=rank[0]!.toUpperCase()+rank.slice(1)+" "+f.name.replace(/^The /,"");
    if(boss){
      // Named foes already have bespoke health and phase triggers.
      d.maxHp=f.hp=Math.round(f.hp*.92);
      continue;
    }
    d.maxHp=f.hp=Math.ceil(f.hp*(rank==="elite"?1.18:1.1));
    d.accuracy+=rank==="veteran"?2:3;
    if(rank!=="veteran")d.armor++;

  }
}
