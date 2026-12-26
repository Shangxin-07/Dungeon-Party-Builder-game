import {expect,it} from "vitest";
import {heroNames} from "../../content";
import {autoStart,chooseWay,launch,newTown} from "../../sim/town";
import {coreNews} from "../../sim/town/core";
import {exportSave,importSave} from "../../sim/save";
import {ix} from "../game";
import {earnedEndings} from "./Ending";

function campaign(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const crew=launch(ix,t,heroNames,"Last watch").outings[0]!;
  t.day=250;
  t.gold=5000;
  for(const heart of ix.lib.hearts){
    crew.result.core={heart:heart.id,day:1,shut:true};
    coreNews(ix,t,crew);
  }
  return t;
}

it("only records the crew when the news arrives and hides unwitnessed deaths",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const crew=launch(ix,t,heroNames,"Last watch").outings[0]!;
  crew.result.core={heart:"hearthstone",day:1,shut:true};
  crew.result.party[0]!.condition="dead";
  expect(earnedEndings(t)).toEqual([]);
  const witnessed=structuredClone(t);
  coreNews(ix,witnessed,crew);
  expect(witnessed.endings!.hearthstone!.roll[0]!.fell).toBe(true);
  coreNews(ix,t,crew,false);
  expect(t.endings!.hearthstone!.roll[0]!.fell).toBe(false);
});

it.each(["mended","bound"])("keeps only the earned %s ending, even after the guild changes",id=>{
  const t=campaign(),heart=ix.lib.hearts.at(-1)!;
  const way=heart.ways!.find(w=>w.id===id)!;
  t.buildings[way.workshop]=1;
  Object.assign(t.materials,way.materials);
  for(const h of t.roster)h.alignment="evil";
  const away=launch(ix,t,heroNames,"Other crew").outings[0]!;
  t.outings=[{...away,heroes:[t.roster[0]!.id],porters:[]}];
  const u=chooseWay(ix,t,heart,id);
  const key=heart.id+"/"+id;
  expect(u.endings![key]!.roll.map(h=>h.id)).toEqual([t.roster[1]!.id]);
  u.endings![key]!.read=true;
  u.roster=[];
  u.outings=[];
  u.trips=[];
  u.seed+=10;
  const saved=importSave(ix,exportSave(u,new Date(0)));
  expect(saved.endings![key]).toMatchObject({read:true,roll:[{alignment:"evil",words:expect.any(String)}]});
  expect(saved.endings!.hearthstone!.roll.length).toBeGreaterThan(0);
  expect(earnedEndings(saved).map(c=>c.id)).toEqual(["hearthstone","coalstone","emberstone",key]);
  delete saved.endings;
  expect(earnedEndings(saved).at(-1)?.id).toBe(key);
});
