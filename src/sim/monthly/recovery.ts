import {hashText} from "../rng";
import floor from "../../content/floors/diggings";
import {adults,arrive,deploy,leave} from "./community";
import type {LegacySettlement,Settlement} from "./diggings";

// Count only months witnessed by this census. A legacy settlement may
// already have issued more IDs than it has living residents.
export const growth={
  maturity:12*12, birth:12, migration:6, hunger:3, drill:2, relief:3,
  repair:2, building:4, startingBeds:30, reserve:2,
};
export type Recovery={
  month:number;founding:number;beds:number;
  births:number;migrants:number;reinforcements:number;departed:number;
  children:{id:number;grown:number}[];
  family:number;welcome:number;hunger:number;drill:number;relief:number;
  repair:number;building:number;
};

export function newRecovery(s:LegacySettlement & {community?:Settlement["community"]}):Recovery{
  return {
    month:0,founding:s.community?.issued??s.population,
    beds:Math.max(growth.startingBeds,2*Math.ceil(s.population/2)),
    births:0,migrants:0,reinforcements:0,departed:0,children:[],
    family:0,welcome:0,hunger:0,drill:0,relief:0,repair:0,building:0,
  };
}

// One local harvest even during a blockade. A larger settlement gets
// another grain cart to feed the additional households.
export function provisions(s:Settlement){
  const local=1,delivery=s.blocked.track?0:s.recovery.beds>=34?3:2;
  const mouths=Math.ceil(s.population/16);
  return {local,delivery,mouths};
}

export function volunteers(s:Settlement){
  if(s.community.alert||s.food<4||s.morale<3)return 0;
  return Math.max(0,adults(s)-growth.reserve);
}

export const postNeeded=(s:Settlement):"guards"|"scouts"|undefined=>s.guards<4?"guards":s.scouts<2?"scouts":undefined;

function provisionsAndHunger(s:Settlement,raid:boolean,events:string[]){
  const r=s.recovery;
  const {local,delivery,mouths}=provisions(s);
  const old=s.food;
  s.food=Math.max(0,Math.min(6,s.food+local+delivery-mouths-Number(raid)));
  if(s.food>=4)s.morale=Math.min(6,s.morale+1);
  if(s.food<=1){
    s.morale=Math.max(0,s.morale-1);
    if(old>1)events.push(s.community.name+" is rationing food. The watch has stopped recruiting.");
    if(++r.hunger===growth.hunger){
      r.hunger=0;
      if(adults(s)>growth.reserve){
        leave(s);
        events.push("After three hungry months a resident left "+s.community.name+" to look for work.");
      }
    }
  }else{
    r.hunger=0;
    if(old<=1)events.push("The worst of the shortage in "+s.community.name+" has passed.");
  }
}

// Repair the gate first. A shortage, an alarm or a cut pauses work. A
// second assault destroys partially completed repairs along with the gate.
function build(s:Settlement,events:string[]){
  const r=s.recovery;
  if(s.blocked.track||s.community.alert||adults(s)<growth.reserve)return;
  if(s.status==="hostile"&&s.defences<3){
    if(++r.repair===growth.repair){
      r.repair=0;
      s.defences++;
      events.push(s.community.name+" repaired the stockade. Defences "+s.defences+"/3.");
    }
  }else if(r.beds<floor.capacity&&s.population+2>=r.beds){
    if(++r.building===growth.building){
      r.building=0;
      r.beds=Math.min(floor.capacity,r.beds+2);
      events.push(s.community.name+" made room for two more residents. "+r.beds+" beds in all.");
    }
  }
}

