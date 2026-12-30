import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {expect,it} from "vitest";
import {profiles,matureDistrict} from "../../../../scripts/districtChecks";
import {ix} from "../../game";
import {setFolkJob} from "../../../sim/town/folk";
import {exportSave,importSave} from "../../../sim/save";
import {civicProjects} from "../../../sim/town/civic";
import {projects} from "../../../sim/town/districts";
import {timeFixture} from "../../../../scripts/timeFixture";
import {DistrictStreet} from "./DistrictStreet";
import type {TownState} from "../../../sim/town";

const draw=(town:TownState,hideArt=false)=>renderToStaticMarkup(createElement(DistrictStreet,{town,hideArt}));

it.each(profiles)("keeps the $name city directory usable without pictures",profile=>{
  const t=matureDistrict(profile);
  const save=exportSave(t,new Date(0));
  const u=importSave(ix,save);
  const html=draw(u);
  expect(html).toContain("district-art");
  const text=draw(u,true);
  expect(text).not.toContain("<svg");
  for(const label of ["City","Mill Lane homes","Outer Ward","0/2 doors occupied","Working",
      projects.find(p=>p.job===profile.job)!.name,civicProjects.find(p=>p.id===profile.project)!.name]){
    expect(html).toContain(label);
    expect(text).toContain(label);
  }
  expect(exportSave(t,new Date(0))).toBe(save);
});

it("shows only unlocked districts and updates when a workplace loses its worker or building",()=>{
  const t=matureDistrict(profiles[0]);
  t.land={...t.land!,population:22,grants:1,quality:[2]};
  expect(draw(t)).not.toContain("River Bank");
  expect(draw(t)).toContain("Spacious");
  expect(draw(setFolkJob(ix,t,"district:market",0))).toContain("Vacant");
  t.damaged=["market"];
  expect(draw(t)).toContain("Repair Market");
});

it("keeps the first grant accessible after either ending and stays out of the opening",()=>{
  for(const way of ["bound","mended"] as const){
    const t=timeFixture(way);
    expect(draw(t)).toContain("Review Mill Lane");
    delete t.afterStone;
    expect(draw(t)).toBe("");
  }
});
