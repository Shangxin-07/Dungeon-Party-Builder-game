import {expect,it} from "vitest";
import {ix} from "../ui/game";
import {emergency} from "./monthly/scenes";
import {newMonthly,terms} from "./monthly/turn";

it.each(["personal","raid"] as const)("keeps six distinct %s scenes in all three voices",kind=>{
  const {town}=newMonthly(ix,4);
  const hero=town.roster[0]!;
  const before=structuredClone(town);
  const titles=new Set<string>();
  for(let variant=0;variant<6;variant++){
    const scenes=(["good","neutral","evil"] as const).map(alignment=>
      emergency(town,{...hero,alignment},kind,variant));
    titles.add(scenes[0]!.title);
    expect(new Set(scenes.map(s=>s.title)).size).toBe(1);
    for(const key of ["words","accepted","declined"] as const){
      expect(new Set(scenes.map(s=>s[key])).size).toBe(3);
    }
    expect(scenes[2]!.words).toMatch(/bloody|bastard|hell/);
    for(const scene of scenes){
      expect(scene.words).toContain("?");
      expect(scene.accepted).not.toBe(scene.declined);
      if(kind==="raid"){
        expect(scene.words).toMatch(/goblin/i);
        expect(scene.yes).toContain(terms.brace+" timber");
        expect(scene.no).toContain("up to "+terms.loss+" provisions");
      }else{
        expect(scene.yes).toContain("one day");
        expect(scene.yes).toContain(terms.cover+" gold");
        expect(scene.no).toBe("Refuse leave");
        expect(scene.yes+scene.no).not.toMatch(/morale/i);
      }
    }
  }
  expect(titles.size).toBe(6);
  expect(town).toEqual(before);
});

it("keeps the saved speaker and lines when the stores empty before the report",()=>{
  const {town}=newMonthly(ix,4);
  const start=emergency(town,town.roster[0]!,"raid",4);
  const copy=structuredClone(town);
  copy.folk.food=0;
  copy.materials.timber=0;
  expect(emergency(copy,copy.roster[0]!,"raid",4)).toEqual(start);
  expect(()=>emergency(copy,copy.roster[0]!,"raid",6)).toThrow(RangeError);
});
