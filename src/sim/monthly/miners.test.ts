import {expect,it} from "vitest";
import {ix} from "../../ui/game";
import {note} from "../chronicle";
import {nudgeMorale} from "../morale";
import {exportSave,importSave} from "../save";
import type {TownState} from "../town";
import {birthDay} from "../town/ageing";
import {household} from "../town/origins";
import {credit,savings} from "../town/settlement";
import {familyFollowup,familyScene,makeCamp,newFamily,openHall,validateFamily} from "./miners";

const save=(t:TownState)=>exportSave(t,new Date(0));

it("trains the original four miners, signs two volunteers and preserves their separate histories",()=>{
  const camp=makeCamp(ix,4);
  const family=newFamily(camp);
  expect(camp.camp).toBe(true);
  expect(camp.roster.map(h=>h.classId)).toEqual(Array(4).fill("miner"));
  expect(camp.firstShift).toEqual(camp.roster.map(({id,name})=>({id,name})));
  expect(()=>openHall(ix,camp)).toThrow(/Palisade/);
  const speaker=camp.roster.find(h=>h.id===family.who)!;
  camp.day=40;
  const scene=familyScene(camp,family);
  note(camp,speaker.id,scene.accepted);
  nudgeMorale(ix,speaker,4,scene.title,camp.day);
  credit(camp,speaker,7);
  camp.buildings.palisade=1;
  camp.day=120;
  const before=save(camp);
  const hall=openHall(ix,camp);
  expect(save(camp)).toBe(before);
  expect(save(openHall(ix,importSave(ix,before)))).toBe(save(hall));
  expect(hall.guildOpened).toBe(120);
  expect(hall.buildings["guild-hall"]).toBe(1);
  expect(hall.camp).toBeUndefined();
  expect(hall.firstShift).toEqual(camp.firstShift);
  expect(hall.roster).toHaveLength(6);
  expect(new Set(hall.roster.map(h=>h.name)).size).toBe(6);
  expect(new Set(hall.roster.map(h=>h.id)).size).toBe(6);
  expect(hall.gold).toBe(camp.gold);
  expect(hall.folk.food).toBe(camp.folk.food);
  expect(hall.materials).toEqual(camp.materials);
  expect(hall.news).toEqual(camp.news);
  expect(hall.ledger).toEqual(camp.ledger);
  expect(hall.freeHires).toBe(0);
  expect(hall.party).toEqual([]);
  for(const [i,h] of hall.roster.entries()){
    expect(h.classId).not.toBe("miner");
    expect(h.equipment.weapon).toBe(ix.cls(h.classId).startingKit.find(id=>ix.item(id).slot==="weapon"));
    expect(household(hall,h.id)).toBeDefined();
    const old=camp.roster[i];
    if(old){
      expect(h).toMatchObject({id:old.id,name:old.name,identity:old.identity,alignment:old.alignment,
        surname:old.surname,backstory:old.backstory,morale:old.morale,moraleLog:old.moraleLog});
      expect(birthDay(hall,h)).toBe(birthDay(camp,old));
      expect(savings(hall,h)).toBe(savings(camp,old));
      expect(hall.records[h.id]).toEqual(camp.records[old.id]);
    }else{
      expect(hall.records[h.id]!.joined).toBe(hall.day);
      expect(savings(hall,h)).toBe(0);
    }
  }
  expect(()=>openHall(ix,hall)).toThrow(/already open/);
  const loaded=importSave(ix,save(hall));
  expect(save(loaded)).toBe(save(hall));
  expect(familyScene(loaded,family)).toEqual(scene);
  expect(loaded.records[speaker.id]!.diary![0]).toMatchObject({day:40,words:scene.accepted});
  expect(familyFollowup(loaded,family,true)).toBe(familyFollowup(camp,family,true));
});

it("draws six paths without spending combat rolls and uses only a known living relative",()=>{
  const camp=makeCamp(ix,4),seed=camp.seed;
  const paths=new Set<number>();
  for(let i=0;i<6;i++){
    const f=newFamily(camp);
    paths.add(f.variant);
    const p=camp.people![f.personId]!;
    expect(household(camp,f.who)!.kin[p.role]).toMatchObject({state:"alive",personId:p.id});
    expect(familyScene(camp,f).words).toContain("My "+p.role+", "+p.name);
  }
  expect(paths.size).toBe(6);
  expect(camp.seed).toBe(seed);
  const miner=camp.roster.find(h=>h.backstory==="miners-child")!;
  const father=camp.people![household(camp,miner.id)!.kin.father!.personId!]!;
  expect(()=>validateFamily(camp,{who:miner.id,personId:father.id,name:father.name,variant:0})).toThrow();
  const f=newFamily(camp);
  for(const bad of [{...f,who:"unknown"},{...f,variant:6},{...f,name:"Not the relative"}])
    expect(()=>validateFamily(camp,bad)).toThrow();
  camp.people![f.personId]!.absence={state:"missing",day:1};
  expect(()=>validateFamily(camp,f)).toThrow();
});

it.each([
  [6,"temple-orphan","temple guardian"],
  [11,"goblin-raised","foster parent"],
] as const)("uses the recorded guardian for seed %i", (seed,origin,role)=>{
  const camp=makeCamp(ix,seed);
  const f=newFamily(camp);
  expect(camp.roster.find(h=>h.id===f.who)?.backstory).toBe(origin);
  expect(familyScene(camp,f).words).toContain("My "+role+", "+f.name);
});

it("gives each alignment its own request, both diary outcomes and both letters on all six paths",()=>{
  const t=makeCamp(ix,4),f=newFamily(t);
  const h=t.roster.find(hero=>hero.id===f.who)!;
  const titles=new Set<string>();
  for(let variant=0;variant<6;variant++){
    const family={...f,variant};
    const voices=(["good","neutral","evil"] as const).map(alignment=>{
      h.alignment=alignment;
      const before=save(t);
      const s=familyScene(t,family);
      titles.add(s.title);
      expect(s.words).toContain("?");
      if(alignment==="evil")expect(s.words).toMatch(/bloody|bastard/);
      expect(s.yes).toBe("Grant one day · 4 gold");
      expect(s.no).toBe("Refuse leave");
      const lines=[s.words,s.accepted,s.declined,familyFollowup(t,family,true),familyFollowup(t,family,false)];
      for(const line of lines)expect(line).toContain(f.name);
      expect(save(t)).toBe(before);
      return lines;
    });
    expect(new Set(voices.flat()).size).toBe(15);
  }
  expect(titles.size).toBe(6);
});
