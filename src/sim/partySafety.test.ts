import {it,expect} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {newTown,autoStart,addParty,launch,removeParty,saveParty,renameParty,equip,setRow} from "./town";
import {filedAway,filedCrew} from "./town/parties";
const ix=indexLibrary(library);
const start=()=>autoStart(ix,newTown(ix,heroNames,1));

it("keeps the underground crew intact when filing the second party",()=>{
  const t=start();
  t.party=t.roster.slice(0,2).map(h=>h.id);
  const saved=addParty(ix,t);
  const out=launch(ix,saved,heroNames);
  out.party=t.roster.slice(2).map(h=>h.id);
  expect(filedAway(out,0)).toBe(true);
  expect(filedCrew(out)).toBeUndefined();
  expect(()=>saveParty(ix,out,0)).toThrow(/away below/);
  expect(()=>removeParty(ix,out,0)).toThrow(/away below/);
  expect(()=>renameParty(ix,out,0,"Oops")).toThrow(/away below/);
  const both=addParty(ix,out);
  expect(both.parties[0]).toEqual(saved.parties[0]);
  expect(filedCrew(both)?.name).toBe("Party B");
});

it("scout formation follows the main weapon until manually overridden",()=>{
  let t=start();
  const h=t.roster[0]!;
  h.classId="scout";
  t.stash.push("dagger","short-bow");
  t=equip(ix,t,h.id,"dagger");
  expect(t.roster[0]!.row).toBe("front");
  t=equip(ix,t,h.id,"short-bow");
  expect(t.roster[0]!.row).toBe("back");
  t=setRow(ix,t,h.id,"back");
  t=equip(ix,t,h.id,"dagger");
  expect(t.roster[0]!.row).toBe("back");
});
