import {describe, expect, it} from "vitest";
import {heroNames, library} from "../content";
import {heroSheet} from "./hero";
import {indexLibrary} from "./library";
import {exportSave, importSave} from "./save";
import {autoStart, kitOut, newTown, trainMiner, trainMiners} from "./town";
import {minerTraining} from "./town/roster";

const ix=indexLibrary(library);
function held(){
  const t=autoStart(ix,newTown(ix,heroNames,5,{camp:true}));
  delete t.camp;
  const h=t.roster[0]!;
  h.stats={STR:14,END:14,DEX:14,PER:14,INT:14,WIL:14,CHA:14};
  return {t,h};
}

describe("first trade",()=>{
  for(const job of ["fighter","scout","mage","cleric"]){
    it.each([false,true])(`${job} keeps missing points and camp kit (hurt %s)`,hurt=>{
      const {t,h}=held();
      if(hurt)h.injuries=[{id:"broken-arm",days:3}];
      const old=heroSheet(ix,h).derived;
      h.hp=old.maxHp-(hurt?8:0);
      h.mana=old.mana-(hurt?9:0);
      h.fatigue=21;
      const original=structuredClone(t);
      const preview=minerTraining(ix,h,job);
      const next=trainMiner(ix,t,h.id,job);
      expect(t).toEqual(original);
      const trained=next.roster[0]!;
      expect(trained).toEqual(preview.trained);
      const d=heroSheet(ix,trained).derived;
      expect(trained.hp).toBe(d.maxHp-(hurt?8:0));
      expect(trained.mana).toBe(d.mana-(hurt?9:0));
      expect(trained.injuries).toEqual(h.injuries);
      expect(trained.fatigue).toBe(21);
      expect(trained.equipment).toEqual(h.equipment);
      expect(trained.pack).toEqual(h.pack);
      expect(next.stash).toEqual(t.stash);
      expect(next.gold).toBe(t.gold);
      const loaded=importSave(ix,exportSave(next,new Date(0))).roster[0]!;
      expect([loaded.hp,loaded.mana]).toEqual([trained.hp,trained.mana]);
    });
  }
  it("manual stat allocation grants new capacity even with empty mana",()=>{
    const {t,h}=held();
    h.hp=1;
    h.mana=0;
    const trained=trainMiner(ix,t,h.id,"mage",{INT:3,WIL:1}).roster[0]!;
    expect(trained.mana).toBe(7);
    expect(trained.hp).toBe(1);
  });
  it("keeps the pick until Kit out supplies the scout's bow",()=>{
    const {t,h}=held();
    t.stash=["short-bow"];
    const trained=trainMiner(ix,t,h.id,"scout");
    expect(trained.roster[0]!.row).toBe("front");
    const equipped=kitOut(ix,trained,h.id,false);
    expect(equipped.roster[0]!.equipment.weapon).toBe("short-bow");
    expect(equipped.roster[0]!.row).toBe("back");
    expect(equipped.stash).toContain("pick-axe");
  });
  it("Pick for me carries each miner's own deficit through training",()=>{
    const {t}=held();
    t.roster.forEach((h,i)=>{
      const d=heroSheet(ix,h).derived;
      h.hp=d.maxHp-i;
      h.mana=d.mana-i*2;
    });
    trainMiners(ix,t).roster.forEach((h,i)=>{
      const d=heroSheet(ix,h).derived;
      expect(h.classId).not.toBe("miner");
      expect([d.maxHp-h.hp,d.mana-h.mana]).toEqual([i,i*2]);
    });
  });
});
