import {atOdds} from "./bondHistory";
import {credit} from "./settlement";
import type {Index} from "../library";
import type {Hero} from "../hero";
import {temperament} from "../temperament";
import {nudgeMorale} from "../morale";
import {book,edit,news} from "./internal";
import {awaySet,maxHp,readyAtHome} from "./read";
import {opinion,rememberMaster} from "./loyalty";
import type {TownState} from "./state";
import {voice} from "./voice";

export type Leadership={
  score:number;
  history:{day:number;delta:number;text:string}[];
  bargain?:string;
  projects?:string[];
};
function ledger(t:TownState):Leadership{
  return t.leadership??={score:0,history:[]};
}
export function wordSpreads(t:TownState,id:string,delta:number,text:string,participants:string[]=[]){
  const s=ledger(t),before=s.score;
  s.score=Math.min(10,Math.max(-10,before+delta));
  const who=t.roster.find(h=>h.id===id);
  const witness=t.roster.find(h=>h.id!==id&&!participants.includes(h.id)&&!awaySet(t).has(h.id)&&
    t.companions.bonds[h.id]?.some(b=>b.id===id&&(b.relationship==="friends"||b.relationship==="mentor"||b.relationship==="student")));
  if(witness&&delta<0&&opinion(t,witness.id).score>=3&&opinion(t,witness.id).defended!==t.day){
    const m=opinion(t,witness.id);
    m.defended=t.day;
    m.heard={day:t.day,title:"I spoke up for you",words:"I told them how you looked after me. I hope you’ll do the same for "+(who?.name??"my friend")+"."};
    text+=" · "+witness.name+" defended you instead of losing trust";
    news(t,witness.name+" defended you at supper. "+m.heard.words,"story");
  }else if(witness){
    rememberMaster(t,witness.id,Math.sign(delta),"Heard about "+(who?.name??"a friend")+" · "+text);
    text+=" · "+witness.name+" heard about it ("+(delta>0?"+1":"−1")+" trust)";
  }
  s.history=[{day:t.day,text,delta:s.score-before},...s.history].slice(0,24);
}
// The same standing that colours first impressions also changes the signing
// fee. Only trained recruits demand danger money. A guest keeps the family deal.
export function recruitTerms(t:TownState,h:Hero){
  const score=t.camp?0:t.leadership?.score??0;
  const trust=Math.abs(score)>=2?Math.sign(score):0;
  const fixed=t.freeHires>0||t.evenings?.visitor?.hero.id===h.id;
  const feeDelta=!trust||fixed||(score<0&&h.untrained)?0:-score;
  return {score,trust,feeDelta};
}

export function firstImpression(ix:Index,t:TownState,h:Hero){
  if(t.camp||!t.leadership)return;
  const s=t.leadership;
  const {trust}=recruitTerms(t,h);
  if(trust)rememberMaster(t,h.id,trust,"Your reputation preceded you");
  if(s.projects?.length)nudgeMorale(ix,h,Math.min(4,s.projects.length),"Heard of the guild’s good works",t.day);
}
export function projectTerms(key:string){
  const gold=key==="pay"?40:key==="debt"?25:0;
  const morale=gold?10:key==="steps"||key==="grave"?9:8;
  const [item,amount]:[string,number]=key==="ink"||key==="coast"?["spider-silk",2]:
    key==="badge"||key==="tally"?["iron-ore",3]:
    key==="shrine"||key==="grave"?["grave-ash",2]:["timber",3];
  return {gold,morale,item,amount};
}
export function project(t:TownState,h:Hero,key:string,title:string){
  const s=ledger(t);
  if(s.projects?.includes(key))return;
  (s.projects??=[]).push(key);
  const {item,amount}=projectTerms(key);
  t.materials[item]=(t.materials[item]??0)+amount;
  wordSpreads(t,h.id,2,h.name+" · "+title);
  const ending:Record<string,string>={
    steps:"The children learnt to ring the bell for breakfast. Twice, if they wanted seconds.",
    bell:"A frayed rope snapped this morning. The spare held.",
    farm:"A line of green has broken through the frost.",
    kin:"The last bowl went to a child who came back for a second helping.",
    debt:"The bailiff came to collect. Every door showed him a paid writ.",
    grave:"Families can visit after the late shift now.",
    shrine:"A traveller laid the first stone of a second cairn.",
    ink:"A lost crew followed the new arrows home.",
    pay:"The last survivor counted out a full wage for the first time in years.",
    coast:"The last patient walked the last mile without help.",
    tally:"The first shift up left seven lamps burning in thanks.",
    badge:"The regiment read every missing name at morning muster."
  };
  news(t,title+" · "+(ending[key]??"")+" Neighbours donated "+amount+" "+item.replaceAll("-"," ")+". New hires gain 1 starting morale per good work, up to 4.","story");
}

