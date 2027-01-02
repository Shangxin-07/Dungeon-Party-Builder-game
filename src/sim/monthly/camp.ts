import {note} from "../chronicle";
import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {book} from "../town/internal";
import {monthClock,shiftMonth} from "../town/monthClock";
import {payShares} from "../town/pay";
import {voice} from "../town/voice";
import {dateLabel} from "../town/year";
import {engage,missions,newSettlement,rewards,routes,tickSettlement,unavailable,validateSettlement,
  type Mission,type Route,type Settlement} from "./diggings";
import {familyFollowup,makeCamp,newFamily,openHall,validateFamily,type Family} from "./miners";
import type {Bill,Duty,MonthlyGame,Orders} from "./turn";

export const teams=["first","second"] as const;
export type Team=typeof teams[number];
type Plan={mission:Mission;route:Route};
type Trip=Plan & {job:Team;crew:string[];left:number;back:number;reward:number;injured?:string};
export type Mine={
  progress:number;family:Family;accepted?:boolean;followed?:number;
  settlement?:Settlement;plans:Record<Team,Plan>;trips:Trip[];launched:number;
};
export const sites={
  palisade:{name:"Palisade",gold:80,timber:4},
  "guild-hall":{name:"Guild Hall",gold:0,timber:6},
};
export type Site=keyof typeof sites;
export type Build={site:Site;progress:number;gold:number;timber:number;workers:number};
export const isTeam=(job:Duty):job is Team=>job==="first"||job==="second";
export const project=(g:MonthlyGame):Site=>g.town.buildings.palisade?"guild-hall":"palisade";

export function newMining(ix:Index,seed:number):MonthlyGame{
  const town=makeCamp(ix,seed);
  town.party=[];
  town.materials.timber=4;
  town.folk.food=12;
  const orders:Orders={};
  for(const h of town.roster)orders[h.id]="timber";
  const mine:Mine={progress:0,family:newFamily(town),trips:[],launched:0,plans:{
    first:{mission:"patrol",route:"track"},second:{mission:"supply",route:"tunnel"},
  }};
  return {town,mine,orders,reports:[],showReport:false};
}

export function staffSite(g:MonthlyGame):MonthlyGame{
  if(!g.mine||!g.town.camp||g.pending||g.showReport)throw new Error("No camp project to staff.");
  const orders={...g.orders};
  for(const h of g.town.roster){
    if(Object.values(orders).filter(job=>job==="build").length>=2)break;
    orders[h.id]="build";
  }
  return {...g,orders};
}

export function setPlan(g:MonthlyGame,team:Team,change:Partial<Plan>):MonthlyGame{
  const m=g.mine;
  if(!m||g.showReport||g.pending||m.settlement?.status!=="hostile"||!teams.includes(team)||
    team==="second"&&!m.launched||m.trips.some(trip=>trip.job===team))throw new Error("This crew cannot change its plan.");
  const plan={...m.plans[team],...change};
  if(!Object.hasOwn(missions,plan.mission)||!Object.hasOwn(routes,plan.route))throw new Error("Unknown route or order.");
  return {...g,mine:{...m,plans:{...m.plans,[team]:plan}}};
}

export function building(site:Site,progress:number,orders:Orders):Build{
  const workers=Object.values(orders).filter(d=>d==="build").length;
  const start=progress===0&&workers>0;
  return {site,progress,workers,gold:start?sites[site].gold:0,timber:start?sites[site].timber:0};
}

export function miningQuote(g:MonthlyGame):{build?:Build;sent?:Team;issue?:string}{
  const m=g.mine!;
  if(g.town.camp){
    const build=building(project(g),m.progress,g.orders);
    const issue=build.workers>2?"Only two miners can work on the site at once.":
      build.timber>(g.town.materials.timber??0)?"Cut timber before starting the "+sites[build.site].name+".":undefined;
    return {build,issue};
  }
  const jobs=Object.values(g.orders);
  if(jobs.filter(j=>isTeam(j)||j==="escort").length>4)return {issue:"Keep at least two people at the Hall."};
  let sent:Team|undefined;
  for(const team of teams){
    const count=jobs.filter(j=>j===team).length;
    if(!count||m.trips.some(trip=>trip.job===team))continue;
    if(count!==2)return {issue:"Assign exactly two heroes to the "+team+" crew."};
    if(sent)return {issue:"Only one new descent can use the winch each month."};
    const s=m.settlement!;
    if(s.status!=="hostile")return {issue:"The settlement is at peace."};
    const plan=m.plans[team];
    const issue=unavailable(s,plan.mission,plan.route);
    if(issue)return {issue};
    sent=team;
  }
  return sent?{sent}:{};
}

