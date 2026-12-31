import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {history,mailbox,preserveMail} from "../ui/tutorial/mail";
import {ledgerFor} from "../ui/tutorial/conversations";
import {exportSave,importSave} from "./save";
import {autoStart,newTown,rest,type TownState} from "./town";
import {quit,quitters} from "./town/days";
import {answerLetter,leaveDay,letterWords} from "./town/leave";
import {opinion,rememberMaster} from "./town/loyalty";
import {wordSpreads} from "./town/leadership";
import {rosterSize} from "./town/read";
import {returnBlock} from "./town/rivalService";
import {regionV1} from "./town/region";
import {roadNetwork} from "./town/roads";
import {villages} from "./town/villages";
import {regionalGuilds,guildActivity} from "./town/regionalGuilds";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
const first=(t:TownState)=>t.companions.exits![0]!;
const tick=(t:TownState)=>leaveDay(ix,t,h=>quit(ix,t,h));
function guild(score=-2){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.leadership={score,history:[]};
  t.gold=1500;
  Object.assign(t.buildings,{gate:4,palisade:5});
  return t;
}

it("files the first postcard, travels with a named crew and returns once with the same history",()=>{
  let t=guild();
  const h=t.roster[0]!,friend=t.roster[1]!;
  h.motivation="knowledge";
  h.pack=["bandages"];
  t.records[h.id]!.trips=6;
  t.companions.bonds[friend.id]=[{id:h.id,name:h.name,returns:5,last:1,floor:2,rescues:1}];
  rememberMaster(t,h.id,-4,"You broke your promise");
  quit(ix,t,h);
  const advance=()=>{t=reload(preserveMail(ix,t,rest(ix,t,heroNames)));};
  while(t.day<7)advance();
  expect(first(t).letter).toBeUndefined();
  advance();
  const {day,banner:b}=first(t);
  expect(b).toMatchObject({id:"research",name:"The Ink Society",joined:8,left:17,back:30,reason:"reputation"});
  expect(b?.report).toBeUndefined();
  const post=mailbox(ix,t).tasks.find(d=>d.m.letter)!.m;
  expect(post.text).toContain("Ivo Reed");
  expect(answerLetter(ix,t,h.id,day,true)).toBe(t);
  t=reload(preserveMail(ix,t,answerLetter(ix,t,h.id,day,false)));
  expect(first(t).letter).toBe("filed");
  while(t.day<b!.back-1)advance();
  expect(mailbox(ix,t).tasks.some(d=>d.m.letter)).toBe(false);
  expect(first(t).banner?.report).toBeUndefined();
  advance();
  const visit=mailbox(ix,t).tasks.find(d=>d.m.letter)!.m;
  expect(visit.id).not.toBe(post.id);
  expect(visit.text).toContain(friend.name);
  const r=regionV1(t.regionSeed);
  const g=regionalGuilds(t.regionSeed,villages(r)).find(g=>g.id===b!.id)!;
  const job=guildActivity(g,roadNetwork(r),r.sites,t.day).reports[0]!;
  expect(visit.text).toContain(job.target.name);
  expect(visit.text).toContain(job.text);
  expect(returnBlock(ix,t,first(t))).toMatch(/Reputation/);
  expect(answerLetter(ix,t,h.id,day,true)).toBe(t);
  wordSpreads(t,friend.id,2,"Completed a community project");
  const old=reload(t);
  const u=reload(preserveMail(ix,t,answerLetter(ix,t,h.id,day,true)));
  const veteran=u.roster.find(x=>x.id===h.id)!;
  expect(veteran).toEqual({...h,pack:[],morale:Math.max(40,h.morale)});
  expect(u.stash).toEqual(old.stash);
  expect(u.gold).toBe(old.gold);
  expect(u.families).toEqual(old.families);
  expect(u.companions.bonds).toEqual(old.companions.bonds);
  expect(opinion(u,h.id)).toEqual(opinion(old,h.id));
  expect(u.records[h.id]!.trips).toBe(6);
  expect(u.records[h.id]!.diary?.filter(d=>d.words.includes(g.name))).toHaveLength(3);
  expect(answerLetter(ix,u,h.id,day,true)).toBe(u);
  const letters=history(ledgerFor(u)).filter(l=>l.id===post.id||l.id===visit.id);
  expect(letters).toMatchObject([{text:visit.text,reply:"Welcomed back"},{text:post.text,reply:"Filed"}]);
});

