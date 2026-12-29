import { applyKills, patrolNeeded, dungeonDay, spawnRate, type DungeonState } from "./dungeon";
import type { Index } from "./library";

export interface Muster {
  firstEstimate?: { day:number; strength:number };
  floor:number;
  due:number; // dungeon clock
  allies?:number;
  cutOff?:number; // committed support lost before arrival, for the morning report
  siege:boolean;
}
export interface Pressure {
  threshold?:number;
  charge:number;
  waves:number;
  pending?:Muster;
}

export function accessible(d:DungeonState,depth:number) {
  for(let i=1;i<depth;i++){
    const gate=d.stones[i];
    if(d.seals?.[i] || (gate&&!gate.damaged&&gate.setting!=="open"))return false;
  }
  return true;
}

export const neglect=(d:DungeonState,i:number)=>Math.max(0,d.days-(d.floors[i]!.lastCull??0));
function canSupport(d:DungeonState,floor:number){
  const f=d.floors[floor-1];
  return !!f && accessible(d,floor) && f.population>=5 && (f.lastCull===undefined || neglect(d,floor-1)>=6);
}

export function bandPower(d:DungeonState,m:Muster){
  if(!accessible(d,m.floor))return 0;
  const f=d.floors[m.floor-1]!;
  if(f.population<4)return 0;
  const allies=m.allies && canSupport(d,m.allies);
  const quiet=neglect(d,m.floor-1);
  // Anchor the strength band to the announced attack date.
  const day=m.due+1;
  const stage=day<=30?0:day<=60?1:day<=90?2:day<=160?3:day<=260?4:day<=380?5:6;
  const [low,high]=(m.siege
    ? [[14,18],[18,26],[26,38],[35,48],[39,54],[43,62],[47,70]]
    : [[6,12],[10,18],[15,25],[20,32],[22,37],[25,42],[28,47]])[stage]!;
  const strength=low!+Math.round((high!-low!)*
    (.5*Math.min(1,quiet/16)+.25*Math.min(1,f.population/24)+.25*Math.min(1,(m.floor-1)/4)));
  // Ordinary coordinated attacks can threaten a completed wall. A siege
  // already includes its escort in the published strength band.
  const cutOff=m.cutOff || (m.allies && !allies);
  const cap=f.population*(1+stage*.35);
  let power=Math.min(cap,strength);
  if(!m.siege && allies)power+=4+Math.max(0,stage-3);
  if(m.siege && !allies){
    // Late siege plans depend on their relief column. Losing a committed
    // column disrupts the march more than setting out alone.
    if(cutOff && stage>=2)power-=8;
    else power=Math.min(cap,strength-4);
  }
  const suppressed=quiet<3 ? .62 : quiet<6 ? .80 : 1;
  return Math.max(1,Math.round(power*suppressed));
}

/** Project only public conditions through the attack night. */
export function projectedBand(ix:Index,d:DungeonState,m:Muster){
  if(d.days<12)return bandPower(d,m);
  let work=d;
  while(work.days<=m.due && work.pressure?.pending?.due===m.due){
    const next=guildNight(ix,work,true);
    if(work.days===m.due)return next.attack ? next.day.strength : 0;
    work=next.dungeon;
  }
  return 0;
}

/** Counterfactual only. No party results or future kill logs are consulted. */
export function patrolPreview(ix:Index,d:DungeonState,m:Muster,floor:number){
  const needed=patrolNeeded(d,floor);
  const after=applyKills(d,{[floor]:needed});
  return {floor,needed,strength:projectedBand(ix,after,m)};
}

// One transition for both the watchtower projection and the real night.
// The ordinary overflow still travels through the seal and gateway model.
export function guildNight(ix:Index,d:DungeonState,active:boolean){
  if(!active||d.days<12||!spawnRate(ix,d)){
    const result=dungeonDay(ix,d);
    // Closing a heart cancels any march still on the clock.
    delete result.dungeon.pressure;
    return {...result,attack:undefined};
  }
  const work=structuredClone(d);
  const pressure=work.pressure??={charge:0,waves:0};
  const candidates:number[]=[];
  for(let i=0;i<work.floors.length;i++){
    const f=work.floors[i]!,age=neglect(work,i);
    if(i<work.floors.length-1&&age>=4){
      const cap=ix.floor(i+1).capacity;
      if(f.population<cap)f.population=Math.min(cap,f.population+(age>=9?2:1));
      // A vanguard can move before the whole floor fills.
      if(i>0&&age>=6&&age%4===2&&f.population>=8&&!work.seals?.[i]&&
        (!work.stones[i]||work.stones[i]!.damaged||work.stones[i]!.setting==="open")){
        const above=work.floors[i-1]!;
        f.population-=2;
        above.level=(above.population*above.level+2*(i+.25))/(above.population+2);
        above.population+=2;
        above.vanguard=i+1;
      }
    }
    if(f.population>=6&&age>=3&&accessible(work,i+1))candidates.push(i+1);
  }
  const m=pressure.pending;
  if(m?.allies && !canSupport(work,m.allies)){
    m.cutOff=m.allies;
    delete m.allies;
  }
  const power=m&&m.due<=work.days?bandPower(work,m):0;
  if(m&&m.due<=work.days){
    delete pressure.pending;
    pressure.charge=0;
    delete pressure.threshold;
    if(power){
      // Strength can exceed headcount. Negative populations corrupt the
      // weighted level when the next group moves upstairs.
      const source=work.floors[m.floor-1]!;
      source.population-=Math.min(source.population,power,8);
      if(m.allies)
        work.floors[m.allies-1]!.population-=3;
      pressure.waves++;
    }
  }else if(!m&&candidates.length){
    pressure.charge+=Math.min(1.6,.75+.17*candidates.length);
    // Hold the mobilisation target steady across forecasts and reloads.
    pressure.threshold??=6+((pressure.waves*7+work.days+work.floors.reduce((n,f)=>n+f.population,0))%9)*.5;
    if(pressure.charge>=pressure.threshold){
      const ranked=candidates.sort((a,b)=>Math.min(16,neglect(work,b-1))-Math.min(16,neglect(work,a-1)));
      const floor=ranked[pressure.waves%ranked.length]!;
      const siege=pressure.waves%3===2;
      const coordinated=siege || (work.days>=60 && pressure.waves%3===1);
      const allies=coordinated ? ranked.find(v=>v!==floor && canSupport(work,v)) : undefined;
      pressure.pending={floor,due:work.days+3,siege,allies};
    }
  }
  const result=dungeonDay(ix,work);
  const day=result.day;
  // A disorganised overflow trickles through the approach. A seal failure or
  // gateway breach still hits at full strength. Do not double-count both waves.
  if(!day.broke&&!day.breached){
    day.strength=Math.min(day.strength,6+Math.floor(Math.min(24,neglect(work,0))/4));
    // Stragglers that dispersed before the gate leave no bodies to salvage.
    day.overflow.count=Math.min(day.overflow.count,day.strength);
  }
  if(power&&m){
    day.strength=Math.max(day.strength,power);
    day.overflow.count+=Math.min(power,8);
    day.overflow.level=Math.max(day.overflow.level,Math.min(3,m.floor));
  }
  return {...result,attack:power?m:undefined};
}
