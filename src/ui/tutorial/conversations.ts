import {planTitle} from "../../sim/town/lifePlans";
import {levelSteps} from "../levelSteps";
import { shardSummary } from "../../sim/town/shards";
import { eveningDue, pauseReason } from "../../sim/town/evenings";
import { sealCelebration } from "../../sim/town/stones";
import { huntHint } from "../../sim/town/shards";
import { gatewaysNow } from "../../sim/town/gateways";
import { storyStep } from "../../sim/town/progression";

import {postWorkers,forecastWords,recentBreaches} from "../../sim/town/read";
import { breach } from "../../sim/raid";
import { repairPlan } from "../../sim/town/forge";
import {openTrails,available,canDiscuss,investigationDates,clues,needsHeir,type Investigation} from "../../sim/town/investigations";
import {preoccupied} from "../../sim/town/mood";
import {pendingLeave,letterWords,needWords as leaveWords,type Need} from "../../sim/town/leave";
import type {ExitCard} from "../../sim/town/loyalty";
import { voice as returnVoice } from "../../sim/town/voice";
import { casualties } from "../town/casualties";
import {objection} from "../../sim/town/leadership";
import type {Tribute} from "../../sim/town/legacy";
import {chosen} from "../../sim/town/routes";
import {canReflect,threshold} from "../../sim/town/convictions";
import {chapterText,type Thread} from "../../sim/town/stories";
import {words,tales,needWords} from "../../sim/town/stories";
import {voice} from "../../sim/town/voice";
import { deadlineText, pending, waitingFor, type Request } from "../../sim/town/companions";
import { companionWords } from "./voices";
import { partyAlignment } from "../../sim/alignment";
import type { Hero } from "../../sim/hero";
import type { Index } from "../../sim/library";
import { isLow } from "../../sim/morale";
import { gearCheck } from "../../sim/report";
import { cantLaunch, awaySet, defence, forecast, hirePrice, outingStatus, owedTotal, retainerBill, rosterSize,
  shardProgress, standing, underConstruction, type TownState } from "../../sim/town";
import { pushDeeper, recovery } from "../town/advice";
import { restDays, trained, coverage, roleOptions, rotationFit } from "../town/rotation";
import { campHint } from "./guide";

export type Ledger = NonNullable<TownState["advisor"]>;
export type Line = Ledger["journal"][number];
export type Speech = {
  tribute?:Tribute; thread?:Thread; payroll?:boolean; reflection?:boolean;
  trailId?:string; investigation?:Investigation; leave?:Need; letter?:ExitCard; major?:boolean;
  id: string; title: string; text: string; hero?: Hero;
  request?: Request;
  evening?:boolean; due?:number;
  priority: "urgent" | "story" | "guide" | "request" | "chatter";
  action?: { label: string; fold: string; target: string };
};
export { clerkName, clerkNames } from "../../sim/town/clerk";
export const ledgerFor = (t: TownState): Ledger => t.advisor ??
  { seed: t.seed, dismissed: {}, journal: [] };

// Group routine notices independently of the advisor's generated name.
export function noticeGroup(line:Pick<Line,"id">){
  if(/^(deeper-|gateway-|gear-|smith-maintenance|rescue-)/.test(line.id))return "Operations";
  if(/^leave-.*-last$/.test(line.id))return "Deadlines";
  return /^(perks|offers)-/.test(line.id)?
    (line.id.startsWith("perks-")?"Training":"Offers"):undefined;
}

export function note(book: Ledger, line: Line, dismiss = false): Ledger {
  // Keep the latest administrative list for the day. Never replace a recorded reply.
  const perks=line.id.startsWith("perks-");
  const group=noticeGroup(line);
  const journal=group==="Operations"||group==="Deadlines"?book.journal.filter(l=>l.reply||(
    group==="Deadlines"?!l.id.startsWith(line.id.split("-").slice(0,2).join("-")+"-")||noticeGroup(l)!=="Deadlines":
    l.id!==line.id)):group?book.journal.filter(l=>l.reply||l.day!==line.day||noticeGroup(l)!==group||
    l.id.startsWith("offers-soon-")!==line.id.startsWith("offers-soon-")):book.journal;
  const previous = journal.at(-1);
  const once=/^(crew|bond|tribute|letter|tale|reflect)-/.test(line.id);
  const same=journal.some(l=>l.id===line.id && l.text===line.text &&
    (once || l.day===line.day || (!perks && l===previous && l.title===line.title)));
  // Leave room for stories even when the guild trains someone every morning.
  const entries=same?journal:[...journal,line];
  const excess=group?entries.filter(l=>!l.reply&&noticeGroup(l)===group).slice(0,-6):[];
  return { ...book,
    journal: entries.filter(l=>!excess.includes(l)).slice(-80),
    dismissed: dismiss ? {...book.dismissed, [line.id]: line.day} : book.dismissed };
}

const jump = (label: string, fold: string, target = fold + "-heading") => ({label, fold, target});
const rank = { urgent: 0, story: 1, guide: 2, request: 3, chatter: 4 };

/** Only public knowledge. Future chapters can add their own lines here without
 * owning a popup, manipulating time, or touching the expedition RNG. */
