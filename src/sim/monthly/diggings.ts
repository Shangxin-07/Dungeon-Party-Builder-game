import {growth,newRecovery,recover,validateRecovery,volunteers,type Recovery} from "./recovery";
import {adults,casualty,census,deploy,posts,standDown,validateCommunity,type Community,type Post} from "./community";
import floor from "../../content/floors/diggings";
import {runCombat} from "../combat";
import type {Hero} from "../hero";
import type {Index} from "../library";
import {createRng,hashText} from "../rng";
import type {TownState} from "../town";
import {voice} from "../town/voice";

export const missions={patrol:"Patrol the approaches",supply:"Cut supplies",assault:"Storm the stockade",negotiate:"Negotiate passage"};
export const rewards={patrol:16,supply:20,assault:36,negotiate:30};
export const routes={track:"Cart track",tunnel:"Drain tunnel"};
export type Mission=keyof typeof missions;
export type Route=keyof typeof routes;
export type LegacySettlement={
  leader:string;status:"hostile"|"taken"|"passage";
  // Guards, scouts and raiders are deployments within the floor population.
  // The leader stays with the residents and never doubles as a combatant.
  population:number;guards:number;scouts:number;raiders:number;
  food:number;morale:number;intelligence:number;defences:number;
  blocked:Record<Route,number>;raidIn:number;
};

export type Settlement=LegacySettlement & {community:Community;recovery:Recovery};
export const roadToll=3;

const leaders=["Vek Flinttooth","Nim Sixpence","Grish Blackwick","Kett Nine-Nails","Tib Coppercap","Rusk the Miller"];
const spare=(s:LegacySettlement)=>s.population-1-s.guards-s.scouts-s.raiders;

export function upgradeSettlement(s:LegacySettlement,seed:number):Settlement{
  validateCounts(s,seed);
  return {...s,community:census(s,seed),recovery:newRecovery(s)};
}

export function newSettlement(seed:number):Settlement{
  return upgradeSettlement({
    leader:createRng(seed).pick(leaders),status:"hostile",
    population:floor.startPopulation,guards:4,scouts:2,raiders:2,
    food:4,morale:4,intelligence:0,defences:3,blocked:{track:0,tunnel:0},raidIn:2,
  },seed);
}

export function unavailable(s:Settlement,mission:Mission,route:Route){
  if(s.status!=="hostile")return "The way through the Diggings is already safe.";
  if(mission==="supply"&&s.blocked[route])return "That supply route is already cut.";
  if(mission==="patrol"&&!s.raiders&&!s.scouts)return "No raiders or scouts are out.";
}

// The public road is easier to negotiate at first. Learning the passages
// gives the guild more leverage at the goblins' hidden door.
const terms=(s:Settlement,r:Route)=>(r==="track"?16-2*s.intelligence:18-4*s.intelligence)-(s.morale<=2?2:0);

type Defender={post:Post;id:number;monster:string};

// Use the same deployment for the visible odds and for combat. A scout at
// the gate is still one of the scouts. Never copy them into the guard roster.
function opposition(s:Settlement,mission:Mission,r:Route){
  const post=mission==="assault"?"guards":mission==="patrol"&&s.raiders?"raiders":"scouts";
  const {groups,alert}=s.community,route=s.community.routes[r];
  const foes:Defender[]=[];
  const held=route.holder==="guild";
  // An intact gate keeps its captain. When scouts cannot cover the
  // approach, the guards man the firing slits until food runs short.
  const supplied=s.food>=2&&s.morale>=3;
  const captain=!!s.guards&&(!!alert||s.defences===3||supplied);
  const scouts=held?0:alert?2:route.intel?0:1;
  const bows=s.defences===3&&(!scouts||!s.scouts)&&supplied;
  const add=(role:Post,n:number)=>{
    for(const [i,id] of groups[role].members.slice(0,n).entries()){
      const archer=i===1||role==="scouts"&&post==="guards"||role==="guards"&&bows;
      foes.push({post:role,id,monster:role==="guards"&&!i&&captain?"goblin-boss":archer?"goblin-archer":"goblin"});
    }
  };
  if(post==="guards"){
    add("guards",alert&&!held?4:1+s.defences);
    add("scouts",scouts);
  }else add(post,2);
  const surprise=mission==="patrol"?r==="track":mission==="supply"?r==="tunnel":
    route.intel>=2||r==="tunnel"&&(!s.scouts&&!captain||s.intelligence>=2);
  return {post,foes,surprise,bows};
}

