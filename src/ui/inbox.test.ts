import { answerLetter, defer } from "../sim/town/leave";
import { answer } from "../sim/town/companions";
import { expect,it } from "vitest";
import { heroNames } from "../content";
import { autoStart,newTown } from "../sim/town";
import { investigateReturn,respond } from "../sim/town/investigations";
import { exportSave,importSave } from "../sim/save";
import { ix } from "./game";
import { deadline, ledgerFor, note, type Speech } from "./tutorial/conversations";
import { history, mailLine, mailbox, preserveMail } from "./tutorial/mail";

const guild=()=>autoStart(ix,newTown(ix,heroNames,4));
const story:Speech={id:"letter",title:"Winter wheat",priority:"story",text:"I saved a little for us."};

it("counts a changing request once and keeps unread stories separate",()=>{
  const t=guild();
  const hero=t.roster[0]!;
  const leave={id:hero.id,kind:"friend" as const,due:t.day,next:t.day,later:0};
  const request:Speech={...story,id:"ask",hero,leave,priority:"request"};
  const queue=[story,request,{...request,id:"last",priority:"urgent" as const}];
  const box=mailbox(ix,t,queue);
  expect(box.tasks.map(d=>d.m.id)).toEqual(["last"]);
  expect(deadline(t.day,box.tasks[0]!)).toBe("Due today");
  expect(box.unread).toEqual([story]);
  t.advisor=note(ledgerFor(t),{...story,name:"Mira",day:t.day});
  expect(mailbox(ix,t,queue).unread).toEqual([]);
  expect(mailbox(ix,t,queue).tasks).toHaveLength(1);
});

it("removes paused decisions from the live total and restores the deadline after repairs",()=>{
  const t=guild();
  t.evenings={log:[],last:t.day,recent:[],speakers:[],pending:{
    day:t.day,kind:"library",who:t.roster[0]!.id,roll:50,title:"An old book",text:"Read?",choices:["Bind it"]}};
  t.buildings.library=1;
  const queue=[{...story,evening:true}];
  t.damaged=["library"];
  const box=mailbox(ix,t,queue);
  expect(box.tasks).toHaveLength(0);
  expect(box.unread).toHaveLength(0);
  expect(deadline(t.day,box.paused[0]!)).toContain("repair");
  t.damaged=[];
  expect(mailbox(ix,t,queue).tasks[0]?.due).toBeGreaterThan(t.day);
});

it("archives an investigation answered elsewhere, leaving the other floor actionable",()=>{
  const t=guild(),hero=t.roster[0]!;
  investigateReturn(t,hero,new Set([1,2]));
  const first=mailbox(ix,t).tasks.find(d=>d.m.investigation?.floor===1)!;
  const result=preserveMail(ix,t,respond(t,1,hero.id,"accept"));
  const saved=importSave(ix,exportSave(result,new Date(0)));
  const book=ledgerFor(saved);
  expect(book.journal).toEqual([]);
  expect(history(book)).toContainEqual({day:t.day,id:first.m.id,name:hero.name,title:first.m.title,text:first.m.text});
  expect(mailbox(ix,saved).tasks.flatMap(d=>d.m.investigation?.floor??[])).toEqual([2]);
  expect(history(ledgerFor(t))).toEqual([]);
});

it("keeps read and archived copies together and supports saves without a ledger",()=>{
  const t=guild();
  delete t.advisor;
  const line={id:"one",title:"Note",name:"Mira",day:1,text:"Hello"};
  expect(history({...note(ledgerFor(t),line),archive:[line]})).toEqual([line]);
  expect(history(ledgerFor(t))).toEqual([]);
});

it("archives a deferred leave without implying that leave was granted",()=>{
  const t=guild(),h=t.roster[0]!;
  t.personal={away:[],next:99,serial:0,visits:{},bereaved:{},events:[],care:0,
    need:{id:h.id,kind:"friend",scene:0,next:t.day,due:t.day+2,later:0}};
  const updated=preserveMail(ix,t,defer(t,h.id));
  expect(mailbox(ix,updated).tasks.some(d=>d.m.leave)).toBe(false);
  const saved=importSave(ix,exportSave(updated,new Date(0)));
  expect(history(ledgerFor(saved)).find(l=>l.id.startsWith("leave-"))).toMatchObject({
    senderId:h.id,reply:"Asked to wait until day "+(t.day+1)
  });
  expect(mailbox(ix,{...saved,day:t.day+1}).tasks.find(d=>d.m.leave)?.m.hero?.id).toBe(h.id);
  const expired=preserveMail(ix,t,{...t,day:t.day+3,personal:{...t.personal,need:undefined}});
  expect(history(ledgerFor(expired)).find(l=>l.id.startsWith("leave-"))?.reply).toBeUndefined();
});

it("keeps the original postcard and a single reply with no hero snapshot",()=>{
  for(const invite of [true,false]){
    const t=guild(),hero=t.roster.pop()!;
    t.party=t.party.filter(id=>id!==hero.id);
    t.companions.exits=[{hero,day:t.day,reason:"Trust",gear:[],affected:[],trips:2,words:"Goodbye",letter:"return"}];
    const card=mailbox(ix,t).tasks.find(d=>d.m.letter)!.m;
    t.advisor=note(ledgerFor(t),mailLine(t,card));
    const result=preserveMail(ix,t,answerLetter(ix,t,hero.id,t.day,invite));
    const letters=history(ledgerFor(result)).filter(l=>l.id===card.id);
    expect(letters).toEqual([{day:t.day,id:card.id,name:hero.name,senderId:hero.id,
      title:card.title,text:card.text,reply:invite?"Welcomed back":"Filed"}]);
  }
});

it("records the companion's name and actual decision on the request",()=>{
  const t=guild(),[a,b]=t.roster;
  t.companions.requests=[{id:"pair",who:a!.id,friend:b!.id,name:b!.name,day:t.day,reason:"friends",state:"open"}];
  const next=preserveMail(ix,t,answer(t,"pair","accepted"));
  expect(history(ledgerFor(next)).find(l=>l.id==="pair")?.reply).toContain("Promised · "+b!.name);
});
