import type { Index } from "../../sim/library";
import type { TownState } from "../../sim/town";
import { clerkName, decisionKey, decisions, ledgerFor, morningMessages, type Ledger, type Line, type Speech } from "./conversations";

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

const identity=(l:Line)=>JSON.stringify([l.id,l.text]);
export function history(book:Ledger) {
  const rows=new Map<string,Line>();
  for(const l of [...book.archive??[],...book.journal]) rows.set(identity(l),l);
  return Array.from(rows.values()).sort((a,b)=>b.day-a.day);
}

/** Preserve only public text, never live controls, hero snapshots or hidden trip results.
 * This runs on player actions too, so responding outside the advisor still keeps the letter.
 * Keep read receipts independent: archiving an unseen story must not mark it read. */
export function preserveMail(ix:Index,before:TownState,after:TownState):TownState {
  if(before===after || before.camp || before.closed) return after;
  const {tasks,paused,stories}=mailbox(ix,before);
  const candidates=[...tasks,...paused].map(d=>d.m)
    .filter(m=>m.hero||m.evening||m.trailId||m.investigation).concat(stories);
  if(!candidates.length) return after;
  const live=new Map(morningMessages(ix,after).map(m=>[m.id,m.text]));
  const book=ledgerFor(after);
  const removed=candidates.filter(m=>live.get(m.id)!==m.text);
  if(!removed.length) return after;
  const archive=new Map((book.archive??[]).map(l=>[identity(l),l]));
  const count=archive.size;
  for(const m of removed){
    const line={day:before.day,id:m.id,name:speakerName(before,m),title:m.title,text:m.text};
    if(!archive.has(identity(line))) archive.set(identity(line),line);
  }
  if(archive.size===count) return after;
  return {...after,advisor:{...book,archive:Array.from(archive.values()).slice(-240)}};
}

export function inboxSummary({tasks,unread,paused}:ReturnType<typeof mailbox>) {
  return [tasks.length+" decision"+(tasks.length===1?"":"s"),
    unread.length+" new "+(unread.length===1?"story":"stories"),
    ...(paused.length?[paused.length+" paused"]:[])].join(" · ");
}
