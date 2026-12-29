import {campaignNames} from "../src/content/names";
import {autoStart,chooseWay,launch,newTown,rest,settleByRule} from "../src/sim/town";
import {beginChapter,chooseLegacy} from "../src/sim/town/afterStone";
import {coreNews} from "../src/sim/town/core";
import {ix} from "../src/ui/game";

// Small, synthetic guild for browser tests. Use actual chapter mornings, then
// clear opening prompts so that the first few nights exercise the timer.
export function timeFixture(id:"mended"|"bound"){
  const t=autoStart(ix,newTown(ix,campaignNames,4));
  const crew=launch(ix,t,campaignNames,"Last watch").outings[0]!;
  t.day=250;
  t.gold=50000;
  t.buildings.gate=4;
  for(const heart of ix.lib.hearts){
    crew.result.core={heart:heart.id,day:1,shut:true};
    coreNews(ix,t,crew);
  }
  const heart=ix.lib.hearts.at(-1)!;
  const way=heart.ways!.find(w=>w.id===id)!;
  t.buildings[way.workshop]=1;
  Object.assign(t.materials,way.materials);
  t.dungeon.stones[9]={stone:"seal-stone-ember-deeps-cleansed",level:1,day:240,damaged:false,strain:10,setting:"shut"};
  let town=beginChapter(chooseWay(ix,t,heart,id));
  for(let i=0;i<42;i++)town=settleByRule(ix,rest(ix,town,campaignNames),"sell");
  town=chooseLegacy(town,id==="mended"?"cottages":"rampart");
  for(const ending of Object.values(town.endings??{}))ending.read=true;
  town.offers=[];
  delete town.dungeon.pressure;
  return town;
}