// Departures are already provisioned. Resolve field action before the raid,
// even when a returning party is due on the same date. Keep its share unpaid.
export function beginMining(ix:Index,g:MonthlyGame,bill:Bill){
  const m=g.mine!,t=g.town,clock=monthClock(bill.from);
  const add=(day:number,text:string)=>bill.events.push({day,text});
  if(bill.build){
    const b=bill.build;
    book(t,"built",-b.gold);
    t.materials.timber=(t.materials.timber??0)-b.timber;
    return false;
  }
  const s=m.settlement!;
  if(bill.sent){
    const job=bill.sent,plan=m.plans[job];
    const crew=t.roster.filter(h=>g.orders[h.id]===job);
    const back=shiftMonth(clock).through;
    add(t.day,crew.map(h=>h.name).join(" and ")+" · "+missions[plan.mission]+" via "+routes[plan.route]+". Due "+dateLabel(back)+".");
    const result=engage(ix,t,s,crew,plan.mission,plan.route);
    for(const line of result.events)add(clock.from+6,line);
    // The first descent teaches recovery even if the party won without a wound.
    const injured=result.injured??(m.launched===0?crew[0]!.id:undefined);
    m.trips.push({job,...plan,crew:crew.map(h=>h.id),left:bill.from,back,reward:result.reward,injured});
    m.launched++;
  }
  // A cut protects the track through its fourth raid window, even when
  // the month-end update reopens it before the player answers.
  const exposed=!s.blocked.track&&s.community.routes.track.holder!=="goblins";
  const turn=tickSettlement(s);
  if(turn.raid&&exposed&&!Object.values(g.orders).includes("guard"))bill.breachRisk=true;
  for(const line of turn.events)add(clock.through,line);
  t.dungeon.floors[0]!.population=s.population;
  return turn.raid;
}

export function finishMining(ix:Index,g:MonthlyGame,bill:Bill){
  const m=g.mine!,t=g.town;
  const add=(text:string)=>bill.events.push({day:t.day,text});
  if(bill.build){
    const b=bill.build,site=sites[b.site];
    m.progress+=b.workers;
    if(m.progress<4){
      add(site.name+" · "+m.progress+"/4 shifts complete."+(b.workers?"":" Work paused."));
    }else{
      m.progress=0;
      for(const h of t.roster)if(g.orders[h.id]==="build")g.orders[h.id]="work";
      if(b.site==="palisade"){
        t.buildings.palisade=1;
        add("The Palisade stands. The miners can raise the Guild Hall now.");
      }else{
        const trained=openHall(ix,t);
        g.town=trained;
        for(const h of trained.roster)g.orders[h.id]="work";
        m.settlement=newSettlement(t.regionSeed);
        trained.dungeon.floors[0]!.population=m.settlement.population;
        add("The Guild Hall opens. Four miners finish training. "+trained.roster.slice(4).map(h=>h.name).join(" and ")+" join the guild. Wages start next month.");
        add(m.settlement.leader+" has sent scouts up from the Diggings. A raid is two months away.");
      }
    }
    return {fee:0,shares:0};
  }
  for(const h of t.roster){
    if(h.injuries.length){
      h.injuries=[];
      add(h.name+" has recovered and can join a crew again.");
    }
  }
  const relative=t.roster.find(h=>h.id===m.family.who)!;
  const job=g.orders[relative.id]!;
  if(m.accepted!==undefined&&!m.followed&&monthClock(t.day).monthIndex>=4&&job!=="escort"&&!isTeam(job)){
    const letter=familyFollowup(t,m.family,m.accepted);
    m.followed=t.day;
    note(t,relative.id,letter);
    nudgeMorale(ix,relative,m.accepted?2:-1,"Word from "+m.family.name,t.day);
    add(relative.name+" · "+letter);
  }
  const home=m.trips.find(trip=>trip.back===t.day);
  if(!home)return {fee:0,shares:0};
  m.trips=m.trips.filter(trip=>trip!==home);
  const crew=t.roster.filter(h=>home.crew.includes(h.id));
  book(t,"haul",home.reward);
  const shares=Object.values(payShares(ix,t,crew,home.reward)).reduce((total,n)=>total+n,0);
  add(crew.map(h=>h.name).join(" and ")+" returned from the Diggings with "+home.reward+" gold. Crew shares came to "+shares+".");
  for(const h of crew){
    g.orders[h.id]="work";
    if(h.id===home.injured){
      h.injuries.push({id:"twisted-ankle",days:shiftMonth(monthClock(t.day)).length});
      const words=voice(h,"I slipped on the last step. At least I kept the lamp upright.",
        "I turned my ankle on the climb. I can still keep the books.",
        "Two months down there and a bloody stair gets me on the way out.");
      note(t,h.id,words);
      add(h.name+" · Ankle injury. One month on light duties. "+words);
    }
  }
  return {fee:home.reward,shares};
}

