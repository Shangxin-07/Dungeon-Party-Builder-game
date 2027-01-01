import type {Index} from "../library";
import {hashText} from "../rng";
import type {Sector} from "./demand";
import {influence,localTie} from "./localTies";
import {regionV1} from "./region";
import {planJourney,roadNetwork} from "./roads";
import {TownError,type TownState} from "./state";
import {villages,villageReport,type VillageKind} from "./villages";

export type Cargo="food"|"iron-ore"|"planks"|"glowcap";
export type Wagon={left:number;due:number;amount:number;route:string;issue?:string};
export type TradeQuote={
  id:string;signed:number;village:string;contact:string;goods:Cargo;sector:Sector;
  influence:number;covered:boolean;cost:number;wagons:[Wagon,Wagon];
};

export const coverCost=4;
export const freightCost=(points:number)=>3-points/3;

const sectors:Record<Cargo,Sector>={food:"Supplies","iron-ore":"Armour",planks:"Arms",glowcap:"Charms"};
const claims=[
  "The carrier wants payment for a replacement axle.",
  "The teamster hired a spare mule and wants the hire fee back.",
  "The driver paid a toll twice and wants the second charge covered.",
  "The carrier wants to charge for a night in a locked yard.",
  "The driver bought a new tarpaulin to keep the load dry and wants the cost back.",
  "The teamster wants wages for the extra hands who freed a stuck wheel."
];

// The weekly rota flags one food carrier's first wagon and one other
// carrier's second. Revisiting a quote or buying cover never rerolls it.
function claim(seed:number,day:number,kind:VillageKind,load:number){
  const rota=load===0?["fishing","farming"]:["stronghold","logging","hospice"];
  const week=Math.floor((day-1)/7);
  if(rota[(seed+week)%rota.length]!==kind)return;
  const turn=Math.floor(week/rota.length);
  return claims[(hashText("carrier/1/"+seed+"/"+kind)+turn)%claims.length];
}

export function tradeQuote(ix:Index,t:TownState,id:string,covered=false,lockedInfluence?:number):TradeQuote{
  const signed=t.day;
  const region=regionV1(t.regionSeed);
  const v=villages(region).find(place=>place.site.id===id);
  const points=lockedInfluence??influence(localTie(t,id));
  if(!v||!Number.isSafeInteger(signed)||signed<1||signed>Number.MAX_SAFE_INTEGER-1000||
    typeof covered!=="boolean"||![-6,-3,0,3,6].includes(points))throw new TownError("Review the village trade quote.");
  const roads=roadNetwork(region);
  // Rebuilding a quote on load must ignore projects completed after signing,
  // even when they opened before the second wagon set out.
  const stock={materials:t.materials,folk:t.folk};
  const {goods,level}=villageReport(v,signed,t);
  const wagon=(left:number,load:number):Wagon=>{
    const journey=planJourney(roads,id,"home",left)!;
    const route=[v.site.name,...journey.legs.map(l=>(l.wait?"wait "+l.wait+"d → ":"")+l.to.name)].join(" → ");
    const issue=claim(t.regionSeed,signed,v.kind,load);
    const amount=Math.min(8,villageReport(v,left,stock).surplus+level);
    return {left,due:journey.arrival,amount,route,...(issue?{issue}:{})};
  };
  const first=wagon(signed,0);
  const second=wagon(first.due+7,1);
  const unit=goods==="food"?ix.lib.townsfolk.provisionPrice:ix.item(goods).value;
  const cost=unit*(first.amount+second.amount)+freightCost(points)+(covered?coverCost:0);
  return {id,signed,village:v.site.name,contact:v.contact,goods,sector:sectors[goods],
    influence:points,covered,cost,wagons:[first,second]};
}
