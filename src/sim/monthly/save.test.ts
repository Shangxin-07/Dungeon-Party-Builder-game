import {expect,it} from "vitest";
import {ix} from "../../ui/game";
import {exportSave,importSave} from "../save";
import {decodeMonth,encodeMonth} from "./save";
import {answerMonth,assign,type MonthlyGame,newMonthly,nextMonth,planMonth,resumeMonth} from "./turn";

it("round trips a whole monthly checkpoint deterministically without moving the random stream",()=>{
  const game=newMonthly(ix,4);
  const before=JSON.parse(JSON.stringify(game));
  const raw=encodeMonth(game);
  const loaded=decodeMonth(ix,raw);
  expect(loaded).toEqual(before);
  expect(loaded.town.seed).toBe(before.town.seed);
  expect(encodeMonth(loaded)).toBe(raw);
  expect(encodeMonth(newMonthly(ix,4))).toBe(raw);
  expect(game).toEqual(before);
});

it("matches uninterrupted play through both interruptions and a caravan return",()=>{
  let control=newMonthly(ix,4),reloaded=newMonthly(ix,4);
  function step(act:(g:MonthlyGame)=>MonthlyGame){
    control=act(control);
    reloaded=decodeMonth(ix,encodeMonth(act(reloaded)));
    expect(encodeMonth(reloaded)).toBe(encodeMonth(control));
  }
  for(const h of control.town.roster.slice(-2))step(g=>assign(g,h.id,"escort"));
  for(const accept of [true,false]){
    step(g=>nextMonth(ix,g));
    expect(reloaded.pending?.incident.kind).toBe(accept?"personal":"raid");
    step(g=>answerMonth(ix,g,accept));
    expect(reloaded.pending?.answer?.accepted).toBe(accept);
    step(g=>resumeMonth(ix,g));
    expect(reloaded.showReport).toBe(true);
    step(planMonth);
  }
  expect(reloaded.road).toBeUndefined();
  expect(reloaded.reports[0]!.fee).toBeGreaterThan(0);
});

it("keeps daily and trial formats mutually exclusive and the embedded guild readable",()=>{
  const game=newMonthly(ix,4);
  const daily=exportSave(game.town,new Date(0));
  const raw=encodeMonth(game);
  expect(()=>decodeMonth(ix,daily)).toThrow(/monthly trial/);
  expect(()=>importSave(ix,raw)).toThrow(/isn't a Dungeon Party Builder save/);
  expect(JSON.stringify(JSON.parse(raw).guild)).toBe(daily);
  expect(exportSave(importSave(ix,daily),new Date(0))).toBe(daily);
});

it("rejects malformed, incomplete and incompatible saves instead of restarting the turn",()=>{
  const raw=encodeMonth(newMonthly(ix,4));
  const file=JSON.parse(raw);
  for(const bad of ["","{","null","[]"])expect(()=>decodeMonth(ix,bad)).toThrow();
  for(const broken of [
    {...file,version:file.version+1},
    {...file,turn:{}},
    {...file,turn:{...file.turn,town:file.guild.town}},
    {...file,guild:null},
    {...file,guild:{...file.guild,town:{...file.guild.town,seed:null}}},
    {...file,guild:{...file.guild,town:{...file.guild.town,regionSeed:-1}}},
  ])expect(()=>decodeMonth(ix,JSON.stringify(broken))).toThrow();
});

it("rejects incomplete active heroes and missing turn dependencies before replacing a trial",()=>{
  const original=encodeMonth(newMonthly(ix,4));
  for(const key of ["classId","name","alignment","moraleLog","stats"]){
    const broken=JSON.parse(original);
    delete broken.guild.town.roster[0][key];
    expect(()=>decodeMonth(ix,JSON.stringify(broken))).toThrow();
  }
  for(const key of ["ledger","dungeon","records","companions","outings","offers"]){
    const broken=JSON.parse(original);
    delete broken.guild.town[key];
    expect(()=>decodeMonth(ix,JSON.stringify(broken))).toThrow();
  }
});