export function validateMine(g:MonthlyGame){
  const m=g.mine!,t=g.town,clock=monthClock(t.day);
  function check(valid:unknown){
    if(!valid)throw new Error("The mining camp or its crew records are inconsistent.");
  }
  check(m&&Number.isInteger(m.progress)&&m.progress>=0&&m.progress<4&&
    Number.isSafeInteger(m.launched)&&m.launched>=0&&Array.isArray(m.trips));
  validateFamily(t,m.family);
  const answer=g.pending?.incident.kind==="family"?g.pending.answer:undefined;
  check(clock.monthIndex<1?m.accepted===undefined:clock.monthIndex===1?
    m.accepted===answer?.accepted:typeof m.accepted==="boolean");
  const letter=familyFollowup(t,m.family,!!m.accepted);
  const reply=t.records[m.family.who]!.diary?.find(e=>e.words===letter);
  check(reply?.day===m.followed&&(!reply||!!t.guildOpened&&reply.day>t.guildOpened&&reply.day<t.day));
  for(const team of teams){
    const plan=m.plans[team];
    check(typeof plan.mission==="string"&&Object.hasOwn(missions,plan.mission)&&
      typeof plan.route==="string"&&Object.hasOwn(routes,plan.route));
  }
  if(t.camp){
    const previous=g.reports[0]?.build;
    const shifts=previous?previous.progress+previous.workers:0;
    check(t.buildings.palisade===0||t.buildings.palisade===1);
    check(m.progress===(shifts>=4?0:shifts)&&
      project(g)===(previous?.site==="guild-hall"||shifts>=4?"guild-hall":"palisade"));
    check(!m.settlement&&!m.trips.length&&!m.launched&&t.roster.length===4&&!t.buildings["guild-hall"]);
    check(Object.values(g.orders).every(d=>["work","build","forage","timber"].includes(d)));
    return;
  }
  check(t.roster.length===6&&t.buildings.palisade===1&&t.buildings["guild-hall"]===1&&
    Number.isSafeInteger(t.guildOpened)&&t.guildOpened!<clock.firstDay&&!m.progress&&!!m.settlement);
  check(monthClock(t.guildOpened!).through===t.guildOpened);
  const s=m.settlement!;
  validateSettlement(s,t.regionSeed);
  // Old censuses start when imported. No census can have run for longer
  // than this Hall, including the tick before a pending decision.
  check(s.recovery.month<=clock.monthIndex-monthClock(t.guildOpened!).monthIndex-1+Number(!!g.pending));
  check(t.dungeon.floors[0]!.population===s.population&&m.trips.length<=Number(!!g.pending)+1&&m.launched>=m.trips.length);
  const last=g.reports[0];
  for(const team of teams){
    const trips=m.trips.filter(trip=>trip.job===team);
    const active=last?.sent===team||g.pending?.sent===team;
    check(trips.length===Number(active));
    const trip=trips[0];
    const crew=t.roster.filter(h=>g.orders[h.id]===team);
    if(!trip){
      check(!crew.length||s.status==="hostile"&&!g.pending&&(team!=="second"||m.launched>0));
      continue;
    }
    check(trip.left===(g.pending?.sent===team?clock.firstDay:last?.from)&&
      trip.back===shiftMonth(monthClock(trip.left)).through&&
      trip.mission===m.plans[team].mission&&trip.route===m.plans[team].route&&
      (trip.reward===0||trip.reward===rewards[trip.mission]));
    check(crew.length===2&&Array.isArray(trip.crew)&&trip.crew.length===2&&crew.every((h,i)=>h.id===trip.crew[i]&&
      (trip.left===clock.firstDay||last?.orders[h.id]===team))&&(!trip.injured||trip.crew.includes(trip.injured)));
  }
  check(m.trips.every(trip=>teams.includes(trip.job)));
  for(const h of t.roster){
    check(Array.isArray(h.injuries)&&h.injuries.length<=1&&g.orders[h.id]!=="build");
    if(h.injuries.length)check(h.injuries[0]!.id==="twisted-ankle"&&h.injuries[0]!.days===clock.length&&g.orders[h.id]==="work");
  }
}
