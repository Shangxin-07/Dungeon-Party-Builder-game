import {grants,housingTiers,localPeople} from "./expansion";
import {book,edit,news} from "./internal";
import {TownError,type TownState} from "./state";

export const movingCost=10;
export const oldStreets=-1;
const address=(door:number,district:number)=>door+" "+grants[district]!.name;

export function neighbourhoods(t:TownState){
  const families=new Map<string,string[]>();
  for(const {home,name} of localPeople(t).values()){
    const names=families.get(home)??[];
    names.push(name);
    families.set(home,names);
  }
  const districts=grants.slice(0,t.land?.grants??0).map(({name},id)=>{
    const level=t.land?.quality?.[id]??0;
    return {id,name,level,tier:housingTiers[level]!,next:housingTiers[level+1],
      neighbours:[] as string[],vacant:""};
  });
  const used=new Set<string>();
  for(const [id,home] of Object.entries(t.homes??{})){
    used.add(home.address);
    const district=home.moves?.at(-1)?.district??oldStreets;
    // A temporarily absent household keeps its door.
    if(district!==oldStreets)districts[district]!.neighbours.push(
      home.address+" · "+(families.get(id)?.join(", ")??"Reserved"));
  }
  for(const d of districts)for(let door=1;door<=d.tier.doors;door++){
    const place=address(door,d.id);
    if(!used.has(place)){d.vacant=place;break;}
  }
  return {districts,families};
}

function requireOpen(t:TownState){
  if(t.closed||t.camp||!t.afterStone?.finish||!t.land)throw new TownError("Open land before managing homes.");
}

export function improveHousing(town:TownState,id:number,expectedLevel:number){
  requireOpen(town);
  const level=town.land!.quality?.[id]??0;
  const next=housingTiers[level+1];
  if(!Number.isInteger(id)||id<0||id>=town.land!.grants||level!==expectedLevel||!next)
    throw new TownError("Review the housing offer.");
  if(town.gold<next.cost)throw new TownError("Not enough gold.");
  const t=edit(town);
  const quality=t.land!.quality??=[];
  while(quality.length<=id)quality.push(0);
  quality[id]=level+1;
  book(t,"built",-next.cost);
  news(t,grants[id]!.name+" · "+next.name+" homes now have "+next.doors+" household places.","good");
  return t;
}

export function moveHousehold(town:TownState,key:string,district:number,quote:string){
  requireOpen(town);
  const {districts,families}=neighbourhoods(town);
  const home=town.homes?.[key];
  if(!home?.local||!families.has(key))throw new TownError("Choose a local household.");
  const from=home.address;
  const to=district===oldStreets?home.moves?.[0]?.from:districts[district]?.vacant;
  if(!Number.isInteger(district)||!to||to!==quote||district===(home.moves?.at(-1)?.district??oldStreets))
    throw new TownError("Review the available address.");
  if(town.gold<movingCost)throw new TownError("Not enough gold.");
  const t=edit(town);
  const house=t.homes![key]!;
  (house.moves??=[]).push({day:t.day,from,to,district});
  house.address=to;
  book(t,"built",-movingCost);
  news(t,families.get(key)!.join(", ")+" moved from "+from+" to "+to+".","story");
  return t;
}

export function validMoves(t:TownState){
  const occupied=new Set<string>();
  for(const h of Object.values(t.homes??{})){
    if(h.moves===undefined)continue;
    if(!h.local||!t.land||!Array.isArray(h.moves)||!h.moves.length)return false;
    let last=0,previous=oldStreets;
    const original=h.moves[0]?.from;
    if(typeof original!=="string"||!original||occupied.has(original))return false;
    occupied.add(original);
    let current=original;
    for(const m of h.moves){
      if(!m||!Number.isSafeInteger(m.day)||m.day<1||m.day<last||m.day>t.day||m.from!==current||
        !Number.isInteger(m.district)||m.district===previous||m.district<oldStreets||m.district>=t.land.grants)return false;
      if(m.district===oldStreets){
        if(m.to!==original)return false;
      }else{
        const tier=housingTiers[t.land.quality?.[m.district]??0]!;
        const door=parseInt(m.to,10);
        if(!(door>=1&&door<=tier.doors)||m.to!==address(door,m.district))return false;
      }
      current=m.to;
      previous=m.district;
      last=m.day;
    }
    if(h.address!==current||(current!==original&&occupied.has(current)))return false;
    occupied.add(current);
  }
  return Object.values(t.homes??{}).every(h=>h.moves||!occupied.has(h.address));
}
