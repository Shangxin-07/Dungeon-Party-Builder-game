import { waitingFor } from "../../sim/town/companions";
import { goalText } from "../../sim/town/legacy";
import { chosen } from "../../sim/town/routes";
import { nextFloor, tales } from "../../sim/town/stories";
import { raiseWords } from "../../sim/town";
import { consequence, opinion } from "../../sim/town/loyalty";
import {caseReview,caseRow} from "./caseReview";
import type { Index } from "../../sim/library";
import type { TownState } from "../../sim/town";
import { clerkName, decisionKey, decisions, ledgerFor, morningMessages, type Ledger, type Line, type Speech } from "./conversations";

// Quiet routine prompts in the advisor and on the desk, never in Decisions.
export function promptToday(t:TownState,m:Speech){
  const book=ledgerFor(t);
  if(m.leave)return m.leave.due<=t.day||book.dismissed[m.id]!==t.day;
  if(!m.investigation)return true;
  if(book.dismissed[m.id]===t.day)return false;
  const last=Math.max(book.dismissed[m.id]??-1,book.journal.filter(l=>l.id===m.id).at(-1)?.day??-1);
  return last<0||(t.day-last)%7===0;
}

export function category(m:Speech){
  if (m.priority === "urgent") return "Urgent";
  if (m.priority === "chatter") return "Chatter";
  if (m.hero || m.request || m.evening || m.priority === "request" || m.priority === "story") return "Personal";
  return "Guidance";
}
export function seen(book:Ledger,m:Speech) {
  return book.journal.some(x=>(m.id==="tour"?x.id.startsWith("tour-"):x.id===m.id)&&x.text===m.text);
}
export function unreadMail(book:Ledger,m:Speech) {
  return (category(m)==="Urgent"||category(m)==="Personal")&&!seen(book,m);
}

// The inbox, advisor and briefing share a single queue for each immutable town view.
const cache=new WeakMap<Speech[],{book:TownState["advisor"];box:ReturnType<typeof collect>}>();
export function mailbox(ix:Index,t:TownState,messages?:Speech[]) {
  if(messages) return collect(ix,t,messages);
  const queue=morningMessages(ix,t);
  const saved=cache.get(queue);
  if(saved && saved.book===t.advisor) return saved.box;
  const box=collect(ix,t,queue);
  cache.set(queue,{book:t.advisor,box});
  return box;
}

function collect(ix:Index,t:TownState,messages:Speech[]) {
  const book=ledgerFor(t);
  const decisionsByDate=decisions(ix,t,messages);
  const tasks=decisionsByDate.filter(d=>!d.paused);
  const paused=decisionsByDate.filter(d=>d.paused);
  const ids=new Set(decisionsByDate.map(d=>d.key));
  // Keep unavailable decisions out of the advisor queue. A trip to collect
  // evidence is fieldwork, not an unanswered question.
  for(const q of t.investigations??[]){
    if(q.outcome||ids.has("investigation:"+q.floor))continue;
    const {hold,field}=caseReview(t,q);
    if(!hold||field)continue;
    const {m}=caseRow(t,q);
    paused.push({key:decisionKey(m),m,paused:hold,due:undefined,rank:Infinity});
  }
  const info=messages.filter(m=>!ids.has(decisionKey(m)));
  const stories=info.filter(m=>m.priority==="story"||m.priority==="urgent"||
    (!!m.hero&&m.priority!=="chatter"));
  const advice=info.filter(m=>!stories.includes(m));
  const unread=stories.filter(m=>unreadMail(book,m));
  return {tasks,paused,stories,unread,advice};
}

export function speakerName(t:TownState,m:Speech) {
  const clerk=clerkName(ledgerFor(t).seed);
  return m.hero?.name ?? t.settlement?.retired.find(r=>r.role==="Advisor")?.hero.name ??
    (clerk+(t.roster.some(h=>h.name===clerk)?" the Elder":""));
}

export function personalLetter(m:Speech) {
  return !!m.hero && (!!m.tribute || !!m.thread || !!m.reflection || !!m.payroll || !!m.evening || !!m.leave || !!m.letter || !!m.request ||
    (!m.evening && !m.investigation && !m.trailId && !m.id.startsWith("tale-") &&
      !m.id.startsWith("crew-exit-") && (m.priority==="story" || m.id.startsWith("memory-"))));
}

export function mailLine(t:TownState,m:Speech):Line {
  return {day:t.day,id:m.id,name:speakerName(t,m),title:m.title,text:m.text,
    ...(personalLetter(m)?{senderId:m.hero!.id}:{})};
}

