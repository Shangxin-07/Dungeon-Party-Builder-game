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
export type Settlement={
  leader:string;status:"hostile"|"taken"|"passage";
  // Guards, scouts and raiders are deployments within the floor population.
  // The leader stays with the residents and never doubles as a combatant.
  population:number;guards:number;scouts:number;raiders:number;
  food:number;morale:number;intelligence:number;defences:number;
  blocked:Record<Route,number>;raidIn:number;
};

const leaders=["Vek Flinttooth","Nim Sixpence","Grish Blackwick","Kett Nine-Nails","Tib Coppercap","Rusk the Miller"];
const spare=(s:Settlement)=>s.population-1-s.guards-s.scouts-s.raiders;

export function newSettlement(seed:number):Settlement{
  return {
    leader:createRng(seed).pick(leaders),status:"hostile",
    population:floor.startPopulation,guards:4,scouts:2,raiders:2,
    food:4,morale:4,intelligence:0,defences:3,blocked:{track:0,tunnel:0},raidIn:2,
  };
}

export function unavailable(s:Settlement,mission:Mission,route:Route){
  if(s.status!=="hostile")return "The way through the Diggings is already safe.";
  if(mission==="supply"&&s.blocked[route])return "That supply route is already cut.";
  if(mission==="patrol"&&!s.raiders&&!s.scouts)return "No raiders or scouts are out.";
}

// The public road is easier to negotiate at first. Learning the passages
// gives the guild more leverage at the goblins' hidden door.
const terms=(s:Settlement,r:Route)=>(r==="track"?16-2*s.intelligence:18-4*s.intelligence)-(s.morale<=2?2:0);

function opposition(s:Settlement,mission:Mission,r:Route){
  const post:"guards"|"raiders"|"scouts"=mission==="assault"?"guards":mission==="patrol"&&s.raiders?"raiders":"scouts";
  const foes:string[]=[];
  if(post==="guards"){
    const count=Math.min(s.guards,1+s.defences);
    if(count)foes.push(s.morale>=4?"goblin-boss":"goblin");
    if(count>=2)foes.push("goblin-archer");
    while(foes.length<count)foes.push("goblin");
  }else{
    if(s[post])foes.push("goblin");
    if(s[post]===2)foes.push("goblin-archer");
  }
  const surprise=mission==="patrol"?r==="track":r==="tunnel"&&
    (mission==="supply"||!s.scouts||s.intelligence>=2);
  return {post,foes,surprise};
}

export function forecast(s:Settlement,mission:Mission,route:Route):string{
  const reason=unavailable(s,mission,route);
  if(reason)return reason;
  if(mission==="negotiate")return "No combat. Two months. Best CHA "+terms(s,route)+
    "+ secures permanent passage."+(s.intelligence<3?" A refusal still earns intelligence.":"");
  const {post,foes,surprise}=opposition(s,mission,route);
  const danger=foes.length>=3?"High":foes.length===2||foes.includes("goblin-boss")?"Moderate":"Low";
  const enemies=foes.length===1?"1 "+post.slice(0,-1):foes.length+" "+post;
  const fight=foes.length?danger+" danger · "+enemies+(foes.includes("goblin-archer")?" including an archer":"")+
    (surprise?", you strike first":"")+".":"Unguarded.";
  const hint=mission==="assault"&&route==="tunnel"&&!surprise&&foes.length?
    " Ambush with 2 intelligence or no enemy scouts.":"";
  const effect=mission==="assault"?"Victory ends raids for good."+
    (s.defences&&foes.length?" Defeat still breaks the stockade.":"")+hint:
    mission==="supply"?"Cut "+(route==="track"?"food and repairs":"reinforcements")+" for four months. Raiders still march.":
    post==="raiders"?"Stop this raid. The settlement can send another.":
    s.raidIn<6?"Delay the next raid and learn the routes.":"Clear the scouts and learn the routes.";
  return fight+" Two months. "+effect;
}

function settle(s:Settlement,outcome:"passage"|"taken"){
  s.status=outcome;
  s.raiders=s.raidIn=0;
  s.blocked={track:0,tunnel:0};
  if(outcome==="taken")s.guards=s.scouts=0;
}

type Outcome={events:string[];injured?:string;reward:number};