export function objection(ix:Index,t:TownState){
  if(t.camp||t.orders.mission||t.party.length!==1)return;
  const h=t.roster.find(x=>x.id===t.party[0]);
  if(!h||h.condition!=="ok"||h.injuries.length||awaySet(t).has(h.id))return;
  const alone=h.pack.every(id=>!ix.item(id).tags.includes("heal"));
  const hurt=h.hp<maxHp(ix,h);
  if(!alone||(!hurt&&t.orders.retreat.kind!=="never"))return;
  const b=t.companions.bonds[h.id]?.filter(b=>!atOdds(b)&&(b.rescues||b.revived||b.relationship||b.returns>=3))
    .filter(b=>t.roster.some(x=>x.id===b.id&&readyAtHome(x,awaySet(t))))
    .sort((a,b)=>Number(b.relationship==="mentor")-Number(a.relationship==="mentor")||b.rescues-a.rescues||b.returns-a.returns)[0];
  const hard=hurt&&(t.orders.retreat.kind==="never"||h.hp*2<maxHp(ix,h)||opinion(t,h.id).score<0);
  const price=10+5*h.level+(temperament(h).name==="Cautious"?5:0);
  const key=JSON.stringify([t.day,h.id,h.hp,t.orders.targetFloor,t.orders.retreat,t.orders.clearPercent,price]);
  const agreed=!hard&&t.leadership?.bargain===key&&t.gold>=price;
  const quote=hard?(h.alignment==="evil"?"Find another fool.":"I’m hurt. I won’t go alone like this."):
    voice(h,"I’d rather have company. Can we make this safer?","I want danger pay for this one.","No medicine? Pay for the risk.");
  const support=b?b.name+" · "+(b.relationship==="mentor"?"My apprentice needs cover.":b.rescues?"I’ve already dragged "+h.name+" out once.":"Send me with "+h.name+".")+" ":"";
  return {h,ally:b,hard,price,key,agreed,support,quote,reason:h.name+(hard?" refuses. ":" wants danger pay. ")+"Add a companion or pack healing supplies."};
}
export function bargain(ix:Index,t:TownState){
  const r=objection(ix,t);
  if(!r||r.hard||r.agreed||t.gold<r.price)return t;
  const u=edit(t);
  ledger(u).bargain=r.key;
  return u;
}
export function sendOff(ix:Index,t:TownState){
  const r=objection(ix,t);
  if(r?.agreed){
    book(t,"bought",-r.price,"personal");
    credit(t,r.h,r.price);
    news(t,r.h.name+" received "+r.price+" gold in danger pay.","story");
  }
  if(t.leadership)delete t.leadership.bargain;
  if(t.orders.mission)return;
  for(const id of t.party){
    const h=t.roster.find(x=>x.id===id)!;
    const rival=t.companions.bonds[id]?.find(b=>b.relationship==="rivals"&&t.party.includes(b.id));
    if(rival&&h.morale<70)nudgeMorale(ix,h,1,"Determined to outdo "+rival.name,t.day);
  }
}