function patrolLimit(turns:number){
  return "Patrolling won’t extend the cut. Control becomes contested "+
    (turns===1?"at the end of this month.":"when the route reopens.");
}

export function forecast(s:Settlement,mission:Mission,route:Route):string{
  const reason=unavailable(s,mission,route);
  if(reason)return reason;
  if(mission==="negotiate")return "No combat. Two months. Best CHA "+terms(s,route)+
    "+ secures permanent passage."+(s.intelligence<3?" A refusal still earns intelligence.":"");
  const {post,foes,surprise,bows}=opposition(s,mission,route);
  const danger=foes.length>=3?"High":foes.length===2||foes.some(f=>f.monster==="goblin-boss")?"Moderate":"Low";
  const enemies=posts.flatMap(role=>{
    const n=foes.filter(f=>f.post===role).length;
    return n?[n+" "+(n===1?role.slice(0,-1):role)]:[];
  }).join(" and ");
  const archers=foes.filter(f=>f.monster==="goblin-archer").length;
  const fight=foes.length?danger+" danger · "+enemies+(archers>1?" including "+archers+" archers":archers?" including an archer":"")+
    (surprise?", you strike first":"")+".":"Unguarded.";
  const command=foes.some(f=>f.monster==="goblin-boss")?" The gate captain is on duty."+
    (bows&&archers>1?" Extra archers stand down below 2 food or 3 morale.":""):"";
  const hint=mission==="assault"&&!surprise&&foes.length?
    route==="tunnel"?" Ambush with 2 intelligence or once both scouts and captain stand down.":" You need 2 intelligence on this track to strike first.":"";
  const reclaim=mission==="patrol"&&s.blocked[route]?" "+patrolLimit(s.blocked[route]):
    route==="track"?" Control the track and lift any toll next month.":" Hold the tunnel against scout reinforcements.";
  const alarm=s.scouts?(volunteers(s)?" Surviving scouts can rally residents at a ruined gate for two months.":
    " Surviving scouts can sound the alarm, but no fresh volunteers are available."):"";
  const scout=mission==="assault"&&!s.community.alert&&foes.some(f=>f.post==="scouts")?" One point of route intelligence lets you bypass the scout.":"";
  const effect=mission==="assault"?"Victory ends raids for good."+
    (s.defences&&foes.length?" Defeat still breaks the stockade.":"")+command+alarm+scout+hint:
    mission==="supply"?"Cut "+(route==="track"?"food deliveries and repairs":"migration and reinforcements")+" for four months. "+
      (route==="track"?"Stored grain keeps archers on an intact wall. ":"Local training can continue. ")+"Raiders still march."+reclaim:
    (post==="raiders"?"Stop this raid. The settlement can send another.":
    s.raidIn<6?"Delay the next raid and learn the routes.":"Clear the scouts and learn the routes.")+reclaim;
  return fight+" Two months. "+effect;
}

function settle(s:Settlement,outcome:"passage"|"taken"){
  s.status=outcome;
  s.raidIn=s.community.alert=0;
  s.recovery.drill=s.recovery.relief=s.recovery.repair=0;
  standDown(s,"raiders");
  s.blocked={track:0,tunnel:0};
  for(const r of Object.values(s.community.routes))r.holder=outcome==="taken"?"guild":"shared";
  if(outcome==="taken"){
    standDown(s,"guards");
    standDown(s,"scouts");
  }
}

type Outcome={events:string[];injured?:string;reward:number};