function payWords(h:Hero,t:TownState){
  const ask=h.raiseAsk!;
  const amount=ask.kind==="share"?(ask.amount===.5?"half a share":ask.amount+" shares")+" more per haul":ask.amount+" more gold per day";
  const lines=h.alignment==="evil"
    ?["I’m worth ","I want ","You can bloody well afford ","My price is ","I’m done working cheap. Make it ","The pit can keep its bloody praise. I’ll take ","I’ve done my bloody share. Add ","I know what the others earn. I want ","Save the speech and give me "]
    :h.alignment==="good"?["Could we manage ","I’ve taken on more work. Could I ask for ","Could I have ","Can we find room in the books for ","When you settle the next accounts, could you allow me ","Could we put my training to work for ","I’m saving for home. Could I earn ","Would my extra shifts cover ","Could we stretch to "]
    :["I’ve checked the going rate. How about ","Can we agree on ","Could we settle on ","Could you spare ","I’d like to revise my terms. How about ","I’ve done the figures. Can you manage ","With my experience, would you consider ","For the next contract, how about ","Shall we raise my rate by "];
  lines.push(...(h.alignment==="evil"
    ?["My bloody neck’s worth ","Keep your medal. Pay me ","I’m taking the risks. Make it ","You can find room in that purse for ","If you want me back down there, I want ","Save us both the haggling. Add "]
    :h.alignment==="good"
    ?["Would it leave enough for everyone if I took ","Could you put me down for ","Is there room after the others are paid for ","Could you see your way to ","I’d like to put a little aside. Could we agree on ","When the crew’s paid, could I ask for "]
    :["Could you amend my contract to give me ","What would you say to ","My reckoning comes to ","Can we pencil in ","I’d like the books to show ","At the next reckoning, could you add "]));
  return lines[(t.records[h.id]?.payLine??ask.day)%lines.length]+amount+(h.alignment==="evil"?".":"?");
}

/** A reminder may change wording or urgency without becoming a second decision. */
export function decisionKey(m:Speech) {
  if(m.request) return "companion:"+m.request.id;
  if(m.investigation) return "investigation:"+m.investigation.floor;
  if(m.leave) return "leave:"+m.leave.id;
  if(m.evening) return "evening";
  return m.id;
}

export function decisions(ix:Index,t:TownState,queue:Speech[]){
  const rows=queue.flatMap(m=>{
    const raise=m.id.startsWith("morale-") && m.hero?.raiseAsk;
    const event=m.evening && t.evenings?.pending;
    const paused=event ? pauseReason(t,event) :
      m.reflection && m.hero && !canReflect(t,m.hero) ? "Decide when "+m.hero.name+" is fit and home." :
      m.leave && m.hero && (m.hero.injuries.length || m.hero.condition!=="ok") ? m.hero.name+" needs to recover." : undefined;
    const due=paused?undefined:m.due??m.leave?.due??m.request?.deadline??(event?eveningDue(event):
      raise?t.day+ix.lib.town.raises.patienceDays-(raise.waited??0)-1:undefined);
    if(!(due!==undefined||(m.priority==="urgent"&&m.action)||m.id.startsWith("tale-")||m.request||m.leave||m.evening||m.investigation||m.trailId||m.tribute||m.letter||raise||m.id.startsWith("perks-")||m.id.startsWith("reflect-")))return [];
    return [{key:decisionKey(m),m,due,paused,rank:due??(m.priority==="urgent"?t.day:Infinity)}];
  }).sort((a,b)=>a.rank-b.rank||Number(b.m.leave?.kind==="family")-Number(a.m.leave?.kind==="family")||Number(!!b.m.leave)-Number(!!a.m.leave)||Number(b.m.priority==="urgent")-Number(a.m.priority==="urgent"));
  const seen=new Set<string>();
  return rows.filter(row=>!seen.has(row.key)&&seen.add(row.key));
}

export type Decision=ReturnType<typeof decisions>[number];

export function deadline(day:number,{due,paused,m}:Decision) {
  if(paused) return "Paused · "+paused;
  if(due===undefined) return m.priority==="urgent"?"Urgent":"No deadline";
  if(due<=day) return "Due today";
  return (due===day+1?"Tomorrow · day ":"By day ")+due;
}

// Both the briefing and advisor read the same immutable UI snapshot. Simulation
// callers that mutate test towns use conversations directly.
const speechCache=new WeakMap<TownState,{ix:Index; messages:Speech[]}>();
export function morningMessages(ix:Index,t:TownState){
  const saved=speechCache.get(t);
  if(saved?.ix===ix)return saved.messages;
  const messages=conversations(ix,t);
  const kit=messages.filter(m=>m.id.startsWith("gear-"));
  if(kit.length>1){
    const first=messages.indexOf(kit[0]!);
    for(const m of kit)messages.splice(messages.indexOf(m),1);
    messages.splice(first,0,{
      id:"kit-review-"+t.orders.targetFloor+"-"+kit.map(m=>m.hero!.id).join("-"),
      priority:"request",title:"Crew equipment · "+kit.length+" heroes · floor "+t.orders.targetFloor,
      text:kit.map(m=>m.hero!.name+" · "+m.title.split(" · ").slice(1).join(" · ")).join(" / ")+
        ". "+kit[0]!.hero!.name+" · “"+kit[0]!.text+"”",
      action:jump("Compare crew equipment","party","party-kit")
    });
  }
  speechCache.set(t,{ix,messages});
  return messages;
}