it.each([["comrades","rescue"],["gold","profit"],["knowledge","research"]])("matches %s to a rival hall even with good public standing if trust broke",(m,id)=>{
  const t=guild(4),h=t.roster[0]!;
  h.motivation=m!;
  rememberMaster(t,h.id,-3,"Let me down");
  quit(ix,t,h);
  t.day+=7;tick(t);
  const card=first(t);
  expect(card.banner).toMatchObject({id,reason:"trust"});
  t.day=card.banner!.back;tick(t);
  const full=reload(t);
  while(full.roster.length<rosterSize(ix,full))full.roster.push(full.roster[0]!);
  expect(answerLetter(ix,full,h.id,card.day,true)).toBe(full);
  const declined=answerLetter(ix,t,h.id,card.day,false);
  declined.day+=10;tick(declined);
  expect(first(declined).letter).toBe("closed");
  expect(answerLetter(ix,declined,h.id,card.day,true)).toBe(declined);
});

it("restarts an expired notice without forgiving the betrayal or reusing an old invitation",()=>{
  const t=guild(0),h=t.roster[0]!;
  rememberMaster(t,h.id,-16,"Didn’t come back for me").leavingOn=t.day;
  expect(quitters(ix,t)).toEqual([h.name]);
  t.day+=7;tick(t);
  const card=first(t);
  t.day=card.banner!.back;tick(t);
  const u=reload(answerLetter(ix,t,h.id,card.day,true));
  expect(opinion(u,h.id)).toMatchObject({score:-16,leavingOn:u.day+14});
  u.day++;
  expect(quitters(ix,u)).toEqual([]);
  u.day+=13;
  expect(quitters(ix,u)).toEqual([h.name]);
  expect(answerLetter(ix,u,h.id,card.day,true)).toBe(u);
});

it("upgrades a v70 rival postcard without rewriting it or reopening a closed letter",()=>{
  const raw=readFileSync(new URL("./fixtures/saves/v70.json",import.meta.url),"utf8");
  const legacy=JSON.parse(raw);
  const t=importSave(ix,raw);
  expect(letterWords(first(t))).toBe(letterWords(first(legacy.town)));
  expect(first(t).banner?.reason).toBe("legacy");
  const mid=reload(t);
  mid.day=first(mid).banner!.back;tick(mid);
  expect(first(reload(mid)).letter).toBe("return");
  first(legacy.town).letter="closed";
  const closed=importSave(ix,JSON.stringify(legacy));
  closed.day+=40;tick(closed);
  expect(first(closed).banner).toBeUndefined();
  expect(first(closed).letter).toBe("closed");
});

it("rejects corrupt tours and invalid gear on a returning hero",()=>{
  const t=guild(),h=t.roster[0]!;
  quit(ix,t,h);
  t.day+=7;tick(t);
  for(const patch of [{id:"none"},{back:t.day},{back:first(t).banner!.back-1},{report:"Too soon"}]){
    const broken=structuredClone(t);
    Object.assign(first(broken).banner!,patch);
    expect(()=>reload(broken)).toThrow(/rival guild/);
  }
  first(t).hero.equipment.weapon="unknown-weapon";
  expect(()=>reload(t)).toThrow(/unknown-weapon/);
});

it("keeps the culture route, ordinary returns and final family departures distinct",()=>{
  const t=guild(0);
  const [firstHero,secondHero,thirdHero]=t.roster;
  quit(ix,t,firstHero!);
  t.day+=7;tick(t);
  expect(first(t)).toMatchObject({letter:"return"});
  expect(first(t).banner).toBeUndefined();
  t.personal!.care=-3;
  quit(ix,t,secondHero!);
  quit(ix,t,thirdHero!);
  const cards=t.companions.exits!;
  cards[2]!.letter="closed";
  cards[2]!.reason="Stayed with family after leaving without notice";
  t.day+=7;tick(t);
  expect(cards[1]!.banner?.reason).toBe("culture");
  expect(cards[2]!.banner).toBeUndefined();
  expect(cards[2]!.letter).toBe("closed");
});

it("does not drop the oldest outstanding invitation when later resignations fill the log",()=>{
  const t=guild(0);
  quit(ix,t,t.roster[0]!);
  t.day+=7;tick(t);
  const veteran=first(t);
  for(let i=0;i<17;i++){
    const h={...t.roster[0]!,id:"extra"+i};
    t.roster.push(h);
    quit(ix,t,h);
    t.companions.exits!.at(-1)!.letter="closed";
  }
  const copy=reload(t);
  expect(first(copy).hero.id).toBe(veteran.hero.id);
  const restored=answerLetter(ix,copy,veteran.hero.id,veteran.day,true);
  expect(restored.roster.at(-1)?.id).toBe(veteran.hero.id);
});
