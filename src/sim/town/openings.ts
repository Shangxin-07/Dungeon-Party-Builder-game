import {sealStoneId} from "../../content/types";
import {addNewFloors,dungeonDay} from "../dungeon";
import type {Index} from "../library";
import {beginChapter,chapterDays,chapterMorning} from "./afterStone";
import {housePerson,residents} from "./civilians";
import {growingUp,inviteAdult} from "./generations";
import {news} from "./internal";
import {reservedNames} from "./names";
import {household} from "./origins";
import {newPerson} from "./people";
import {autoStart} from "./roster";
import {newTown} from "./start";
import type {TownState} from "./state";
import {storyDay} from "./story";
import {DAYS_PER_YEAR} from "./year";

export const openings={
  camp:{
    title:"Mining camp",
    text:"The original opening. Put the miners to work, hold the pit and build the Guild Hall. The Tutorial button starts the guide."
  },
  debt:{
    title:"Inherited debt",
    text:"The old master left 70 gold and four adventurers owed 25 each. Shares come out before wages. Earn the shortfall on a first trip."
  },
  exiles:{
    title:"Exiles",
    text:"The miners escaped with 80 gold and a cart of iron ore. Trade for timber and guard the pit with what you have."
  },
  wealth:{
    title:"Wealthy novice",
    text:"The hall is yours. You have 2,000 gold and four recruits awaiting their first classes. Choose the crew and buy their kit."
  },
  ruin:{
    title:"Ruined guild",
    text:"The Pit Gate, Palisade and Blacksmith lie in ruins. Four heroes remain. Spend the last 125 gold on repairs or risk an early delve."
  },
  peace:{
    title:"The Long Peace",
    text:"Take over after the last watch mended the Emberstone. Choose a legacy, put households to work and grow the town with 1,200 gold."
  },
  watch:{
    title:"The Kiln watch",
    text:"Take over after the last watch bound the Emberstone. Choose a legacy and keep gate 9 standing. You have 1,200 gold and repair supplies."
  },
  family:{
    title:"Family succession",
    text:"An adventurer’s daughter has come of age. Hire her from Looking for work, prepare a will and send two generations on a shared expedition."
  }
} as const;
export type Opening=keyof typeof openings;

// The old watch hands over a world, never a fabricated expedition, roll of
// honour or personal achievement. Day 1 records the inherited stairs and cores.
// Play out the chapter's gateway pressure before the new crew signs on.
function inheritTown(ix:Index,town:TownState,peace:boolean){
  const by="The previous watch", d=town.dungeon;
  for(const heart of ix.lib.hearts)d.hearts[heart.id]={reached:1,shut:{day:town.day,by}};
  d.hearts.emberstone!.way={id:peace?"mended":"bound",day:town.day};
  addNewFloors(ix,d);
  for(const set of ix.lib.shards){
    for(const shard of set.shards)town.shards[shard.id]={found:town.day,recoveredBy:by};
    d.stones[set.floor]={
      day:town.day,by,stone:sealStoneId(set,peace?"cleansed":"bound"),
      setting:"shut",level:3,strain:0,damaged:false,
    };
  }
  if(peace)for(const f of d.floors)f.population=0;
  Object.assign(town.buildings,{
    "guild-hall":2, farm:1, cottages:1, blacksmith:1, market:1,
    [peace?"temple":"black-market"]:1,
    ...(!peace&&{gate:2,palisade:2,watchtower:1}),
  });
  town.gold=1200;
  Object.assign(town.materials,{planks:8,"iron-bands":8,"deep-silver":4});
  storyDay(ix,town);
  const t=beginChapter(town);
  for(let i=0;i<chapterDays;i++){
    t.dungeon=dungeonDay(ix,t.dungeon).dungeon;
    t.day++;
    chapterMorning(ix,t);
  }
  t.news=[];
  return t;
}

function familyRoll(ix:Index,t:TownState){
  const parent=t.roster[0]!;
  const home="family/"+household(t,parent.id)!.members[0];
  const p=newPerson(t,parent.id+"/daughter","daughter",reservedNames(t),parent.id,parent.id);
  housePerson(t,p,home);
  p.life!.born=t.day-18*DAYS_PER_YEAR;
  parent.civilian={home,born:t.day-40*DAYS_PER_YEAR,trade:"miner"};
  growingUp(t);
  return inviteAdult(ix,t,p.id);
}

export function openCampaign(ix:Index,names:readonly string[],seed:number,opening:Opening):TownState{
  const camp=opening==="camp"||opening==="exiles";
  let t=newTown(ix,names,seed,{camp,skipOpening:!camp});
  if(opening==="camp")return t;
  t.opening=opening;
  switch(opening){
    case "exiles":
      t.gold=80;
      t.materials["iron-ore"]=8;
      break;
    case "wealth":
      t.gold=2000;
      break;
    case "debt":
      t=autoStart(ix,t);
      t.gold=70;
      for(const h of t.roster)h.owed=25;
      break;
    case "ruin":
      t=autoStart(ix,t);
      t.buildings.blacksmith=1;
      t.damaged=["gate","palisade","blacksmith"];
      t.gold=125;
      break;
    case "family":
      t.buildings["guild-hall"]=2;
      t.gold=250;
      t=familyRoll(ix,autoStart(ix,t));
      break;
    case "peace":
    case "watch":{
      t=autoStart(ix,inheritTown(ix,t,opening==="peace"));
      // A post-chapter town needs a local household to take the first
      // commission, even on a map where all the new crew's kin live away.
      const kin=residents(t).filter(p=>p.status==="alive");
      if(kin.length&&!kin.some(p=>t.homes![p.life.home]!.local))
        t.homes![kin[0]!.life.home]={local:true,address:"1 Watch Lane"};
      break;
    }
  }
  const info=openings[opening];
  news(t,info.title+" · "+info.text,"story");
  return t;
}