// Resolve on arrival, in crew order. Even two expeditions on the same turn
// draw their opponents from the survivors of the last encounter.
export function engage(ix:Index,t:TownState,s:Settlement,crew:Hero[],mission:Mission,route:Route):Outcome{
  const reason=unavailable(s,mission,route);
  if(reason)return {events:[reason],reward:0};
  const events:string[]=[];
  const approach=s.community.routes[route];
  const learn=()=>{
    s.intelligence=Math.min(3,s.intelligence+1);
    approach.intel=Math.min(3,approach.intel+1);
  };
  if(mission==="negotiate"){
    const envoy=crew.reduce((a,b)=>a.stats.CHA>=b.stats.CHA?a:b);
    const needed=terms(s,route);
    events.push(envoy.name+" (CHA "+envoy.stats.CHA+", needed "+needed+") to "+s.leader+" · "+voice(envoy,
      "“Let our people pass in peace. Yours can do the same.”",
      "“Your carts get the right of way. Our crews get through unharmed.”",
      "“We can share the bloody road or fight over every inch of it.”"));
    if(envoy.stats.CHA<needed){
      events.push(s.leader+" refused."+(s.intelligence<3?" We learned which passages matter to the goblins.":""));
      learn();
      return {events,reward:0};
    }
    learn();
    settle(s,"passage");
    events.push(s.leader+" shook hands on safe passage and called off the raids.");
    return {events,reward:rewards.negotiate};
  }

  const {post,foes,surprise}=opposition(s,mission,route);
  let injured:string|undefined;
  let won=true;
  if(foes.length){
    // Only the injury crosses the monthly boundary. Never write short-lived
    // combat HP, spent items or a downed condition back to the town roster.
    const fight=runCombat(ix,crew,foes.map(f=>f.monster),{
      seed:hashText([t.seed,t.day,mission,route,...crew.map(h=>h.id)].join("/")),
      noBleeding:true,surprise,expeditionFloor:1,
      rivalNames:foes[0]!.monster==="goblin-boss"?{0:"Goblin gate captain"}:undefined,
    });
    // The engine returns the original fighters in deployment order. Match
    // actual dead fighters, including mixed groups with the same monster type.
    const enemies=fight.fighters.filter(f=>f.side==="monsters");
    const fallen=foes.filter((_,i)=>enemies[i]!.state==="dead");
    for(const f of fallen)casualty(s,f.post,f.id);
    const losses=fallen.length;
    if(!s.scouts)s.community.alert=0;
    injured=fight.party.find(h=>h.condition!=="ok")?.id;
    won=fight.winner==="party";
    events.push(fight.log[0]!.text+" "+fight.rounds+(fight.rounds===1?" round. ":" rounds. ")+
      losses+(losses===1?" goblin fell.":" goblins fell."));
    for(const role of posts){
      const lost=fallen.filter(f=>f.post===role).length;
      if(lost)events.push(s.community.groups[role].name+" lost "+lost+". "+s[role]+" still on duty.");
    }
    const hit=fight.log.find(e=>e.kind==="damage"&&e.actor&&e.amount);
    const attacker=fight.fighters.find(f=>f.uid===hit?.actor);
    if(hit&&attacker)events.push(attacker.name+" landed the first blow. "+hit.text);
  }
  learn();
  if(mission==="assault"){
    s.defences=s.recovery.repair=0;
    if(won){
      settle(s,"taken");
      events.push(s.leader+" surrendered the stockade. The survivors laid down their weapons.");
    }else{
      events.push("The crew withdrew through the ruined stockade. "+s.leader+" still holds the Diggings.");
      if(s.scouts){
        s.raidIn=Math.min(s.raidIn,3);
        // The alarm includes this tick and the next two planning windows.
        // Draw the relief watch from real residents, never from the raiders.
        const relief=Math.min(4-s.guards,volunteers(s));
        deploy(s,"guards",s.guards+relief);
        if(relief)s.food--;
        s.community.alert=3;
        events.push("Surviving scouts warned the guards."+
          (relief?" "+relief+(relief===1?" resident":" residents")+" joined the watch.":"")+
          " For two months the scouts can reinforce any approach we don’t hold.");
      }
    }
  }else if(!won){
    events.push("The crew had to turn back. "+s.leader+" held the route.");
  }else if(mission==="supply"){
    s.blocked[route]=4;
    s.food=Math.max(0,s.food-1);
    events.push(routes[route]+" cut for four months. "+(route==="track"?
      "The carts cannot bring grain or repair timber.":"Reinforcements cannot get through."));
  }else if(post==="raiders"){
    s.raidIn=6;
    events.push("The raiding party never reached the stores. "+s.leader+" must gather another.");
  }else{
    s.raidIn=Math.min(6,s.raidIn+1);
    events.push("The scouts fell. The crew mapped their route.");
  }
  if(won&&mission!=="assault"){
    const lifted=route==="track"&&approach.holder==="goblins";
    approach.holder="guild";
    events.push(mission==="patrol"&&s.blocked[route]?patrolLimit(s.blocked[route]):
      "The guild holds the "+routes[route].toLowerCase()+"."+(lifted?" The road toll ends next month.":""));
  }
  s.morale=Math.max(0,s.morale-(mission==="assault"?2:1));
  return {events,injured,reward:won?rewards[mission]:0};
}

