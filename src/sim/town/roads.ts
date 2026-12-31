import type {Landmark,Point,River} from "./region";
import {seasonAt} from "./weather";

export type Road={
  id:string; a:Landmark; b:Landmark;
  kind:"Road"|"Track"|"Pass";
  crossing?:{at:Point;river:River;kind:"Bridge"|"Ford"};
};

// Intersect the actual river segments, so a bridge stays on the water
// even when a bend moves either side of the sector boundary.
function intersect(a:Point,b:Point,c:Point,d:Point){
  const x=b.x-a.x,y=b.y-a.y,u=d.x-c.x,v=d.y-c.y;
  const det=x*v-y*u;
  if(!det)return;
  const t=((c.x-a.x)*v-(c.y-a.y)*u)/det;
  const s=((c.x-a.x)*y-(c.y-a.y)*x)/det;
  if(t>=0&&t<=1&&s>=0&&s<=1)return {x:a.x+x*t,y:a.y+y*t};
}

function crossing(a:Landmark,b:Landmark,rivers:River[]):Road["crossing"]{
  for(const river of rivers){
    const path=river.course;
    for(let i=1;i<path.length;i++){
      const at=intersect(a,b,path[i-1]!,path[i]!);
      if(!at)continue;
      // The central east-west and north-south roads have permanent bridges.
      const central=Math.abs(at.x-300)<20||Math.abs(at.y-168)<20;
      return {at,river,kind:central?"Bridge":"Ford"};
    }
  }
}

export function roadNetwork({sites,rivers}:{sites:Landmark[];rivers:River[]}){
  const roads:Road[]=[];
  for(const [i,a] of sites.entries())for(const b of sites.slice(i+1)){
    const dx=Math.abs(Math.floor(a.x/120)-Math.floor(b.x/120));
    const dy=Math.abs(Math.floor(a.y/112)-Math.floor(b.y/112));
    if(dx+dy!==1)continue;
    const terrain=[a.kind,b.kind];
    const kind=terrain.includes("Mountains")?"Pass":
      terrain.includes("Forest")||terrain.includes("Ruins")?"Track":"Road";
    roads.push({id:[a.id,b.id].sort().join("/"),a,b,kind,crossing:crossing(a,b,rivers)});
  }
  return roads;
}

function closure(road:Road,day:number){
  const season=seasonAt(day);
  if(road.kind==="Pass"&&season==="Winter")return "Winter snow closes the pass";
  if(road.crossing?.kind==="Ford"&&season==="Spring")return "Spring floods close the ford";
}

// A traveller must clear the whole leg before a closure. Arrival is the
// morning after the last travel day. A slower season costs at most one day,
// so starting an open leg later can never bring the arrival forward.
export function passage(road:Road,ready:number){
  const reasons=new Set<string>();
  for(let start=ready;;start++){
    const season=seasonAt(start);
    const slow=season==="Winter"?"Winter ice":season==="Autumn"&&road.kind==="Track"?"Autumn mud":undefined;
    const days=({Road:1,Track:2,Pass:3}[road.kind])+
      Number(road.crossing?.kind==="Ford")+Number(!!slow);
    let blocked;
    for(let day=start;day<start+days;day++){
      blocked=closure(road,day);
      if(blocked)break;
    }
    if(!blocked)return {start,days,arrival:start+days,wait:start-ready,reasons:[...reasons],slow};
    reasons.add(blocked);
  }
}

type Leg=ReturnType<typeof passage>&{road:Road;from:Landmark;to:Landmark};
export type Journey={arrival:number;legs:Leg[]};

// Earliest arrival with waiting at landmarks. Both directions share a road.
// Ties retain the first route in the fixed chart order.
export function planJourney(roads:Road[],origin:string,destination:string,day:number,bridgesOnly=false){
  const frontier=new Map<string,Journey>([[origin,{arrival:day,legs:[]}]]);
  const done=new Set<string>();
  while(frontier.size){
    const [id,best]=[...frontier].reduce((a,b)=>a[1].arrival<=b[1].arrival?a:b);
    if(id===destination)return best;
    frontier.delete(id);
    done.add(id);
    for(const road of roads){
      if(bridgesOnly&&road.crossing?.kind==="Ford")continue;
      if(road.a.id!==id&&road.b.id!==id)continue;
      const [from,to]=road.a.id===id?[road.a,road.b]:[road.b,road.a];
      if(done.has(to.id))continue;
      const leg={road,from,to,...passage(road,best.arrival)};
      if(leg.arrival<(frontier.get(to.id)?.arrival??Infinity))
        frontier.set(to.id,{arrival:leg.arrival,legs:[...best.legs,leg]});
    }
  }
}
