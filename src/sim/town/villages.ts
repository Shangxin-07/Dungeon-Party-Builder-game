import {hashText} from "../rng";
import type {Landmark,regionV1} from "./region";
import type {TownState} from "./state";
import {worksLevel} from "./villageWorks";
import {seasonAt} from "./weather";

type Good="food"|"iron-ore"|"iron-bands"|"planks"|"timber"|"spider-silk"|"glowcap";
type Season=ReturnType<typeof seasonAt>;
type Livelihood={
  title:string;
  keeper:string;
  goods:Good;
  seasons:Record<Season,[surplus:number,need:Good,amount:number,reason:string]>;
};

export const livelihoods={
  fishing:{
    title:"Fishing village",keeper:"Net maker",goods:"food",
    seasons:{
      Spring:[6,"planks",6,"The flood took the bottom steps off the landing."],
      Summer:[18,"spider-silk",2,"The shoals are in. Half our nets still have holes."],
      Autumn:[12,"timber",4,"The smokehouses need another week of fires."],
      Winter:[4,"iron-bands",2,"Ice split the hoops on our last two brine barrels."]
    }
  },
  stronghold:{
    title:"Mountain stronghold",keeper:"Gate captain",goods:"iron-ore",
    seasons:{
      Spring:[5,"planks",8,"The thaw stripped the decking off the watch platform."],
      Summer:[8,"timber",6,"We need fresh props before we open the lower seam."],
      Autumn:[6,"iron-bands",4,"We’re bracing the gates before the first snow."],
      Winter:[2,"food",16,"The winter watch is down to one hot meal a day."]
    }
  },
  logging:{
    title:"Logging village",keeper:"Sawyer",goods:"planks",
    seasons:{
      Spring:[8,"iron-bands",3,"The saw frame rocks on every stroke."],
      Summer:[14,"food",12,"Two extra crews are cutting this week. Both brought their appetites."],
      Autumn:[10,"spider-silk",2,"We need a new sling to lift the wet logs."],
      Winter:[4,"glowcap",2,"The night crew needs light that won’t set the sawdust alight."]
    }
  },
  hospice:{
    title:"Pilgrim hospice",keeper:"Herbalist",goods:"glowcap",
    seasons:{
      Spring:[3,"spider-silk",2,"Our last roll of clean dressings went on a pilgrim’s leg."],
      Summer:[5,"planks",4,"We’re putting a roof over the courtyard beds."],
      Autumn:[4,"food",10,"The last pilgrims of the season brought three sick families."],
      Winter:[2,"timber",6,"The children’s ward needs a fire through the night."]
    }
  },
  farming:{
    title:"Farming village",keeper:"Miller",goods:"food",
    seasons:{
      Spring:[5,"iron-ore",3,"The smith needs metal for the ploughshares before sowing."],
      Summer:[10,"planks",5,"We’re building another bin for the early grain."],
      Autumn:[24,"iron-bands",3,"The mill wheel shudders when we load the second stone."],
      Winter:[12,"timber",5,"The granary roof won’t take another heavy snow."]
    }
  }
} as const satisfies Record<string,Livelihood>;
export type VillageKind=keyof typeof livelihoods;
export type Village={site:Landmark;kind:VillageKind;near:string;contact:string};
type Region=ReturnType<typeof regionV1>;

// Assign the four specialist trades together. A greedy first pick could take
// the only good mountain site for fishing. The fifth village farms the land.
export function villages({sites,rivers}:Region){
  const places=sites.filter(s=>s.kind==="Village");
  const features={
    fishing:rivers.flatMap(r=>r.course.map(p=>({...p,name:r.name}))),
    stronghold:sites.filter(s=>s.kind==="Mountains"),
    logging:sites.filter(s=>s.kind==="Forest"),
    hospice:sites.filter(s=>s.kind==="Ruins")
  };
  const order=["fishing","stronghold","logging","hospice"] as const;
  const scores=order.map(kind=>places.map(site=>{
    const closest=features[kind].map(p=>({name:p.name,distance:Math.hypot(site.x-p.x,site.y-p.y)}))
      .sort((a,b)=>a.distance-b.distance)[0]!;
    return {site,kind,near:closest.name,distance:Math.round(closest.distance)};
  }));
  type Match=Omit<Village,"contact">;
  let best:Match[]=[],cost=Infinity;
  function assign(matches:Match[],total:number){
    if(total>=cost)return;
    const candidates=scores[matches.length];
    if(!candidates){
      const site=places.find(p=>!matches.some(m=>m.site===p))!;
      best=[...matches,{site,kind:"farming",near:""}];
      cost=total;
      return;
    }
    for(const {site,kind,near,distance} of candidates){
      if(!matches.some(m=>m.site===site))assign([...matches,{site,kind,near}],total+distance);
    }
  }
  assign([],0);
  const names=["Nessa","Gareth","Hilda","Corin","Linnet","Piers","Elin","Osric","Una","Bram","Meriel","Jory"];
  return best.map(({kind,site,near}):Village=>{
    const index=hashText("village/"+site.name+"/"+kind)%names.length;
    return {site,kind,near,contact:names.splice(index,1)[0]!};
  });
}

export type GuildStock=Pick<TownState,"materials"|"folk"|"regionLife"|"localTies">;

// The forecast belongs to the arrival season. Guild counts are always a
// snapshot of the current stores, never a promise of future availability.
export function villageReport(v:Village,day:number,stock:GuildStock){
  const work=livelihoods[v.kind],season=seasonAt(day);
  const [base,need,amount,reason]=work.seasons[season];
  const level=worksLevel(stock.regionLife?.villages[v.site.id],day);
  const surplus=base+level;
  const held=need==="food"?stock.folk.food:stock.materials[need]??0;
  return {day,season,goods:work.goods,surplus,level,need,amount,reason,held,short:Math.max(0,amount-held)};
}