// A drill moves an existing adult. Tunnel reinforcements need a vacant
// bed and an unfilled post. Do not call for help once the vacancy closes.
function recruit(s:Settlement,events:string[]){
  const r=s.recovery;
  let post=postNeeded(s);
  if(s.status!=="hostile"||!post){
    r.drill=r.relief=0;
    return;
  }
  if(s.food<3||s.morale<2)return;
  if(adults(s)>growth.reserve&&++r.drill===growth.drill){
    r.drill=0;
    deploy(s,post,s[post]+1);
    events.push("A resident finished training with "+s.community.groups[post].name+".");
    post=postNeeded(s);
  }
  if(!post){r.relief=0;return;}
  if(!s.blocked.tunnel&&s.population<r.beds&&++r.relief===growth.relief){
    r.relief=0;
    arrive(s,"reinforcements");
    deploy(s,post,s[post]+1);
    events.push("A reinforcement came through the drain tunnel to join "+s.community.groups[post].name+".");
    if(!postNeeded(s))r.drill=0;
  }
}

// Vary small household news without spending a town or combat roll.
const cradle=[
  "A neighbour passed a cradle down the row.",
  "The night watch wrapped the bell in an old sock.",
  "The baker stamped a tiny footprint into the first loaf.",
  "Someone has been practising a lullaby on a tin whistle.",
  "An aunt has already made three pairs of boots.",
  "The family kept the lamp burning until the last shift came home.",
];

function families(s:Settlement,events:string[]){
  const r=s.recovery;
  if(s.population<r.beds&&adults(s)>=2&&++r.family===growth.birth){
    r.family=0;
    const id=arrive(s,"births");
    r.children.push({id,grown:r.month+growth.maturity});
    const detail=cradle[(hashText(s.community.name)+r.births)%cradle.length];
    events.push("A child was born in "+s.community.name+". "+detail);
  }
  if(s.population<r.beds&&!s.blocked.tunnel&&++r.welcome===growth.migration){
    r.welcome=0;
    arrive(s,"migrants");
    events.push("A new resident came through the drain tunnel and settled in "+s.community.name+".");
  }
}

// The raid party has returned. Plunder, if any, arrives only after the
// guild answers the interruption. It cannot pay for this month's work.
export function recover(s:Settlement,raid:boolean,events:string[]){
  const r=s.recovery;
  r.month++;
  while(r.children.length&&r.children[0]!.grown<=r.month){
    r.children.shift();
    events.push("A child of "+s.community.name+" came of age and joined the adult workforce.");
  }
  provisionsAndHunger(s,raid,events);
  recruit(s,events);
  if(s.food>=4&&s.morale>=4){
    build(s,events);
    families(s,events);
  }
}

export function validateRecovery(s:Settlement){
  const r=s.recovery;
  const count=(n:number,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
  function check(ok:unknown){
    if(!ok)throw new Error("The Diggings recovery record is inconsistent.");
  }
  check(r&&count(r.month)&&count(r.founding)&&r.founding>=1&&count(r.beds,floor.capacity)&&
    r.beds>=Math.max(s.population,growth.startingBeds)&&r.beds%2===0&&Array.isArray(r.children));
  for(const [key,limit] of [
    ["family",growth.birth],["welcome",growth.migration],["hunger",growth.hunger],
    ["drill",growth.drill],["relief",growth.relief],["repair",growth.repair],["building",growth.building],
  ] as const)check(count(r[key],limit-1)&&r[key]<=r.month);
  check(count(r.births)&&count(r.migrants)&&count(r.reinforcements)&&count(r.departed)&&
    r.births*growth.birth+r.family<=r.month&&r.migrants*growth.migration+r.welcome<=r.month&&
    r.reinforcements*growth.relief+r.relief<=r.month&&r.departed*growth.hunger+r.hunger<=r.month&&
    r.founding+r.births+r.migrants+r.reinforcements===s.community.issued);
  check(r.children.length<=r.births&&r.births-r.children.length<=Math.max(0,Math.floor((r.month-growth.maturity)/growth.birth)));
  let id=r.founding,grown=growth.maturity;
  for(const child of r.children){
    check(child&&s.community.residents.includes(child.id)&&child.id>id&&
      count(child.grown,r.month+growth.maturity)&&child.grown>r.month&&child.grown>=grown+growth.birth);
    id=child.id;
    grown=child.grown;
  }
  check((s.status==="hostile"||!r.drill&&!r.relief&&!r.repair)&&(s.defences<3||!r.repair));
}
