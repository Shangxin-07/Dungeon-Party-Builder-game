import {it,expect} from "vitest";
import {library,heroNames} from "../content";
import {autoStart,newTown,setFolkJob} from "./town";
import {indexLibrary} from "./library";
import {betray,consequence,opinion,rememberMaster} from "./town/loyalty";
import {gestures,kindness} from "./town/kindness";
import {negotiateTime,checkPromises,type Request} from "./town/companions";
import {wordSpreads} from "./town/leadership";
import {exportSave,importSave} from "./save";
import {residentDay} from "./town/residents";

const ix=indexLibrary(library);
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=500;
  return t;
}
it("remembers the old wound through five gestures and a save",()=>{
  let t=guild();
  const id=t.roster[0]!.id;
  betray(t,id,"promise",5,"Broken word").breaches++;
  for(const g of gestures){
    t=kindness(ix,t,id,g.key);
    expect(kindness(ix,t,id,"letter")).toBe(t);
    t.day++;
  }
  t=importSave(ix,exportSave(t,new Date()));
  const m=opinion(t,id);
  expect(m.score).toBe(0);
  expect(m.minimum).toBe(-5);
  expect(kindness(ix,t,id,"letter")).toBe(t);
  expect(consequence(m,"orders",3)).toBe(-3);
  expect(betray(t,id,"promise",5,"Again").score).toBe(-10);
  expect(m.history[0]?.amount).toBe(-10);
  expect(m.history[0]?.reason).toContain("from day");
  expect(m.history.at(-1)?.reason).toBe("Broken word");
});
it("distinguishes related and exceptional betrayals",()=>{
  const t=guild(),id=t.roster[0]!.id;
  const m=betray(t,id,"orders",4,"Last stand");
  rememberMaster(t,id,4,"Recovery");
  expect(consequence(m,"resurrection",5)).toBe(-7);
  expect(consequence(m,"loss",10)).toBe(-14);
});
it("lets a friend bargain once and follow through on a joint warning",()=>{
  let t=guild();
  const [a,b]=t.roster;
  const q:Request={id:"p",who:a!.id,friend:b!.id,name:b!.name,day:t.day,reason:"promise",state:"apart",deadline:t.day+1,advocate:b!.name,joint:true,mayLeave:true};
  t.companions.requests=[q];
  expect(kindness(ix,t,a!.id,"letter")).toBe(t);
  t=negotiateTime(t,"p");
  expect(t.gold).toBe(480);
  expect(t.companions.requests[0]!.deadline).toBe(t.day+3);
  expect(negotiateTime(t,"p")).toBe(t);
  const previous=structuredClone(t);
  t.day+=4;
  const gone:string[]=[];
  checkPromises(t,previous,h=>gone.push(h.id));
  expect(gone).toEqual([a!.id,b!.id]);
});
it("loyal friends defend the master once per day",()=>{
  const t=guild(),[a,b]=t.roster;
  t.companions.bonds[b!.id]=[{id:a!.id,name:a!.name,returns:5,last:t.day,rescues:0,floor:1,relationship:"friends"}];
  const m=rememberMaster(t,b!.id,3,"Kindness");
  wordSpreads(t,a!.id,-1,"First");
  expect(m.score).toBe(3);
  wordSpreads(t,a!.id,-1,"Second");
  expect(m.score).toBe(2);
});
it("lets working neighbours complete one cart together",()=>{
  let t=guild();
  t.folk.count=2;
  t=setFolkJob(ix,t,"post:salvage",1);
  t=setFolkJob(ix,t,"post:lookout",1);
  const before=t.materials.timber??0;
  for(let i=0;i<4;i++){t.day++;residentDay(ix,t);}
  expect(t.folk.residents?.map(r=>r.shared)).toEqual([4,4]);
  expect(t.materials.timber).toBe(before+1);
});