// Record only decisions that have actually taken effect, never an expired deadline.
function replyTo(m:Speech,before:TownState,after:TownState) {
  if(before.day!==after.day)return;
  if(m.tribute){
    const v=after.stories?.tributes?.find(v=>v.id===m.tribute!.id);
    if(v?.path)return goalText(after,v);
  }
  if(m.trailId){
    const trail=after.records[m.trailId]?.unfinishedTrail;
    if(trail?.heirName&&trail.heir!==before.records[m.trailId]?.unfinishedTrail?.heir)
      return "Passed to "+trail.heirName;
  }
  if(m.thread){
    const old=m.thread;
    const q=after.stories?.threads.find(x=>x.who===old.who);
    if(!q)return;
    if(old.stage==="offer"&&q.stage==="search")return (chosen(after,q)?.action??"Lead accepted")+" · Complete a normal delve to floor "+tales[q.key].floor+" or deeper.";
    if(old.stage==="found"&&q.stage==="done")return q.ending;
    if(old.chapter==="lead"&&q.chapter==="search")return "Following the map to floor "+nextFloor(q)+".";
    if(old.chapter==="found"&&q.chapter==="closed")return q.finale;
  }
  if(m.evening){
    if(after.evenings?.pending?.remindOn===after.day+1)return "Deferred until tomorrow";
    const result=after.evenings?.log[0];
    if(!after.evenings?.pending&&result?.day===after.day&&result.title===m.title)return result.text;
  }
  if(m.reflection&&m.hero){
    const v=after.records[m.hero.id]?.verdict;
    if(v?.day===after.day&&!after.records[m.hero.id]?.reflection)return (v.accepted?"Changed to "+v.considered:"Stayed "+v.from)+" · "+v.words;
  }
  if(m.payroll&&m.hero?.raiseAsk){
    const old=m.hero, h=after.roster.find(x=>x.id===old.id);
    if(h&&!h.raiseAsk&&h.payLevel===h.level)
      return (h.pay>old.pay||(h.cut??0)>(old.cut??0)?"Granted ":"Refused ")+raiseWords(m.hero.raiseAsk);
  }
  if(m.leave){
    const away=after.personal?.away.find(v=>v.id===m.leave!.id);
    if(away)return "Leave granted · back day "+away.back;
    const p=after.personal;
    if([p?.need,p?.following].some(q=>q?.id===m.leave!.id && q.next>after.day))
      return "Asked to wait until day "+(after.day+1);
  }
  if(m.request){
    const decision=after.companions.decisions?.at(-1);
    if(decision?.id===m.request.id && decision.day===after.day &&
       (decision.id!==before.companions.decisions?.at(-1)?.id || decision.text!==before.companions.decisions.at(-1)?.text))return decision.text;
  }
  if(m.letter){
    const card=after.companions.exits?.find(c=>c.day===m.letter!.day && c.hero.id===m.letter!.hero.id);
    if(card?.letter==="rejoined")return "Welcomed back";
    if(card?.letter==="closed"||card?.letter==="filed")return "Filed";
  }
}

const identity=(l:Line)=>JSON.stringify([l.id,l.text]);
export function history(book:Ledger) {
  const rows=new Map<string,Line>();
  for(const l of [...book.journal,...book.archive??[]]) rows.set(identity(l),l);
  return Array.from(rows.values()).sort((a,b)=>b.day-a.day);
}

/** Preserve only public text, never live controls, hero snapshots or hidden trip results.
 * This runs on player actions too, so responding outside the advisor still keeps the letter.
 * Keep read receipts independent: archiving an unseen story must not mark it read. */
export function preserveMail(ix:Index,before:TownState,after:TownState):TownState {
  if(before===after || before.camp || before.closed) return after;
  const {tasks,paused,stories}=mailbox(ix,before);
  const candidates=[...tasks,...paused.filter(d=>!d.m.investigation)].map(d=>d.m)
    .filter(m=>m.hero||m.evening||m.trailId||m.investigation).concat(stories);
  if(!candidates.length) return after;
  const live=new Map(morningMessages(ix,after).map(m=>[m.id,m.text]));
  const book=ledgerFor(after);
  const removed=candidates.filter(m=>live.get(m.id)!==m.text);
  if(!removed.length) return after;
  const archive=new Map((book.archive??[]).map(l=>[identity(l),l]));
  let changed=false;
  for(const m of removed){
    const line=mailLine(before,m);
    const reply=replyTo(m,before,after);
    if(reply)line.reply=reply;
    const key=identity(line);
    if(!archive.has(key)||reply){
      archive.set(key,line);
      changed=true;
    }
  }
  if(!changed) return after;
  return {...after,advisor:{...book,archive:Array.from(archive.values()).slice(-240)}};
}

export function inboxSummary({tasks,unread,paused}:ReturnType<typeof mailbox>) {
  return [tasks.length+" decision"+(tasks.length===1?"":"s"),
    unread.length+" new "+(unread.length===1?"story":"stories"),
    ...(paused.length?[paused.length+" paused"]:[])].join(" · ");
}

/** Use the same prior lows as the simulation for repeated betrayals. */
export function deadlineRisk(t:TownState,m:Speech){
  if(!m.hero)return;
  if(m.payroll)return "Silence counts as refusing the raise and hurts morale.";
  const who=opinion(t,m.hero.id);
  if(m.leave){
    const score=m.leave.recovery||m.leave.plan?Math.max(-30,who.score-1):consequence(who,"leave",m.leave.kind==="family"?8:3);
    return "Missed leave · trust "+who.score+" → "+score;
  }
  if(m.request?.deadline&&m.request.state==="apart"&&!m.request.outing&&!waitingFor(t,m.request)){
    if(m.request.mayLeave)return m.request.joint?"Both companions may resign.":"They may resign.";
    return "Broken promise · trust "+who.score+" → "+Math.max(-30,who.score-1);
  }
}