// One tick after all arrivals. A party deploys two ticks before a raid.
// Its survivors rejoin the residents on return, never adding to population.
export function tickSettlement(s:Settlement):{events:string[];raid:boolean}{
  const events:string[]=[];
  if(s.status!=="hostile"){
    // Peace ends all military activity. Households still eat and age.
    recover(s,false,events);
    return {events,raid:false};
  }
  const raid=--s.raidIn===0;
  if(raid){
    // While the raiding company occupies the surface watch, surviving
    // scouts can retake the drain. A cut lasts through this month's raid.
    const tunnel=s.community.routes.tunnel;
    if(s.scouts&&!s.blocked.tunnel&&tunnel.holder!=="goblins"){
      tunnel.holder="goblins";
      events.push(s.community.groups.scouts.name+" took back the drain tunnel while the raiders marched.");
    }
    standDown(s,"raiders");
    s.raidIn=s.food>=4&&s.morale>=4?4:6;
  }
  recover(s,raid,events);
  if(s.raidIn===2&&!s.raiders){
    if(s.food>=2)deploy(s,"raiders",Math.min(2,adults(s)-growth.reserve));
    if(!s.raiders)s.raidIn++;
  }
  if(s.community.alert&&--s.community.alert===0)events.push("The extra watch at the stockade has ended.");
  if(s.raidIn===1)events.push(s.leader+" will raid next month. Send a patrol or guard the stores.");
  for(const route of ["track","tunnel"] as const){
    if(s.blocked[route]&&--s.blocked[route]===0){
      s.community.routes[route].holder="contested";
      events.push(routes[route]+" reopened to the goblins. Both sides can use it.");
    }
  }
  return {events,raid};
}

export function validateSettlement(s:Settlement,seed?:number):void{
  validateCounts(s,seed);
  if(!s.recovery)throw new Error("The Diggings need a recovery record.");
  validateCommunity(s,seed);
  validateRecovery(s);
}

function validateCounts(s:LegacySettlement,seed?:number):void{
  const count=(value:number,max:number)=>Number.isSafeInteger(value)&&value>=0&&value<=max;
  if(!s||!leaders.includes(s.leader)||(seed!==undefined&&s.leader!==createRng(seed).pick(leaders))||
    !["hostile","taken","passage"].includes(s.status)||
    !count(s.population,floor.capacity)||!count(s.guards,4)||!count(s.scouts,2)||!count(s.raiders,2)||spare(s)<0||
    !count(s.food,6)||!count(s.morale,6)||!count(s.intelligence,3)||!count(s.defences,3)||
    !s.blocked||Object.keys(s.blocked).length!==2||!count(s.blocked.track,4)||!count(s.blocked.tunnel,4)||!count(s.raidIn,6)||
    (s.status==="hostile")!==(s.raidIn>0)||(s.raidIn>0&&s.raidIn<=2)!==(s.raiders>0)||
    (s.status!=="hostile"&&(s.blocked.track||s.blocked.tunnel))||
    (s.status==="taken"&&(s.guards||s.scouts||s.defences))){
    throw new Error("The Diggings population, defences or raid warning are inconsistent.");
  }
}
