import {it,expect} from "vitest";
import {heroNames} from "../content";
import {BattleEffects} from "../sim/combat/effects";
import {createRng} from "../sim/rng";
import {autoStart,newTown,launch} from "../sim/town";
import type {ExpeditionEvent} from "../sim/expedition";
import {ix} from "./game";
import {conditionText} from "./CombatEffects";
import {stateAt} from "./Watch";

class TestFight extends BattleEffects{
  record(){
    const hero=this.fighters[0]!;
    this.applyStatus(hero,"regenerating",2,1,hero);
    this.applyStatus(hero,"regenerating",1,1,hero);
    this.tickStatuses(hero);
    this.emit({kind:"action",actor:hero.uid,text:"Wait"});
    this.tickStatuses(hero);
    return this.log.map((combat):ExpeditionEvent=>({kind:"combat",text:combat.text,combat,room:1,floor:1}));
  }
}

it("counts fighter turns, keeps the longer refresh and can rewind across expiry",()=>{
  const town=autoStart(ix,newTown(ix,heroNames,4));
  const log=new TestFight(ix,town.roster,[],createRng(1)).record();
  expect(stateAt(log,0).effects).toEqual([]);
  expect(stateAt(log,2).effects).toMatchObject([{id:"regenerating",turns:2,refreshed:true}]);
  expect(stateAt(log,3).latest?.periodic).toBe("regenerating");
  expect(stateAt(log,3).blows).toEqual([]);
  expect(stateAt(log,4).effects[0]?.turns).toBe(1);
  expect(stateAt(log,log.length).effects).toEqual([]);
  expect(stateAt(log,1).effects[0]?.turns).toBe(2);
});

it("preserves a fight across cover notes and clears conditions on a knockout or a new encounter",()=>{
  const fight:ExpeditionEvent={kind:"fight",text:"Fight",floor:1,room:1,monsters:[{uid:"m",name:"Rat",hp:6,max:6}]};
  const log:ExpeditionEvent[]=[fight,{...fight,monsters:undefined,text:"Trusted cover"},
    {kind:"combat",floor:1,room:1,text:"Marked",combat:{kind:"status",target:"m",text:"Marked",round:1,
      condition:{id:"marked",turns:3,beneficial:false}}}];
  expect(stateAt(log,2).monsters?.[0]?.name).toBe("Rat");
  expect(stateAt(log,3).effects).toHaveLength(1);
  expect(stateAt([...log,fight],4).effects).toEqual([]);
  expect(stateAt([...log,{kind:"combat",floor:1,room:1,text:"Slain",combat:{kind:"killed",target:"m",round:1,text:"Slain"}}],4).effects).toEqual([]);
});

it("links a secondary daze to Shield Bash across a slime split and shows mana only after casting",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.party=t.roster.slice(0,3).map(h=>h.id);
  const log=launch(ix,t,heroNames).outings[0]!.result.log;
  const daze=log.findIndex(e=>e.combat?.condition?.id==="dazed");
  expect(log[daze-1]?.combat?.kind).toBe("summon");
  expect(stateAt(log,daze+1).latest?.cast?.id).toBe("shield-bash");
  const smite=log.findIndex(e=>e.combat?.cast?.id==="smite");
  const who=log[smite]!.combat!.actor;
  const mana=(n:number)=>stateAt(log,n).party.find(h=>h.uid===who)!.mana!;
  expect(mana(smite)-mana(smite+1)).toBe(5);
  expect(stateAt(log,smite+2).latest?.mitigation?.armor).toBeUndefined();
});

it("explains every condition from its definition",()=>{
  for(const s of ix.lib.statuses)expect(conditionText(s.id).detail).toBeTruthy();
  expect(conditionText("sundered").detail).toContain("armour");
  expect(conditionText("poisoned").detail).toContain("poison damage");
  expect(conditionText("venom-ward").detail).toContain("100%");
});

it("keeps every ability expandable and avoids inventing details for old recordings",()=>{
  expect(ix.lib.abilities.filter(a=>!a.description).map(a=>a.id)).toEqual([]);
  const old:ExpeditionEvent={kind:"combat",floor:1,room:1,text:"Dazed",
    combat:{kind:"status",round:1,target:"h",text:"Dazed"}};
  const replay=stateAt([old],1);
  expect(replay.latest?.text).toBe("Dazed");
  expect(replay.effects).toEqual([]);
  expect(replay.latest?.cast).toBeUndefined();
});
