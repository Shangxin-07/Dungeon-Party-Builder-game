import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown} from "./town";
import {assignBench,queueChain,queueJob,workshopDay} from "./town/workshops";
import {enchant,runeOptions} from "./town/enchant";
import {monsterNeeds} from "./research";
import {createStarterParty} from "./hero";
import {createRng} from "./rng";
import {preparedGround,terrainPlan} from "./terrain";
import {runCombat} from "./combat";
import {importSave,exportSave} from "./save";

const ix=indexLibrary(library);
function guild(){
  let t=autoStart(ix,newTown(ix,heroNames,5));
  t.gold=5000;
  t.stash=["sword~2~swift~none~3"];
  t.buildings.library=2;
  for(const [i,shop] of ["blacksmith","apothecary","sawmill"].entries()){
    t.buildings[shop]=i===0?3:2;
    t=assignBench(ix,t,t.roster[i]!.id,shop);
  }
  return t;
}
const paths=[
  ["cut-key","file-clasp","unmake","stair-warden"],
  ["split-light","set-lens","fracture","glimmer-stalker"],
  ["distil-rime","bind-frost","quench","ember-worm"],
] as const;
it.each(paths)("reserves %s for %s and completes it after a save", (part,product)=>{
  const t=guild(),r=ix.recipe(product),source=ix.recipe(part);
  Object.assign(t.materials,r.materials,source.materials);
  delete t.materials[source.makes];
  const queued=queueChain(ix,t,product);
  expect(queued.gold).toBe(t.gold-r.gold!-source.gold!);
  const loaded=importSave(ix,exportSave(queued,new Date(0)));
  for(let i=0;i<20;i++)workshopDay(ix,loaded,new Set());
  expect(loaded.stash.filter(id=>id===r.makes)).toHaveLength(1);
  expect(loaded.materials[source.makes]??0).toBe(0);
});
it.each(paths)("uses %s once for a master rune with real matching hits",(part,_,id,foe)=>{
  const t=guild(),source=ix.recipe(part);
  Object.assign(t.materials,source.materials);
  t.materials["iron-ore"]=20;
  const ref={item:t.stash[0]!};
  const [study,master]=monsterNeeds(ix,ix.monster(foe));
  t.research.monsters[foe]=study;
  expect(()=>enchant(ix,t,ref,id)).toThrow(/Mastered/);
  t.research.monsters[foe]=master;
  const rune=runeOptions(ix,t).find(x=>x.rune.id===id)!.rune;
  expect(()=>enchant(ix,t,ref,id)).toThrow(/Need 1/);
  const made=queueJob(ix,t,source.workshop,part);
  for(let i=0;i<10;i++)workshopDay(ix,made,new Set());
  const next=enchant(ix,made,ref,id);
  expect(next.materials[source.makes]??0).toBe(0);
  expect(next.gold).toBe(made.gold-rune.gold);
  expect(next.materials["iron-ore"]).toBe(made.materials["iron-ore"]!-rune.ore);
  const blade=importSave(ix,exportSave(next,new Date(0))).stash[0]!;
  expect(blade).toBe("sword~2~swift~"+id+"~3");
  const fighter=createStarterParty(ix,heroNames,createRng(11),["fighter"])[0]!;
  fighter.equipment={weapon:blade};
  const hits=(enemy:string)=>Array.from({length:10},(_,seed)=>runCombat(ix,[fighter],[enemy],{seed}).log).flat();
  expect(hits(foe).some(e=>e.enchantment?.name===rune.name && e.enchantment.amount>0)).toBe(true);
  expect(hits("goblin").some(e=>e.runeStrike?.matched)).toBe(false);
});
it.each([[6,"keeper-clasp"],[7,"twilight-lens"],[8,"twilight-lens"],[9,"frostseal"],[10,"frostseal"]] as const)(
  "floor %i accepts a fitted accessory once and requires a conscious specialist",(floor,item)=>{
    const crew=createStarterParty(ix,heroNames,createRng(1),["fighter","cleric","mage","scout"]);
    const ground=ix.floor(floor).ground!;
    crew[1]!.equipment.accessory=item+"~1~assayer~none~0";
    const plan=terrainPlan(ix,floor,crew)!;
    expect(plan.ready).toBe(true);
    expect(plan.tool).toBe(ix.item(item).name);
    const one=preparedGround(ix,ground,crew)!;
    crew[2]!.equipment.accessory=item;
    expect(preparedGround(ix,ground,crew)).toEqual(one);
    plan.specialists[0]!.condition="downed";
    expect(preparedGround(ix,ground,crew)).toBe(ground);
});
