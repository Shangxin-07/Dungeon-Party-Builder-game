import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {autoStart,newTown,rest} from "./town";
import {exportSave,importSave} from "./save";
import {regionV1} from "./town/region";

it("keeps all sectors distinct and both rivers connected across 256 regions",()=>{
  const layouts=new Set<string>();
  for(let seed=0;seed<256;seed++){
    const {sites,rivers}=regionV1(seed);
    const all=[...sites,...rivers];
    expect(new Set(all.map(s=>s.name)).size).toBe(17);
    expect(new Set(all.map(s=>s.id)).size).toBe(17);
    const cells=sites.map(s=>Math.floor(s.y/112)*5+Math.floor(s.x/120));
    expect(new Set(cells).size).toBe(15);
    expect(cells[0]).toBe(7);
    for(const s of sites){
      expect(Math.abs(s.x%120-60)).toBeLessThanOrEqual(5);
      expect(Math.abs(s.y%112-56)).toBeLessThanOrEqual(4);
    }
    const main=rivers[0]!.course,arm=rivers[1]!.course;
    expect(main[0]!.y).toBe(0);
    expect(main.at(-1)!.y).toBe(336);
    expect([0,600]).toContain(arm[0]!.x);
    expect(main).toContainEqual(arm.at(-1));
    layouts.add(cells.join(","));
  }
  expect(layouts.size).toBe(256);
});

it("locks the first chart revision and keeps the guild's dice independent",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const before=exportSave(t,new Date(0));
  const chart=regionV1(t.regionSeed);
  expect(chart.sites.map(s=>s.name)).toEqual(["Guild town","White Crags","Ash Ridge","Elm Ridge",
    "Briarmere","Mistmere","Fallowton","Highwick","Alderwick","Rook Grove","Fox Thicket","Hawk Wood","Dun Keep","Iron Hall","Dawn Abbey"]);
  expect(chart.rivers.map(s=>s.name)).toEqual(["Hare Beck","Redwash"]);
  expect(exportSave(t,new Date(0))).toBe(before);
  const later=rest(ix,t,heroNames);
  expect(later.seed).not.toBe(t.seed);
  expect(regionV1(importSave(ix,exportSave(later,new Date(0))).regionSeed)).toEqual(chart);
});

it("migrates the founding seed once and rejects damaged geography",()=>{
  const raw=readFileSync(new URL("./fixtures/saves/v67.json",import.meta.url),"utf8");
  const town=importSave(ix,raw);
  expect(town.regionSeed).toBe(42);
  const file=JSON.parse(raw);
  delete file.town.advisor;
  const older=importSave(ix,JSON.stringify(file));
  expect(older.regionSeed).toBe(file.town.seed);
  for(const regionSeed of [-1,0x100000000,1.2,undefined,"4"]){
    const broken=JSON.parse(exportSave(town,new Date(0)));
    broken.town.regionSeed=regionSeed;
    expect(()=>importSave(ix,JSON.stringify(broken))).toThrow(/regional map/);
  }
});
