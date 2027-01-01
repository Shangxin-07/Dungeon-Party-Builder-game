import {appealKinds,appealStory} from "./appealStories";
import {appealDetails,appealInterval,appealLimit,backers,labels,pledgeText,sceneKey,terms,type AppealRecord} from "./appeals";
import {LEDGER_DAYS,type TownState} from "./state";

const whole=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const words=(s:string)=>typeof s==="string"&&!!s.trim();

function validReply(t:TownState,a:AppealRecord){
  const {choice,plan:p}=a;
  if(!p||p.block!==undefined||typeof choice!=="string"||!Object.hasOwn(labels,choice))return false;
  const expected=terms(a.kind,a.day,choice);
  if(p.gold!==expected.gold||p.item!==expected.item||p.amount!==expected.amount||
    p.cost!==expected.cost||p.work!==expected.work||p.due!==expected.due||
    typeof p.remaining!=="string"||p.warning!==undefined&&!words(p.warning)||
    ![0,1].includes(p.trust)||![0,1].includes(p.reputation)||
    (choice!=="fund"&&p.trust)||(choice!=="share"&&p.reputation))return false;

  const story=appealStory(a.kind,a.index);
  if(a.outcome!==(p.due<=t.day?story.outcome[choice]:undefined))return false;
  if(!Array.isArray(a.voices)||a.voices.length>3)return false;
  const seen=new Set<string>(),speakers=new Set<string>();
  for(const v of a.voices){
    if(!v||!words(v.name)||!words(v.hero)||!Object.hasOwn(t.records,v.hero)||
      !words(v.alignment)||!Object.hasOwn(backers,v.alignment)||v.backs!==backers[v.alignment]||
      v.line!==story.lines[v.alignment]||seen.has(v.alignment)||speakers.has(v.hero))return false;
    speakers.add(v.hero);
    seen.add(v.alignment);
  }
  if(choice==="decline")return true;
  // The village can remember a different number of returns than the guild
  // retains replies. Cross-check the pledge while their records overlap.
  const history=t.localTies?.[a.id]?.history;
  if(!history?.length)return false;
  const h=history.find(h=>h.day===a.day&&!h.crew.length);
  if(!h)return history.at(-1)!.day>a.day;
  return h.kind===(choice==="fund"?"aidGrant":"aidGoods")&&h.text===pledgeText(a.title,choice,p.cost)&&
    h.trust-h.beforeTrust===p.trust&&h.reputation-h.beforeReputation===p.reputation;
}

export function validAppeals(t:TownState){
  const rows=t.appeals;
  const counts=appealKinds.map(k=>t.sceneCounts?.[sceneKey(k)]??0);
  if(!counts.every(whole))return false;
  const total=counts.reduce((a,b)=>a+b,0);
  if(!total)return rows===undefined&&!t.economy?.some(r=>r.sent)&&
    !Object.values(t.localTies??{}).some(tie=>tie.history.some(h=>!h.crew.length));
  const finish=t.afterStone?.finish;
  if(!finish||!Array.isArray(rows)||rows.length!==Math.min(total,appealLimit))return false;
  let latest=Math.floor((t.day-finish)/appealInterval)+1;
  const projects=new Map<string,number>();
  for(const a of rows){
    if(!a||!whole(a.period)||a.period>=latest||!whole(a.index)||!whole(a.day)||a.day>t.day)return false;
    const slot=a.period%appealKinds.length;
    const expected=appealDetails(t.regionSeed,finish,a.period,a.index);
    if(a.index!==counts[slot]!-1||a.index>Math.floor(a.period/appealKinds.length)||
      a.kind!==expected.kind||a.opened!==expected.opened||a.closes!==expected.closes||
      a.day<a.opened||a.day>=a.closes||a.id!==expected.id||a.contact!==expected.contact||
      a.village!==expected.village||a.title!==expected.title||a.request!==expected.request||
      !validReply(t,a))return false;
    counts[slot]=a.index;
    latest=a.period;
    if(a.outcome&&a.plan.work)projects.set(a.id,(projects.get(a.id)??0)+a.plan.work);
    if(a.plan.gold&&a.day>t.day-LEDGER_DAYS&&
      !t.ledger.some(l=>l.day===a.day&&l.kind==="relief"&&l.amount===-a.plan.gold))return false;
  }
  for(const [id,n] of projects)if((t.regionLife?.villages[id]?.player??0)<n)return false;
  return counts.every((n,i)=>n<=Math.ceil((latest-i)/appealKinds.length))&&
    (t.economy??[]).every(row=>(row.sent??0)===(rows.find(a=>a.day===row.day&&a.plan.item==="food")?.plan.amount??0));
}
