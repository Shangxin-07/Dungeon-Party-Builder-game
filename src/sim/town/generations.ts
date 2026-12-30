import {inherit} from "../identity";
import {familyFeatures,type Resemblance} from "./familyTree";
import {courses,schoolDay,training} from "./education";
import {onTownDuty} from "./loyalty";
import {pageantMemory} from "./pageant";
import {adopted,child,relation as childRelation,updateCare} from "./childCare";
import type { Index } from "../library";
import { rollRecruit, type Hero } from "../hero";
import { createRng, hashText } from "../rng";
import { note, type Legacy } from "../chronicle";
import { book, edit, news } from "./internal";
import type { TownState } from "./state";
import type { Person, Visit } from "./people";
import { details } from "./civilians";
import { visits } from "./visitHistory";
import { storyKey } from "./leaveStories";
import { awaySet, readyAtHome, stillMissing } from "./read";

export type Roots = {
  resemblance?:Resemblance;
  sponsor: string;
  name: string;
  relation: string;
  origin: string;
  memory: string;
};
export type Brooch = NonNullable<Legacy["relic"]>;
export type Bequest = { relic: Brooch; heir?: string; heirName?: string; day?: number };

export function eligible(t: TownState, p: Person) {
  return !t.closed && !t.camp && !t.freeHires && child(p) && p.owner && p.life &&
    !p.absence && !p.joined && !t.records[p.id] && details(t,p.life).age >= 18 &&
    ![t.personal?.need,t.personal?.following,...(t.personal?.away ?? [])]
      .some(q => q?.personId === p.id);
}

export function candidates(t: TownState) {
  return Object.values(t.people ?? {}).filter(p => eligible(t,p) && !t.recruits.some(h => h.id === p.id));
}

export function growingUp(t: TownState) {
  if (t.camp || t.closed) return;
  for (const p of Object.values(t.people ?? {})) {
    if (!child(p) || !p.life || !p.owner || p.joined || p.absence) continue;
    if(!p.application&&!t.records[p.id]&&!p.resemblance&&p.placement!=="adoption"){
      p.resemblance=familyFeatures(t,p);
      const source=t.people?.[p.parent!]?.identity??t.roster.find(h=>h.id===p.parent)?.identity;
      if(!p.parents&&p.resemblance&&p.identity&&!p.identity.legacy&&source)
        p.identity=inherit(p.identity,source);
    }
    updateCare(t,p);
    schoolDay(t,p);
    const {age,work} = details(t,p.life);
    if (age >= 13 && !p.apprentice) {
      p.apprentice = t.day;
      if (age < 18) {
        const words = p.name+" started work as an "+work+".";
        note(t,p.owner,words);
        news(t,words,"story");
      }
    }
    if (!p.application && eligible(t,p)) {
      p.application = t.day;
      const words = p.name+", "+age+", has asked about joining the guild. Looking for work → Next generation.";
      news(t,words,"story");
      note(t,p.owner,words);
    }
  }
}

function roots(t: TownState, p: Person): Roots {
  const sponsor = p.owner!;
  const family = t.families?.find(f => f.members.includes(sponsor));
  const name = family?.names?.[sponsor] ?? t.roster.find(h=>h.id===sponsor)?.name ?? "my sponsor";
  const relation = childRelation(p);
  const {work,home} = details(t,p.life!);
  const history = visits(t,sponsor).filter(v=>v.personId===p.id);
  const pageant = history.find(v => storyKey(v)==="pageant-tree" && !v.encore && !v.follow);
  const frame = history.find(v=>v.follow?.event==="frame");
  const graduation = history.find(v=>v.follow?.event==="graduation");
  const rescue = t.civilianLosses?.find(l=>l.person.id===p.id && l.rescued)?.rescued;
  const lines = [];
  if(p.school?.qualified)lines.push(courses[p.school.subject].memory);
  if(pageant?.outcome==="missed"||pageant?.returned)
    lines.push(pageantMemory(pageant.path??0,name,pageant.outcome==="missed",!!pageant.deferred));
  if(p.care?.some(e=>e.kind==="scholarship"))lines.push("The scholarship paid for my books.");
  if (graduation?.returned) lines.push(graduation.deferred
    ? "I kept a seat free until "+name+" got leave. We walked home with my certificate."
    : name+" was there when I got my certificate.");
  if (graduation?.outcome==="missed") lines.push("I saved "+name+" a seat at graduation. Work got in the way.");
  if (frame?.returned) lines.push(name+" helped me hang the certificate."+(frame.path?"":" We still blame the house for the angle."));
  if (frame?.outcome==="missed") lines.push("I hung it myself in the end. I had to borrow a hammer.");
  if(p.placement==="adoption")lines.push("We all signed the adoption book. I still have the pen.");
  else if(adopted(p))lines.push(name+" adopted me. We put both names in the book.");
  if (rescue) lines.push(rescue.by+" brought me home from the Diggings. I still remember the way out.");
  return { sponsor, name, relation,
    origin:p.name+", "+relation+" of "+name+", trained as a "+work+" at "+home?.address+".",
    memory:lines.join(" ") || "I know the sound of the shift bell. I want a place on the next watch." };
}