export function conversations(ix: Index, t: TownState, chatter = true): Speech[] {
  const book = ledgerFor(t);
  const messages: Speech[] = [];
  function add(s: Speech) {
    const day = book.dismissed[s.id];
    if (!s.letter && !s.leave && !s.investigation && !s.thread && !s.reflection && !s.payroll && !s.tribute && !s.trailId && day !== undefined && (s.priority === "story" || t.day - day <
      (s.priority === "urgent" ? 1 : s.investigation || s.priority === "guide" ? 3 : 7))) return;
    // Retire read, informational memories on the next morning. Decisions stay live.
    if((s.id.startsWith("bond-")||s.id.startsWith("memory-")||s.id.startsWith("raised-"))&&s.priority==="story"&&
      book.journal.some(l=>l.id===s.id&&l.text===s.text&&l.day<t.day))return;
    if(s.hero&&preoccupied(t,s.hero)&&(s.priority==="chatter"||s.evening||s.id.startsWith("thanks-")||s.id.startsWith("bond-")))return;
    if (!chatter && s.priority === "chatter") return;
    if(messages.some(x=>x.id===s.id))return;
    if(s.priority==="chatter"&&book.journal.some(l=>l.id===s.id&&l.text===s.text&&l.day<t.day&&t.day-l.day<5))return;
    messages.push(s);
  }
  const order=(m:Speech)=>m.id.startsWith("casualties-")?-13:
    m.evening&&t.evenings?.pending&&pauseReason(t,t.evenings.pending)?12:
    m.leave?.kind==="family"?-12.8:
    m.evening&&t.evenings?.pending&&eveningDue(t.evenings.pending)<=t.day?-10.5:
    m.major&&m.priority==="urgent"?-12.5:
    m.id.startsWith("rescue-")||m.id.startsWith("raid-")?-12:m.id.startsWith("raised-") && m.priority==="urgent"?-11:m.id.startsWith("offers-soon-")?-8.1:m.id.startsWith("offers-")?-9.5:m.priority==="urgent"?-10:m.id.startsWith("crew-exit-")?-9:
    m.id.startsWith("perks-")?-7:m.investigation?-7.5:m.id==="smith-maintenance"?-6.5:
    m.id.startsWith("tribute-")?-7:
    m.id.startsWith("tale-")&&m.id.endsWith("found")?-6:m.evening?-5:
    m.id.startsWith("letter-")?-4:m.id.startsWith("bond-")?1.5:rank[m.priority];
  const weight=(s:Speech)=>order(s)+(s.priority==="story"&&!s.evening&&!s.request&&
    book.journal.some(x=>x.id===s.id&&x.text===s.text&&x.day<t.day)?12:0);
  const list=()=>messages.sort((a,b)=>weight(a)-weight(b));
  const away = awaySet(t);
  const home = t.roster.filter(h=>!away.has(h.id) && !h.porter);
  const ready = trained(ix,t);
  const workers = ready.filter(h=>!away.has(h.id));
  const crew = workers.filter(h=>t.party.includes(h.id));
  const party = jump("Review party","party");
  const files = jump("Organise parties","parties-on-file");
  const danger = forecast(ix,t)[0];
  const walls = defence(ix,t,away);
  const late = t.outings.find(o=>outingStatus(ix,t,o)!=="out");
  const perks=home.filter(h=>h.levelUps.length);
  if(perks.length&&!t.camp)add({id:"perks-"+perks.map(h=>h.id+"-"+h.level).join("-"),priority:"guide",
    title:"Choose level upgrades",text:perks.map(h=>{
      const up=h.levelUps[0]!;
      return h.name+" · Level "+up.level+" · "+levelSteps(up).pending;
    }).join(". ")+".",
    action:jump("Choose upgrades","roster","review-upgrades")});
  const losses = t.trips.filter(trip => trip.back === t.day && casualties(trip));
  if (losses.length&&!t.lossReports?.some(r=>r.day===t.day)) add({ id:"casualties-"+t.day, priority:"urgent", title:"Losses below",
    text:losses.map(trip => (trip.name ?? "Party")+" · "+casualties(trip)).join(". ") +
      (t.bodies.length ? ". Open Fallen to raise or bury the dead." : ". Check the Pit for survivors and remains."),
    action:jump("Read debrief","back","debrief-heading") });
  for (const h of home) {
    const r = h.revival;
    if (!r || t.day - r.day > 2) continue;
    const today = t.day === r.day;
    const again = r.count > 1;
    const text = !again ? returnVoice(h,
      "Who carried me up? I want to thank them before we go down again.",
      "The last thing I remember is the floor. How much time did I lose?",
      "Somebody rifled through my pockets. I want my things back.")
      : r.rushed ? "I asked for one night. You put me straight back down the pit. I’ll remember that."
      : !today ? "I slept with the lamp on. Thanks for letting me choose when to face the stairs again."
      : returnVoice(h,
        "I heard the others calling me again. Please give me one night here with them.",
        "Twice was enough to learn the sound of that bell. I’m staying up here tonight.",
        "Next time you can die in my place. Keep my name off tonight’s list.") +
        " Sending me today costs at least 5 trust.";
    add({id:"raised-"+h.id+"-"+r.count+(r.rushed?"-rushed":!again || today?"":"-rest"),
      priority:again && today ? "urgent" : "story", hero:h,
      title:again ? "Back from the dead · "+r.count+" returns" : "Back from the dead",
      text:text+(h.memories?.fear?" I need a way out. Allow retreat for "+h.memories.fear+" safe "+(h.memories.fear===1?"trip.":"trips."):""), action:jump("Review roster","roster")});
  }
  for(const h of home) {
    const m=h.memories, last=m?.recent[0];
    if(!last||!m||t.day-last.day>3||h.revival?.day===last.day)continue;
    // One spokesperson for identical reactions to the same day's orders.
    const speakers=home.filter(other=>{
      const recent=other.memories?.recent[0];
      return recent?.day===last.day&&recent.words===last.words&&other.memories?.fear===m.fear&&other.revival?.day!==last.day;
    });
    if(speakers[0]!==h)continue;
    const others=speakers.slice(1).map(x=>x.name);
    const together=others.length?" "+others.join(", ")+(others.length===1?" feels":" feel")+" the same.":"";
    add({id:"memory-"+h.id+"-"+last.day,hero:h,priority:"story",
      title:m.fear?"Still shaken":"Finding my feet",
      text:last.words+together+(m.fear?" Allow retreat and bring us all home safely. Trips left · "+m.fear+".":""),
      action:party});
  }
  for(const h of home) {
    const event=t.companions.master?.[h.id]?.heard;
    if(!event||t.day-event.day>2)continue;
    add({id:"memory-trust-"+h.id+"-"+event.day,priority:"story",hero:h,title:event.title,
      text:event.words,action:jump("Review trust","roster")});
  }
  for(const h of home)if(t.records[h.id]?.reflection?.reasons.length===threshold)
    add({reflection:true,id:"reflect-"+h.id+"-"+t.records[h.id]!.reflection!.reasons.at(-1)!.day,priority:"request",hero:h,
      title:"Reconsider alignment",text:"I’ve had time to think. Could we talk about what happened?",
      action:jump("Review reasons","roster","reflection-"+h.id)});
  if(home.some(h=>available(t,h))) for(const {id,q,canPass} of openTrails(t)){
    if(canPass)add({id:"inherit-trail-"+id,trailId:id,priority:"request",
      title:q.name+"’s unfinished trail",text:"Choose someone to carry on the search."});
  }
  for(const q of t.investigations??[]){
    if(q.outcome)continue;
    const hero=t.roster.find(x=>x.id===q.owner);
    const inherit=needsHeir(t,q);
    if(inherit&&!home.some(h=>available(t,h)))continue;
    if(!inherit&&(!hero||!canDiscuss(t,hero)||preoccupied(t,hero)||(q.accepted!==undefined&&q.found===undefined)))continue;
    const found=q.found!==undefined;
    add({id:"investigation-"+q.floor+"-"+q.owner+(inherit?"-inherit":found?"-found":"-approve"),
      priority:"request",hero,investigation:q,
      title:clues[q.floor-1]![0]+" · Floor "+q.floor,
      text:inherit?q.name+" left field notes. Choose someone to carry on.":
        investigationDates(q)+" · "+(q.history.at(-1)??"").replace(/^Day [0-9]+ · /,"")+(found?"":" Approve, then send "+q.name+" back to a room on floor "+q.floor+". No deadline.")});
  }
  for(const timeOff of pendingLeave(t)){
    const applicant=t.roster.find(h=>h.id===timeOff.id);
    if(applicant&&!away.has(applicant.id)&&t.day>=timeOff.next)add({
      id:"leave-"+timeOff.id+"-"+timeOff.due+"-"+timeOff.later+"-"+(t.day===timeOff.due?"last":"open"),
      priority:timeOff.kind==="family"||timeOff.due<=t.day+1?"urgent":"request",hero:applicant,leave:timeOff,major:true,
      title:timeOff.due===t.day?"Last day to leave":timeOff.plan?planTitle(timeOff.plan)+" · "+(timeOff.plan.step+1)+"/3":"Time away · "+applicant.name,text:leaveWords(applicant,timeOff,t)});
  }
  for(const e of t.personal?.events??[]){
    const h=t.roster.find(x=>x.id===e.id);
    if(!h||t.day-e.day>3)continue;
    const id="memory-life-"+h.id+"-"+e.day+"-"+e.title;
    if(book.journal.some(l=>l.id===id&&l.day<t.day))continue;
    add({id,priority:e.major&&t.day===e.day?"urgent":"story",hero:h,title:e.title,text:e.words,major:e.major});
  }
  const deliveries=t.offers.filter(o=>o.taken&&o.until>=t.day&&o.until<=t.day+2);
  if(deliveries.length)add({id:"offers-soon-"+t.day,due:Math.min(...deliveries.map(o=>o.until)),priority:"request",title:"Delivery coming due",
    text:"Contract delivery due on day "+Math.min(...deliveries.map(o=>o.until))+". Check the goods before dispatch.",
    action:jump("Review contracts","offers","offer-decisions")});
  const closing = t.offers.filter(o => !o.taken && o.until === t.day);
  if (closing.length) add({ id:"offers-"+t.day,due:t.day, priority:"urgent", title:"Last chance to decide",
    text:"Due today · " + closing.map(o => o.taken ? "contract delivery" : ix.offer(o.def).kind).join(", ") + ".",
    action:jump("Review offers","offers","offer-decisions") });
  const help = recovery(ix,t);
  if (help && (late || !home.length || t.sites.some(s=>!s.outing && !s.visitor && s.trapped.length)))
    add({id:"rescue-"+help.target,priority:"urgent",title:late ? "Missing below" : "Regroup",
      text:help.text,action:help.label ? help : undefined});
  for(const g of gatewaysNow(ix,t)){
    const reported=t.dungeon.stones[g.floor]?.reported;
    if(reported!==undefined && t.day-reported<=3 && !g.damaged)
      add({id:"set-stone-"+g.floor,priority:"story",major:true,title:ix.floor(g.floor).name+" sealed · "+g.way?.blessing.name,
        text:sealCelebration(g.floor)+" "+g.way?.blessing.text,action:jump("See the gateway","hearthstone","seal-"+g.floor)});
    if(g.alert==="Open" || g.alert==="Holding") continue;
    add({id:"gateway-"+g.floor+"-"+g.alert,priority:g.alert==="Watch"?"guide":"urgent",
      major:g.damaged || g.alert==="Urgent",title:"Floor "+g.floor+" gateway · "+g.alert,
      text:g.damaged?"The stairs stand open. Mend the gateway to restore its blessing.":
        g.percent+"% strain. "+(Number.isFinite(g.days)?"Breach in about "+g.days+" night"+(g.days===1?"":"s")+" without intervention. ":"")+
        (g.level<ix.lib.sealing.gateway.levels.length?"Raise for lasting protection. ":"")+
        "Reinforce from 35% or hunt floor "+(g.floor+1)+". Opening shifts pressure "+(g.floor>1?"up to floor "+g.floor+".":"toward town."),
      action:jump(g.damaged?"Plan repairs":"Review gateway","hearthstone","seal-"+g.floor)});
  }
  if (danger && danger.strength > walls) {
    const full=postWorkers(ix,t,"barricade",away).length>=ix.post("barricade").slots;
    const wave=breach(danger.strength,walls,danger.day,recentBreaches(t));
    add({id:"raid-"+t.day,priority:(danger.estimate??danger.strength)>walls?"urgent":"guide",title:"The wall needs help",
      text:(recentBreaches(t)&&t.day>=15?"They broke through last night. Expect reinforcements if they get through again. ":"")+
        "Tonight’s forecast is " + forecastWords(danger) + " against " + walls + " defence. "+
        (wave.fatigue ? "At worst, "+wave.name+" · defenders take "+wave.fatigue+" fatigue. " : "")+(full?"The barricade is fully staffed.":"Each fit worker on the barricade adds two."),
      action:full?jump("Review defences","pit","wall-plan"):jump("Staff barricade","posts","post-barricade")});
  }
  if (t.camp) {
    const hint = campHint(ix,t);
    const gate = !t.buildings.gate && !underConstruction(t,"gate") && t.gold >= ix.building("gate").levels[0]!.cost;
    add({id:"camp-"+hint.title,priority:"guide",title:gate ? "Secure the pit" : hint.title,
      text:gate ? "We’ve struck a dungeon. A Pit Gate holds back three strength while the miners gather timber." : hint.text,
      action:gate ? jump("See Pit Gate","buildings","building-gate") : hint.fold ?
        jump("Show me",hint.fold,hint.building ? "building-"+hint.building : hint.target?.replace(/^#/,"")) : undefined});
    return list();
  }

  const maintenance = repairPlan(ix,t);
  if (maintenance.cost && t.buildings.blacksmith && !t.damaged.includes("blacksmith")) {
    const count=maintenance.pieces.length, battered=maintenance.pieces.filter(p=>p.wear===12).length;
    add({id:"smith-maintenance",priority:"request",title:"Gear needs repair",
      text:count+" equipped "+(count===1?"item needs":"items need")+" repair at home · "+battered+
        " battered · "+maintenance.cost+" gold for repairs.",
      action:jump("Review repairs","workshops","reforge")});
  }
  const floors = shardProgress(ix,t);
  const found = floors.flatMap(f=>f.shards).filter(s=>s.state==="found").length;

  const stones = jump("See shard clues","hearthstone");
  const step = storyStep(ix,t);
  const lastFind = Math.max(t.story["the-day-book"] ?? 0, ...Object.values(t.shards).map(s => s.found ?? 0));
  if (lastFind && step.floor && t.day-lastFind >= 14 && step.goal && book.dismissed["shard-pause-"+found+"-"+step.floor] === undefined)
    add({id:"shard-pause-"+found+"-"+step.floor, priority:"guide", title:"A lead from the day-book",
      text:step.goal+" "+step.text, action:step.fold==="research"?jump("Open research","research"):stones});
  if (found) {
    if(found===1 && !t.dungeon.hearts.hearthstone?.shut) add({id:"first-shard",priority:"story",title:"A piece of the Hearthstone",
      text:"That fragment fits the break in the old ward! Collect a floor’s shards to forge its Seal Stone. Research can identify elusive monsters from three successful returns to the same depth. Once the stone is set, compare gateway settings before opening the stairs. " + shardSummary(floors) + ".",action:stones});
    const trip = t.trips.at(-1);
    const depth = trip?.result.orders.targetFloor;
    const bearer = floors.flatMap(f=>f.set.shards).find(s=>s.kind==="bearer" && s.floor===depth && !t.shards[s.id]?.found);
    if (trip && !trip.account && trip.result.orders.clearPercent && bearer?.kind==="bearer") {
      const levels = crew.reduce((s,h)=>s+h.level,0);
      add({id:"hunt-"+depth, priority:"guide", title:"Hunting a shard-bearer",
        text:huntHint(t.shards[bearer.id]?.tracks??0,bearer.stand,ix.monster(bearer.monster).name)+" Selected now: "+levels+".", action:stones});
    }
  }
  const chapters = ix.lib.story.filter(c=>t.story[c.id] !== undefined)
    .sort((a,b)=>t.story[a.id]!-t.story[b.id]!);
  for (const chapter of chapters) add({id:"page-"+chapter.id,priority:"story",title:chapter.title,text:chapter.news,
    action:jump("Read the journal","foremans-pages")});
  if (t.haul.length) add({id:"loot",priority:"guide",title:"Settle the haul",
    text:"I’ve counted the coins. What we earn now depends on which finds you sell. Keep anything the next party needs.",
    action:jump("Review loot","back","settle-haul")});
  const bill = retainerBill(ix,t);
  const debt = owedTotal(t);
  const shortPay = debt + bill > t.gold;
  const firstTrip=t.guildOpened!==undefined&&!debt&&!t.trips.length&&!t.outings.length&&t.party.length>0;
  const leaves=firstTrip?debt+retainerBill(ix,{...t,roster:t.roster.filter(h=>!t.party.includes(h.id)&&!t.porters.includes(h.id))}):undefined;
  const covered=leaves!==undefined&&leaves<=t.gold&&!cantLaunch(ix,t);
  if (debt || bill * 2 > t.gold) add({id:shortPay ? "pay" : "reserve",priority:shortPay&&!covered ? "urgent" : "guide",
    title:covered?"Payroll if the crew stays":shortPay ? "Short of wages" : debt ? "Set aside the shares" : "Less than two days of pay",
    text:"We have " + t.gold + " gold. " + (debt ? debt + " in outstanding shares comes out automatically before wages. " : "") +
      "Retainers cost " + bill + " if everyone here stays home." +
      (covered?" Sending the selected crew now leaves "+leaves+" gold due tonight. Check kit and send them before advancing.":shortPay ? " We’re short " + (debt+bill-t.gold) + " gold." + (t.haul.length?" Review the unsettled haul before advancing. Sell enough to cover the shortfall.":"") : " That leaves " + (t.gold-debt-bill) + " gold."),
    action:covered?jump("Review crew","party","party-kit"):t.haul.length ? jump("Settle haul","back","settle-haul") : jump("Review stores","market","store-room")});
  for(const exit of [...(t.companions.exits??[])].reverse()) {
    if(exit.letter==="return"||exit.letter==="rival"){
      const home=exit.banner?.report;
      add({id:(home?"homecoming-":"postcard-")+exit.hero.id+"-"+exit.day,priority:"story",letter:exit,hero:exit.hero,
        title:home?"Back from "+exit.banner!.name:"A letter from "+exit.hero.name,text:letterWords(exit)});
    }
    if(t.day-exit.day<=3) add({major:true,id:"crew-exit-"+exit.hero.id+"-"+exit.day,priority:t.day===exit.day?"urgent":"story",hero:exit.hero,
      title:exit.hero.name+" left the guild",text:exit.words});
  }
  const event=t.evenings?.pending;
  if(event && (event.remindOn??0)<=t.day) add({id:"evening-"+event.day,priority:"story",hero:t.roster.find(x=>x.id===event.who),
    title:event.title,text:event.text,evening:true});
  const protest=objection(ix,t);
  if(protest&&!protest.agreed)add({id:"protest-"+protest.key,hero:protest.h,priority:"urgent",
    title:protest.hard?"I refuse":"Before we leave",text:protest.quote+" "+protest.reason,action:party});
  const goals=jump("Review personal goals","party","personal-goals");
  for(const v of t.stories?.tributes??[]){
    const hero=home.find(h=>h.id===v.who);
    if(hero&&!t.roster.some(x=>x.id===v.fallen)&&(!v.path||v.ending))add({id:"tribute-"+v.id+(v.ending?"-done":""),priority:"story",
      hero,tribute:v.ending?undefined:v,title:"Remembering "+v.name,text:v.ending??v.words,action:goals});
  }
  const memories=t.stories?.memories??[];
  for(const day of new Set(memories.map(m=>m.day))){
    if(t.day-day>4)continue;
    const group=memories.filter(m=>m.day===day);
    const m=group.find(x=>x.title==="The third lesson")??group[0]!;
    const hero=home.find(h=>h.id===m.who);
    if(hero)add({id:"bond-"+day,hero,priority:"story",title:m.title,
      text:m.text+(group.length>1?" More in Journal → Personal goals.":""),action:goals});
  }
  for(const q of t.stories?.threads??[]){
    const hero=home.find(x=>x.id===(q.heir??q.who));
    if(hero&&q.chapter==="lead")add({thread:q,id:"tale-"+q.who+"-map",hero,priority:"story",title:tales[q.key].title+" · Follow the map",text:[q.reply?.text,chapterText(q)].filter(Boolean).join(" "),action:goals});
    if(hero&&q.chapter==="found")add({thread:q,id:"tale-"+q.who+"-final-found",hero,priority:"story",title:tales[q.key].title+" · The last choice",text:chapterText(q),action:goals});
    if(hero&&q.reply?.text&&!q.chapter)add({id:"letter-"+q.who,hero,priority:"story",title:"After "+tales[q.key].title,text:q.reply.text,action:goals});
    if(hero&&(q.stage==="offer"||q.stage==="found"))add({thread:q,id:"tale-"+q.who+q.stage,
      priority:"story",hero,title:tales[q.key].title,text:[q.stage==="found"&&chosen(t,q)?.discovery,words(hero,q)].filter(Boolean).join(" "),action:goals});
  }
  const goal=t.stories?.need;
  const asker=home.find(x=>x.id===goal?.who);
  const equipped=asker?.equipment.weapon;
  const fitted=equipped&&goal?.target&&(ix.item(equipped).baseWeapon??equipped)===(ix.item(goal.target).baseWeapon??goal.target);
  if(asker&&goal&&!fitted)add({id:"want-"+asker.id,priority:"chatter",hero:asker,title:"A personal goal",
    text:goal.pitch&&goal.weapon===asker.equipment.weapon?goal.pitch:
      voice(asker,"Could you help me? I’d like ","I’d like ","I want ")+needWords(goal)+".",action:goals});
  const outcome=t.evenings?.log[0];
  if(outcome && t.day-outcome.day<=1 && !event) add({
    id:"outcome-"+outcome.day+"-"+outcome.title,priority:"story",title:outcome.title,text:outcome.text,
    ...(t.evenings?.visitor && outcome.title==="Someone I know"?{action:jump("Meet the recruit","recruits")}:{}),
  });
  for (const f of t.companions.farewells??[]) {
    const hero=workers.find(h=>h.id===f.who);
    if(hero && t.day-f.day<=5) add({id:"crew-goodbye-"+f.friend+"-"+f.who+"-"+f.day,
      priority:"story",hero,title:"An empty place",text:f.text});
  }
  for (const q of t.companions.requests) {
    const hero=workers.find(h=>h.id===q.who);
    if (!hero) continue;
    if (q.state==="apart" && pending(q) && !waitingFor(t,q)) {
      const final=q.deadline!-t.day<=2;
      add({id:q.id+(final?"-notice":"-repair"),priority:"urgent",hero,request:q,
        title:final?"Final notice":"A broken promise",text:companionWords(hero,q)+" "+deadlineText(q,t.day)});
    } else if (q.answered) {
      if (t.day-q.answered<=2) add({id:q.id+"-reply",priority:"story",hero,
        title:q.state==="together"?"Back together":q.state==="expired"?"Still waiting":"Understood",
        text:companionWords(hero,q)});
    } else if (pending(q) && !waitingFor(t,q) && (q.state==="open" || (q.state==="later" && t.day>=q.day+2))) {
      add({id:q.id,priority:"guide",hero,title:"A companion for the next trip",
        text:companionWords(hero,q),request:q});
    }
  }
  const days = Math.max(0,...crew.map(h=>restDays(ix,h,t)));
  const reserves = workers.filter(h=>!t.party.includes(h.id) && !restDays(ix,h,t));
  if (days) add({id:"rest",priority:"guide", title:"Give them a breather",
    text:"Allow " + days + (days===1 ? " day" : " days") + " at home for fatigue and injuries. " +
      (reserves.length ? reserves.map(h=>h.name).join(", ") + " can rotate in." : "Use Next day to rest."),action:files});
  const deeper = pushDeeper(ix,t);
  if (deeper) add({id:"deeper-"+deeper.floor,priority:"guide",title:"A quieter floor "+deeper.floor,
    text:"The last two crews reported "+deeper.kills.join(" and ")+" kills there. "+
      (deeper.floor===1?"The richer finds can fetch more in "+deeper.name+". ":"We could try "+deeper.name+" next. ")+
      (deeper.scouted?"Check the scouting report before committing a crew.":"Consider scouting floor "+deeper.next+" first.")+
      " When you’re ready, change Floor in the orders and update your saved crew.",
    action:jump("Review the orders","party","party-orders")});
  if (t.trips.length || t.outings.length) {
    const short = 8-ready.length;
    const clerics = coverage(ix,t).clerics;
    const healers = t.recruits.filter(h=>roleOptions(ix,t,h).includes("cleric") && hirePrice(ix,t,h)<=t.gold)
      .map(hero=>({hero, fit:rotationFit(ix,t,hero,["cleric"])}));
    const choice = healers.find(c=>!c.fit?.issue) ?? healers[0];
    const healer = choice?.hero;
    const space = rosterSize(ix,t)-t.roster.length;
    if (t.parties.length < 2 || short>0) {
      const price = Math.min(...t.recruits.map(h=>hirePrice(ix,t,h)));
      const hire = short>0 && space>0 && price<=t.gold && ready.length===t.roster.filter(h=>!h.porter).length;
      add({id:"rotation",priority:"guide",title:"Two companies of four",
        text:"Send one while the other rests or holds the wall. " + (short>0 ?
          "We need " + short + " more trained " + (short===1?"hero":"heroes") + ". " +
          (hire ? healer ? healer.name + (healer.untrained ? " can train as a cleric" : " is a cleric") + " for " + hirePrice(ix,t,healer) + " gold." + (choice?.fit ? " "+choice.fit.text : "") : "Hiring starts at " + price + " gold." : "Save a crew in Parties on file.") :
          "I can suggest two crews when eight are home. Check alignment before sending them."),
        action:hire ? jump("Check recruits","recruits") : files});
    }
    if (!clerics) add({id:"cleric",priority:"guide",title:"A healer for the road",
      text:"A cleric can heal and hold the front row. Check the Cleric option on recruit cards. Potions and bandages can cover the gap.",action:jump("Compare recruits","recruits")});
    if (!forecast(ix,t).length) add({id:"lookout",priority:"guide",title:"See trouble coming",
      text:"Put a fit hero on Lookout for a forecast and one more defence. Sending them below leaves the post empty.",action:jump("Open Lookout","posts","post-lookout")});
    if (found) add({id:"stones",priority:"guide",title:shardSummary(floors),
      text:step.text,action:stones});
    else if (!t.intel?.[2]) add({id:"explore",priority:"guide",title:"Map the Warrens",
      text:"The richer finds are deeper down. Choose Scout under Mission and set Scout to floor 2. Bring a scout to slip past fights. Check your supplies before leaving.",action:party});
    else add({id:"delve-warrens",priority:"guide",title:"Into the Warrens",
      text:"We have a report for floor 2. Check the threats, then choose Delve and The Warrens when your party is ready.",action:jump("Check the report","scouting")});
  } else add({id:"first",priority:"guide",title:"Your first expedition",
    text:ready.length<2?"Choose a class on each miner’s card, then Train and confirm. ★ marks their best fit.":crew.length<2?"Add two trained adventurers to the party. Choose a front line and a healer from their available classes.":"Kit out the party, save it and check retreat orders. Try floor 1 with healing supplies.",action:jump("Open roster","roster")});

  const mood = partyAlignment(ix,crew);
  if (mood.divided || mood.friction) add({id:"alignment",priority:"guide",title:"A divided company",
    text:"Three of four sharing an alignment give a party its direction. Good and Evil can clash. Check each recruit against the selected crew.",action:party});
  const weak = gearCheck(ix,t.orders.targetFloor,crew,"personal");
  const headings=["Before we leave","A word by the rack","One last check","Down in the pit","A favour before roll call","Packing for the descent"];
  // Least recently shown first. Keep today's requests stable as each is read.
  const recent=book.journal.filter(l=>l.id.startsWith("gear-"));
  const titles=recent.map(l=>l.title.split(" · ")[0]);
  const availableHeadings=[...headings].sort((a,b)=>titles.lastIndexOf(a)-titles.lastIndexOf(b));
  const current=new Map(recent.filter(l=>l.day===t.day).map(l=>[l.id,l.title.split(" · ")[0]!]));
  for (const h of workers) {
    if (!h.raiseAsk&&t.companions.requests.some(q=>q.who===h.id && !q.answered)) continue;
    const card = jump("See "+h.name,"hero-"+h.id,"hero-card-"+h.id);
    if (!h.raiseAsk?.deferred && (h.raiseAsk || isLow(ix,h))) add({payroll:!!h.raiseAsk,id:"morale-"+h.id+(h.raiseAsk?"-"+h.raiseAsk.day:""),priority:"request",hero:h,title:h.raiseAsk?"A word about pay":"Low spirits",
      text:h.raiseAsk?payWords(h,t):"I’m finding it hard to keep going. Could we talk before I go back down?",action:card});
    const issues=weak.filter(w=>w.hero===h.id);
    if (!t.outings.length && crew.includes(h) && issues.length) {
      const floor=t.orders.targetFloor;
      const key="gear-"+h.id+"-"+floor;
      const heading=current.get(key)??availableHeadings.shift()!;
      const index=availableHeadings.indexOf(heading);
      if(index>=0)availableHeadings.splice(index,1);
      availableHeadings.push(heading);
      const kit=issues.map(w=>h.equipment[w.slot]?ix.item(h.equipment[w.slot]!).name:
        w.slot==="armor"?"no armour":"bare hands").join(" and ");
      const need=issues.length>1?"a full change of kit":issues[0]!.slot==="armor"?"better protection":"a better weapon";
      const ask=voice(h,
        ["Could we spare "+need+" for the next trip?","I’d feel better watching their backs with "+need+".","Could you help me find "+need+" before we leave?"],
        ["I’d like to try "+need+".","Can we check stores for "+need+"?","Put me down for "+need+" next time we buy."],
        ["Get me "+need+" before something bloody well kills me.","I want "+need+". Take it off someone else if you have to.","I’d like to live to spend my damn pay. Find me "+need+"."]
      )[Math.max(0,headings.indexOf(heading))%3];
      add({id:key,priority:"request",hero:h,title:heading+" · "+kit,
        text:issues.map(w=>w.text).join(" ")+" "+ask,action:party});
    }
    const id = "wish-"+h.id+"-"+h.favourite;
    const name = ix.building(h.favourite).name;
    const asked = book.journal.find(l=>l.id===id);
    const building = jump("See "+name,"buildings","building-"+h.favourite);
    if (standing(t,h.favourite) && asked) add({id:"thanks-"+id,priority:"story",hero:h,title:"You remembered",
      text:h.favourite==="tavern"?"First round’s on me. Even the clerk’s invited!":"You got the "+name+" open! I thought you’d forgotten I asked. Thank you.",action:building});
    else if (!standing(t,h.favourite) && !underConstruction(t,h.favourite))
      add({id,priority:"chatter",hero:h,title:"A place in town",text:h.favourite==="tavern" ?
        "I’m still drinking my ale on a barrel outside. Any chance of a Tavern?" :
        (asked && asked.day<t.day ? "I still think we could use a "+name+"." :
          name==="Library" ? "I’ve been copying runes onto my sleeves. A Library would save me a fortune in shirts." :
          name==="Training Yard" ? "I’d like to try that parry again somewhere the loser gets back up. Could we build a Training Yard?" :
          name==="Watchtower" ? "I can hear them before I see them. Give me a Watchtower and I’ll see them coming." :
          "When there’s gold to spare, I’d love a "+name+"."),action:building});
  }
  return list();
}
