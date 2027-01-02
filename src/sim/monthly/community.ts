import floor from "../../content/floors/diggings";
import {createRng,hashText} from "../rng";
import type {LegacySettlement,Route,Settlement} from "./diggings";

export const posts=["guards","scouts","raiders"] as const;
export type Post=typeof posts[number];
type Company={name:string;members:number[];lost:number};
type Approach={holder:"contested"|"goblins"|"guild"|"shared";intel:number};
export type Community={
  name:string;leaderId:number;issued:number;residents:number[];
  groups:Record<Post,Company>;routes:Record<Route,Approach>;alert:number;
};

function names(seed:number){
  // Separate draws from the settlement leader, town and combat streams.
  const rng=createRng(hashText("Diggings/"+seed));
  return {
    name:rng.pick(["Wick Hollow","Low Lantern","Chalkstairs","The Nine Ovens","Copper Bend","Blackwater Ford"]),
    guards:rng.pick(["Gatekeepers","Iron Aprons","Oak Shields","The Last Key"]),
    scouts:rng.pick(["Lamp Snuffers","The Long Ears","Chalk Hands","Moth Eyes"]),
    raiders:rng.pick(["Red Sacks","Hook Gang","The Borrowers","Cart Runners"]),
  };
}

// A roster starts with one leader and disjoint groups. On an old save the
// count is a census today, never an invented list of past casualties.
export function census(s:LegacySettlement,seed:number):Community{
  const labels=names(seed);
  let issued=1;
  const issue=(n:number)=>Array.from({length:n},()=>++issued);
  const company=(post:Post)=>({name:labels[post],members:issue(s[post]),lost:0});
  const approach=(r:Route):Approach=>({
    holder:s.status==="passage"?"shared":s.status==="taken"||s.blocked[r]?"guild":r==="track"?"contested":"goblins",
    intel:0,
  });
  const groups={guards:company("guards"),scouts:company("scouts"),raiders:company("raiders")};
  const residents=issue(s.population-issued);
  return {name:labels.name,leaderId:1,issued,residents,groups,
    routes:{track:approach("track"),tunnel:approach("tunnel")},alert:0};
}

// Children keep their resident IDs until they come of age. Always take
// an adult, including during an emergency muster or a shortage.
export function adults(s:Settlement){
  return s.community.residents.length-s.recovery.children.length;
}
function takeAdult(s:Settlement){
  const {residents}=s.community;
  for(let i=residents.length-1;i>=0;i--){
    if(!s.recovery.children.some(child=>child.id===residents[i]))return residents.splice(i,1)[0]!;
  }
  throw new Error("No adult resident available in the Diggings.");
}

export function deploy(s:Settlement,post:Post,target:number){
  const team=s.community.groups[post];
  while(team.members.length<target&&adults(s)>0)team.members.push(takeAdult(s));
  s[post]=team.members.length;
}
export function standDown(s:Settlement,post:Post){
  const {groups,residents}=s.community;
  residents.push(...groups[post].members.splice(0).reverse());
  s[post]=0;
}
export function arrive(s:Settlement,source:"births"|"migrants"|"reinforcements"){
  if(s.population>=s.recovery.beds||s.population>=floor.capacity)throw new Error("No room in the Diggings.");
  const id=++s.community.issued;
  s.community.residents.push(id);
  s.recovery[source]++;
  s.population++;
  return id;
}
export function leave(s:Settlement){
  takeAdult(s);
  s.recovery.departed++;
  s.population--;
}
export function casualty(s:Settlement,post:Post,id:number){
  const group=s.community.groups[post],slot=group.members.indexOf(id);
  if(slot<0)throw new Error("This goblin is no longer on duty.");
  group.members.splice(slot,1);
  group.lost++;
  s[post]--;
  s.population--;
}

export function validateCommunity(s:Settlement,seed?:number){
  const c=s.community,labels=seed===undefined?undefined:names(seed);
  function check(ok:unknown){
    if(!ok)throw new Error("The Diggings roster or territorial record is inconsistent.");
  }
  check(c&&c.leaderId===1&&c.groups&&c.routes&&typeof c.name==="string"&&c.name&&(!labels||c.name===labels.name));
  check(Number.isSafeInteger(c.issued)&&c.issued>=s.population&&Array.isArray(c.residents)&&
    Object.keys(c.groups).length===3&&Object.keys(c.routes).length===2);
  const ids=[c.leaderId,...c.residents];
  let lost=0;
  for(const post of posts){
    const group=c.groups[post];
    check(group&&typeof group.name==="string"&&group.name&&(!labels||group.name===labels[post])&&
      Array.isArray(group.members)&&group.members.length===s[post]&&Number.isSafeInteger(group.lost)&&group.lost>=0);
    ids.push(...group.members);
    lost+=group.lost;
  }
  check(ids.length===s.population&&new Set(ids).size===ids.length&&
    ids.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=c.issued)&&s.population+lost+s.recovery.departed===c.issued);
  check(Number.isInteger(c.alert)&&c.alert>=0&&c.alert<=3&&(!c.alert||s.status==="hostile"&&s.scouts));
  for(const r of ["track","tunnel"] as const){
    const route=c.routes[r];
    check(route&&Number.isInteger(route.intel)&&route.intel>=0&&route.intel<=s.intelligence);
    check(s.status==="passage"?route.holder==="shared":s.status==="taken"||s.blocked[r]?
      route.holder==="guild":["contested","goblins","guild"].includes(route.holder));
  }
}