// Resolve on arrival, in crew order. Even two expeditions on the same turn
// draw their opponents from the survivors of the last encounter.
export function engage(ix:Index,t:TownState,s:Settlement,crew:Hero[],mission:Mission,route:Route):Outcome{
  const reason=unavailable(s,mission,route);
  if(reason)return {events:[reason],reward:0};
  const events:string[]=[];
  const learn=()=>{s.intelligence=Math.min(3,s.intelligence+1);};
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
    const fight=runCombat(ix,crew,foes,{
      seed:hashText([t.seed,t.day,mission,route,...crew.map(h=>h.id)].join("/")),
      noBleeding:true,surprise,expeditionFloor:1,
      rivalNames:foes[0]==="goblin-boss"?{0:"Goblin gate captain"}:undefined,
    });
    const losses=fight.kills.length;
    s.population-=losses;
    s[post]-=losses;
    injured=fight.party.find(h=>h.condition!=="ok")?.id;
    won=fight.winner==="party";
    events.push(fight.log[0]!.text+" "+fight.rounds+(fight.rounds===1?" round. ":" rounds. ")+
      losses+(losses===1?" goblin fell.":" goblins fell."));
    const hit=fight.log.find(e=>e.kind==="damage"&&e.actor&&e.amount);
    const attacker=fight.fighters.find(f=>f.uid===hit?.actor);
    if(hit&&attacker)events.push(attacker.name+" landed the first blow. "+hit.text);
  }
  learn();
  if(mission==="assault"){
    s.defences=0;
    if(won){
      settle(s,"taken");
      events.push(s.leader+" surrendered the stockade. The survivors laid down their weapons.");
    }else{
      events.push("The crew withdrew through the ruined stockade. "+s.leader+" still holds the Diggings.");
      if(s.scouts){
        s.raidIn=Math.min(s.raidIn,3);
        events.push("Surviving scouts warned the guards and called for raiders.");
      }
    }
  }else if(!won){
    events.push("The crew had to turn back. "+s.leader+" held the route.");
  }else if(mission==="supply"){
    s.blocked[route]=4;
    s.food=Math.max(0,s.food-(route==="track"?3:1));
    events.push(routes[route]+" cut for four months. "+(route==="track"?
      "The carts cannot bring grain or repair timber.":"Reinforcements cannot get through."));
  }else if(post==="raiders"){
    s.raidIn=6;
    events.push("The raiding party never reached the stores. "+s.leader+" must gather another.");
  }else{
    s.raidIn=Math.min(6,s.raidIn+1);
    events.push("The scouts fell. The crew mapped their route.");
  }
  s.morale=Math.max(0,s.morale-(mission==="assault"?2:1));
  return {events,injured,reward:won?rewards[mission]:0};
}

// One tick after all arrivals. A party deploys two ticks before a raid.
// Its survivors rejoin the residents on return, never adding to population.
export function tickSettlement(s:Settlement):{events:string[];raid:boolean}{
  const events:string[]=[];
  if(s.status!=="hostile")return {events,raid:false};
  const raid=--s.raidIn===0;
  if(raid){
    s.raiders=0;
    s.raidIn=s.food>=4&&s.morale>=4?4:6;
    s.food=Math.max(0,s.food-1);
  }
  s.food=Math.min(6,Math.max(0,s.food+(s.blocked.track?-1:1)));
  if(s.food>=4)s.morale=Math.min(6,s.morale+1);
  if(s.food<=1)s.morale=Math.max(0,s.morale-1);
  if(s.food>=4&&s.morale>=4){
    if(!s.blocked.tunnel)s.population=Math.min(floor.capacity,s.population+1);
    if(!s.blocked.track)s.defences=Math.min(3,s.defences+1);
    if(s.guards<4&&spare(s)>0)s.guards++;
    if(s.scouts<2&&spare(s)>0)s.scouts++;
  }
  if(s.raidIn===2&&!s.raiders){
    s.raiders=Math.min(2,spare(s));
    if(!s.raiders)s.raidIn++;
  }
  if(s.raidIn===1)events.push(s.leader+" will raid next month. Send a patrol or guard the stores.");
  for(const route of ["track","tunnel"] as const){
    if(s.blocked[route]&&--s.blocked[route]===0)events.push(routes[route]+" reopened to the goblins.");
  }
  return {events,raid};
}

export function validateSettlement(s:Settlement,seed?:number):void{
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