// Update the current account after a late ceremony or visit. The diary
// entry made at signing remains a snapshot of what they knew then.
export function rememberGraduation(t:TownState,visit?:Visit){
  if(!visit?.personId||!(visit.follow?.event==="graduation"||visit.follow?.event==="frame"))return;
  const p=t.people?.[visit.personId];
  if(!p?.joined)return;
  const graduate=t.roster.find(h=>h.id===p.id);
  if(graduate?.roots&&graduate.roots.sponsor===p.owner)graduate.roots.memory=roots(t,p).memory;
}

// A permanent invitation, with a stable application even after the daily refresh.
export function inviteAdult(ix: Index, town: TownState, id: string) {
  const p = town.people?.[id];
  if (!p || !eligible(town,p) || town.recruits.some(h=>h.id===id)) return town;
  const t = edit(town);
  const h = rollRecruit(ix,{id,name:p.name},createRng(hashText("grown/"+id+"/"+p.life!.born)));
  h.roots = roots(t,p);
  if(p.identity)h.identity={...p.identity};
  const features=p.resemblance??(!p.application?familyFeatures(t,p):undefined);
  if(features){
    t.people![id]!.resemblance={...features};
    h.roots.resemblance={...features};
    h.portraitVariant=features.variant;
  }
  const practice=training(p);
  if(practice)h.practice=practice;
  h.civilian = {...p.life!};
  const family = t.families?.find(f=>f.members.includes(p.owner!));
  if ((p.role==="daughter"||p.role==="son") && family) h.surname = family.home;
  h.backstory = ["gardener","dairy hand","beekeeper"].includes(p.life!.trade) ? "hunter" :
    p.life!.trade==="carter" ? "pilgrim" : "scholar";
  t.recruits.unshift(h);
  return t;
}

export function signAdult(t: TownState, h: Hero) {
  if (!h.roots) return;
  const p = t.people![h.id]!;
  p.joined = t.day;
  const {sponsor,name,memory} = h.roots;
  note(t,h.id,memory);
  note(t,sponsor,h.name+" signed the same roll I did.");
  news(t,h.name+" · "+memory,"story");
  const parent = t.roster.find(x=>x.id===sponsor);
  if (parent) note(t,h.id,"I can finally take a watch alongside "+name+".");
}

export function bequest(t: TownState,h: Hero) {
  const id = h.roots?.sponsor;
  if (!id || t.closed || t.camp || h.untrained || !readyAtHome(h,awaySet(t)) ||
      stillMissing(t,id) || t.roster.some(x=>x.id===id)) return;
  const retired = t.settlement?.retired.find(x=>x.hero.id===id);
  if (!retired && !t.memorial.some(m=>m.heroId===id && m.fate==="dead")) return;
  const record = t.records[id];
  if (!record || record.bequest?.heir) return;
  return retired?.hero.legacy?.relic ?? t.bodies.find(b=>b.hero.id===id)?.hero.legacy?.relic ??
    record.bequest?.relic;
}

export function inheritBrooch(town: TownState, id: string) {
  const heir = town.roster.find(h=>h.id===id);
  const relic = heir && bequest(town,heir);
  if (!heir?.roots || !relic) return town;
  const t = edit(town), source = heir.roots.sponsor;
  const h = t.roster.find(x=>x.id===id)!;
  h.inherited = {...relic};
  t.records[source]!.bequest = {relic:{...relic},heir:id,heirName:h.name,day:t.day};
  for (const x of [...t.bodies,...(t.settlement?.retired ?? [])])
    if (x.hero.id===source && x.hero.legacy) delete x.hero.legacy.relic;
  note(t,id,"I fastened "+heir.roots.name+"’s brooch to my coat. "+relic.name+".");
  note(t,source,h.name+" inherited "+relic.name+".");
  news(t,h.name+" inherited "+relic.name+".","story");
  return t;
}

export const lessonPrice=40;
export function lessonOptions(t:TownState,p:Person){
  const s=p.school;
  if(!s?.qualified||!eligible(t,p)||t.recruits.some(h=>h.id===p.id))return;
  const {skill}=courses[s.subject];
  const next=s.lesson?s.lesson.day+30:t.day;
  const away=awaySet(t);
  const pupils=t.roster.filter(h=>!h.untrained&&readyAtHome(h,away)&&!onTownDuty(t,h)&&(h.practice?.[skill]??0)<30);
  return {skill,next,pupils};
}

export function bookLesson(town:TownState,id:string,pupil:string){
  const p=town.people?.[id];
  const offer=p&&lessonOptions(town,p);
  if(!offer||offer.next>town.day||town.gold<lessonPrice||!offer.pupils.some(h=>h.id===pupil))return town;
  const t=edit(town);
  const teacher=t.people![id]!;
  const h=t.roster.find(h=>h.id===pupil)!;
  const log=h.practice??={};
  const {skill}=offer;
  log[skill]=Math.min(30,(log[skill]??0)+5);
  teacher.school!.lesson={day:t.day,pupil:h.name};
  book(t,"services",-lessonPrice);
  const line=teacher.name+" taught "+h.name+" a lesson in "+skill+" (+1).";
  note(t,h.id,line,false);
  if(teacher.owner!==h.id)note(t,teacher.owner!,line,false);
  news(t,line,"story");
  return t;
}
