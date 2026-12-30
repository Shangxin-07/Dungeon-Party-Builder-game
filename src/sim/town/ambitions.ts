import {note} from "../chronicle";
import type {Hero} from "../hero";
import type {TownState} from "./state";
import {voice} from "./voice";

export const aims={
  home:{title:"A key of my own",target:60,unit:"gold paid",help:"With land open, pay 5 gold from savings per free evening at home. Keep at least 20 gold."},
  debt:{title:"Settle my back pay",target:0,unit:"gold recovered",help:"The guild pays outstanding expedition shares before retainers."},
  education:{title:"Night classes",target:8,unit:"lessons",help:"Study at a working Training Yard or Trade school on free evenings. The school gives two lessons."},
  business:{title:"Learn to run a shop",target:6,unit:"orders",help:"Complete household commissions in Accounts. Changing shops keeps the experience."},
  scholarship:{title:"Publish my field notes",target:5,unit:"research days",help:"Work on a real Library topic. A vacant desk or finished queue gives no credit."},
  retirement:{title:"A last descent",target:0,unit:"trips",help:"Review Retirement & service. The target can change. Taking a town post is optional."}
} as const;
export type Aim=keyof typeof aims;
type Progress={started:number;last:number;amount:number;done?:number;words?:string};
export type Ambitions={
  current?:Aim;
  goals:Partial<Record<Aim,Progress>>;
  changes:{day:number;goal:Aim;reason:string}[];
};

export function pursue(t:TownState,h:Hero,key:Aim,reason:string){
  const r=t.records[h.id]!;
  const a:Ambitions=r.ambitions??={goals:{},changes:[]};
  const goal=a.goals[key]??={started:t.day,last:t.day,amount:0};
  if(!goal.done&&a.current!==key&&(!h.owed||key==="debt")){
    a.current=key;
    a.changes=[{day:t.day,goal:key,reason},...a.changes].slice(0,8);
  }
  return goal;
}

export function finishAim(t:TownState,h:Hero,key:Aim,words:string){
  const a=t.records[h.id]!.ambitions!;
  const goal=a.goals[key]!;
  if(goal.done)return;
  goal.done=goal.last=t.day;
  goal.words=words;
  if(a.current===key)delete a.current;
  note(t,h.id,aims[key].title+" · "+words,key!=="debt");
}

// A second shortfall reopens the same account. Never count an unpaid promise.
export function backPay(t:TownState,h:Hero,paid:number){
  if(!t.records[h.id]||h.porter||h.untrained)return;
  const prior=t.records[h.id]!.ambitions?.goals.debt;
  if(prior?.done){delete prior.done;delete prior.words;}
  const goal=pursue(t,h,"debt","The guild still owed me a share of the haul.");
  goal.amount+=paid;
  goal.last=t.day;
  if(!h.owed)finishAim(t,h,"debt",voice(h,"We’re square. See to the others now.",
    "I counted it twice. We’re even.","Every bloody copper. Finally."));
}

export function workingAim(t:TownState,h:Hero,key:"business"|"scholarship",reason:string){
  const r=t.records[h.id];
  if(!r||h.porter||h.untrained||r.ambitions?.goals[key]?.done)return;
  const goal=pursue(t,h,key,reason);
  if(goal.amount&&goal.last===t.day)return;
  goal.last=t.day;
  goal.amount++;
  if(goal.amount===aims[key].target)finishAim(t,h,key,key==="business"?
    voice(h,"I can keep the shop open when the owner needs a day off.","The till came out right. Even the odd half of a split order.","I know exactly where the profit goes. Next time I’m negotiating.") :
    voice(h,"The new hands have a copy each. I drew the dangerous parts twice.","The Library filed my notes under my own name.","They shelved my notes above the bastard who said I couldn’t write."));
}

export function validAmbitions(t:TownState){
  const date=(d:number)=>Number.isSafeInteger(d)&&d>=1&&d<=t.day;
  const known=(k:string):k is Aim=>typeof k==="string"&&Object.hasOwn(aims,k);
  return Object.values(t.records??{}).every(r=>{
    const a=r.ambitions;
    if(a===undefined)return true;
    if(!a||!a.goals||typeof a.goals!=="object"||Array.isArray(a.goals)||!Array.isArray(a.changes)||a.changes.length>8)return false;
    if(a.current!==undefined&&(!known(a.current)||!a.goals[a.current]||a.goals[a.current]?.done))return false;
    return a.changes.every(c=>c&&known(c.goal)&&a.goals[c.goal]&&date(c.day)&&typeof c.reason==="string")&&
      Object.entries(a.goals).every(([k,g])=>{
        if(!known(k)||!g||!date(g.started)||!date(g.last)||g.last<g.started||!Number.isSafeInteger(g.amount)||g.amount<0)return false;
        const cap=aims[k].target;
        if(cap&&(g.amount>cap||(g.amount===cap)!==(g.done!==undefined)))return false;
        if(k==="home"&&g.amount%5!==0)return false;
        return g.done===undefined?g.words===undefined:g.done===g.last&&typeof g.words==="string";
      });
  });
}
