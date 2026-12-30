import {adopted} from "./childCare";
import {planLine} from "./lifePlans";
import {followWords} from "./followWords";
import type { Hero } from "../hero";
import { createRng, hashText } from "../rng";
import type { TownState } from "./state";
import { voice } from "./voice";

import { alternatives, legacy, stories, storyKey } from "./leaveStories";
import type { Scene } from "./leaveStories";
export type { Scene } from "./leaveStories";
export const origins = [
  "temple-orphan",
  "miners-child",
  "goblin-raised",
  "farmhand",
  "hunter",
  "grave-digger",
  "scholar",
  "pilgrim",
  "smuggler",
  "sellsword",
  "deserter",
  "disgraced-noble",
];
export const qualifications = [
  "Surveying",
  "First aid",
  "Bookkeeping",
  "Metal grading",
  "River pilotage",
  "Bell ringing",
  "Dyeing",
  "Interpreting",
];
export const episodes = {
  family: legacy.family.map((k) => stories[k]),
  friend: legacy.friend.map((k) => stories[k]),
  exam: legacy.exam.map((k) => stories[k]),
  pastime: legacy.pastime.map((k) => stories[k]),
};
export function rotate(t: TownState, key: string, size: number) {
  const counts = (t.sceneCounts ??= {});
  const n = counts[key] ?? 0;
  counts[key] = n + 1;
  return n % size;
}
export function line(
  q: import("./people").Connection & { kind: Scene; scene?: number; relative?: string },
  i: 0 | 1 | 2 | 3,
  t?: TownState,
) {
  const person = q.personId ? t?.people?.[q.personId] : undefined;
  const name = person?.name;
  if(q.plan)return planLine(q.plan,name??"My friend",i);
  if(q.follow?.event==="bells" && q.alternate) return [
    "Two old ringers are getting married. They’ve asked me to take the smallest bell.",
    "They tugged the ropes on their way out, still holding hands. We rang till dark.",
    "I heard the little bell come in late. I knew exactly where I’d have been standing.",
    "They’ve sent me the ribbon from the little bell. I tied it round my wrist."
  ][i]!;
  if(q.follow){
    const words=followWords(q.follow,name??"My friend",i);
    if(i===0&&q.follow.event==="graduation"&&person?.care?.some(e=>e.kind==="scholarship"))
      return words+" They’ve tucked the scholarship letter inside the programme.";
    return words;
  }
  const parent = person?.parent ? t?.people?.[person.parent]?.name : undefined;
  if (q.encore && name)
    return [
      q.encore === "attended"
        ? name +
          " has a speaking part this time. I’ve been asked to sit in the same seat, so the tree knows where to look."
        : "I missed " +
          name +
          "’s pageant. I’ve been sent another ticket. There’s a seat circled twice in pencil.",
      name + " forgot the line. I rustled the programme like leaves and it all came back.",
      "I sent my ticket back to " + name + ". I couldn’t bear to leave the seat empty.",
      name + " sent me a copy of the programme. Under ‘prompt’ it says my name.",
    ][i]!;
  const female=q.relative==="mother" || q.relative==="sister";
  const male=q.relative==="father" || q.relative==="brother";
  const subject=female?"She":male?"He":"They";
  const vars: Record<string, string> = {
    subject, whoAsked:subject+(female||male?"’s":"’ve"),
    wants:subject+(female||male?" wants":" want"),
    keeps:subject+(female||male?" keeps":" keep"),
    relativeSubject:subject.toLowerCase(),
    relativeObject:female?"her":male?"him":"them",
    who: name ? " " + name : "",
    sender: name ?? "They",
    artist: name ?? "a friend",
    tutor: name ?? "My tutor",
    kin: (q.relative ?? "guardian") + (name ? " " + name : ""),
    patient: name ?? "them",
    child: !name
      ? "My friend’s little one"
      : person?.role==="daughter" ? "My daughter "+name
      : person&&adopted(person) ? "My adopted child "+name
      : person?.parent&&t?.people?.[person.parent]?.absence ? "My godchild "+name
      : parent
        ? "My friend " + parent + "’s little one, " + name + ","
        : "My daughter " + name,
    from: name ? " from " + name : "",
  };
  const key=storyKey(q);
  return ((q.alternate&&alternatives[key])||stories[key])[i].replace(/\{(\w+)\}/g, (_, key: string) => vars[key]!);
}
/** Reconstruct a shuffled deck from a stable seed and a saved cursor.
 * Keep the last card stable within a cycle so the next shuffle can check it. */
export function draw(t: TownState, key: string, size: number) {
  const counts = (t.sceneCounts ??= {});
  const n = counts[key] ?? 0;
  counts[key] = n + 1;
  const seed = (t.advisor?.seed ?? t.seed) + "|" + key;
  const shuffle = (salt: string) => {
    const rng = createRng(hashText(seed + salt));
    const deck = Array.from({ length: size }, (_, i) => i);
    for (let i = size - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [deck[i], deck[j]] = [deck[j]!, deck[i]!];
    }
    return deck;
  };
  const cycle = Math.floor(n / size);
  const deck = shuffle("|" + (size === 2 ? 0 : cycle));
  if (size > 2 && cycle > 0 && deck[0] === shuffle("|" + (cycle - 1)).at(-1))
    [deck[0], deck[1]] = [deck[1]!, deck[0]!];
  return deck[n % size]!;
}
export const request = (h: Hero, i: number) =>
  voice(
    h,
    [
      "Could someone cover for me?",
      "I’ll trade watches if that helps.",
      "May I take the time off?",
      "I can finish my chores first.",
      "I hate leaving you short.",
    ][i]!,
    [
      "I’ll make up the time.",
      "My pack’s by the door.",
      "I can leave at first light.",
      "I’ll be back for the next rota.",
      "Can you spare me?",
    ][i]!,
    [
      "You can manage without me.",
      "Find another hand.",
      "I’ve bloody earned a break.",
      "Someone else can take my turn.",
      "Don’t send anyone after me.",
    ][i]!,
  );


/** Guild-wide wording history. Only consume when creating an event, never on render.
 * Compare the reusable text before inserting names. Oldest eligible line wins
 * once the whole pool has been heard. */
export function fragment(t:TownState,key:string,lines:readonly string[]){
  const recent=t.recentFragments??=[];
  const start=draw(t,"fragment/"+key,lines.length);
  const ordered=[...lines.slice(start),...lines.slice(0,start)];
  const normal=(s:string)=>s.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ");
  // Only scan as far as the first unheard line. On exhaustion use the oldest.
  let chosen=ordered[0]!, oldest=Infinity;
  for(const line of ordered){
    const position=recent.indexOf(normal(line));
    if(position<oldest){chosen=line;oldest=position;}
    if(position===-1)break;
  }
  const id=normal(chosen);
  t.recentFragments=[...recent.filter(x=>x!==id),id].slice(-96);
  return chosen;
}
