import {draw} from "./town/episodes";
import {it,expect} from "vitest";
import {heroNames,library} from "../content";
import {campaignNames} from "../content/names";
import {indexLibrary} from "./library";
import {createRng} from "./rng";
import {autoStart,newTown,type TownState} from "./town";
import {exportSave,importSave} from "./save";
import {clerkName} from "./town/clerk";
import {pickName} from "./town/start";
import {choices,chosen} from "./town/routes";
import {tales,decideStory,storyReturn,personalDay,chapterChoice,nextFloor,type Thread} from "./town/stories";
import {mournFriend} from "./town/care";
import {mourning} from "./town/mood";
import {newBody,resurrect} from "./town/bodies";
import {passOn,retire,retireAt} from "./town/settlement";
import {passedOver,opinion} from "./town/loyalty";
import {eveningDay,chooseEvening} from "./town/evenings";
import {investigateReturn,respond} from "./town/investigations";
import {episodes} from "./town/episodes";
import {approach,pursuits} from "./town/threads";

const ix=indexLibrary(library);
const guild=()=>autoStart(ix,newTown(ix,heroNames,4));
const copy=(t:TownState)=>importSave(ix,exportSave(t,new Date()));
function offer(t:TownState,key:Thread["key"]){
  const h=t.roster[0]!;
  t.stories={threads:[{who:h.id,name:h.name,key,stage:"offer"}]};
  return h;
}
it("reserves all four clerks even in an exhausted name pool",()=>{
  expect(new Set(campaignNames).size).toBe(campaignNames.length);
  expect(campaignNames.length-heroNames.length).toBeGreaterThanOrEqual(274);
  for(let seed=0;seed<4;seed++){
    const name=clerkName(seed),t=newTown(ix,[name],seed);
    expect(t.recruits.some(h=>h.name===name)).toBe(false);
    expect(pickName(t,[name],createRng(4))).not.toBe(name);
  }
});
it.each(Object.keys(tales) as Thread["key"][])("%s has fifteen distinct approaches through the second chapter",key=>{
  const actions=new Set<string>(),finds=new Set<string>();
  const base=guild(),h=offer(base,key);
  for(const alignment of ["good","neutral","evil"]){
    h.alignment=alignment;
    const paths=choices(key,h);
    expect(paths).toHaveLength(5);
    for(const [i,path] of paths.entries()){
      actions.add(path.action);
      finds.add(path.discovery);
      let t=decideStory(ix,base,h.id,"accept",i);
      const thread=()=>t.stories!.threads[0]!;
      expect(chosen(t,thread())).toEqual(path);
      expect(decideStory(ix,t,h.id,"accept",0)).toBe(t);
      storyReturn(t,[h],tales[key].floor);
      expect(thread().stage).toBe("found");
      t=decideStory(ix,t,h.id,i%2?"share":"keep");
      t.day+=3;
      personalDay(ix,t,new Set());
      expect(thread().reply?.text).toContain(path.reply);
      t=chapterChoice(ix,t,h.id,"follow");
      storyReturn(t,[h],nextFloor(thread()));
      t=chapterChoice(ix,t,h.id,i%2?"keep":"give");
      expect(thread().chapter).toBe("closed");
      expect(chapterChoice(ix,t,h.id,"give")).toBe(t);
    }
  }
  expect(actions.size).toBe(15);
  expect(finds.size).toBe(15);
  expect(decideStory(ix,base,h.id,"accept",5)).toBe(base);
});
it("keeps a retired hero’s approach through succession and a save",()=>{
  const base=guild(),h=offer(base,"badge");
  h.alignment="evil";
  const t=decideStory(ix,base,h.id,"accept",3);
  const retired=t.roster.shift()!,heir=t.roster[0]!;
  heir.alignment="good";
  t.party=t.party.filter(id=>id!==h.id);
  t.settlement={wallets:{},called:[],visits:0,retired:[{hero:retired,role:"Advisor",day:t.day}]};
  const u=copy(passOn(t,h.id,heir.id)),q=u.stories!.threads[0]!;
  expect(chosen(u,q)).toEqual(choices("badge",h)[3]);
  storyReturn(u,[heir],3);
  expect(q.stage).toBe("found");
});
it("pauses a discovery through death and restores it at the Temple without erasing the diary",()=>{
  const base=guild(),h=offer(base,"kin");
  const t=decideStory(ix,base,h.id,"accept",4);
  storyReturn(t,[h],2);
  const dead=t.roster.shift()!,friend=t.roster[0]!;
  dead.condition="dead";
  dead.hp=0;
  t.party=t.party.filter(id=>id!==h.id);
  t.companions.bonds[friend.id]=[{id:h.id,name:h.name,returns:4,rescues:0,last:t.day,floor:2}];
  t.memorial.push({heroId:h.id,day:t.day,floor:2,fate:"dead",record:t.records[h.id]!,name:h.name,classId:h.classId});
  const body=newBody(t,dead,t.day,2);
  t.bodies.push(body);
  mournFriend(t,h.id,h.name);
  personalDay(ix,t,new Set());
  expect(mourning(t,friend)).toBe(h.name);
  expect(t.stories!.threads[0]!.stage).toBe("left");
  expect(pickName(t,[h.name],createRng(1))).not.toBe(h.name);
  t.buildings.temple=1;
  t.gold=5000;
  t.materials["bone-dust"]=50;
  const u=copy(resurrect(ix,t,body.id));
  expect(u.stories!.threads[0]!.stage).toBe("found");
  expect(mourning(u,u.roster.find(x=>x.id===friend.id)!)).toBeUndefined();
  expect(u.records[friend.id]!.diary?.some(e=>e.words.includes("leave room"))).toBe(true);
});
it("remembers an earlier sale and the investigator’s disagreement",()=>{
  const t=guild(),h=t.roster[0]!;
  h.alignment="good";
  investigateReturn(t,h,new Set([1]));
  const u=respond(t,1,h.id,"accept");
  investigateReturn(u,u.roster[0]!,new Set([1]));
  const v=respond(u,1,h.id,"sell");
  investigateReturn(v,v.roster[0]!,new Set([2]));
  expect(v.investigations![1]!.history[0]).toContain("went to the collector. We disagreed");
});
it("counts work at home and rotates all fifteen automatic approaches",()=>{
  const t=guild(),h=t.roster[0]!;
  t.posts.watch=[h.id];
  for(let n=0;n<6;n++)passedOver(t,h);
  expect(opinion(t,h.id).score).toBe(0);
  const paths=new Set<string>();
  for(const alignment of ["good","neutral","evil"]){
    h.alignment=alignment;
    for(let i=0;i<5;i++)paths.add(pursuits[approach(t,h,"test")]![2]);
  }
  expect(paths.size).toBe(15);
  for(const pool of Object.values(episodes))expect(pool.length).toBeGreaterThanOrEqual(5);
});
it("the ledger can supply bandages and cannot be claimed twice",()=>{
  const t=guild();
  t.buildings.library=1;
  t.records[t.roster[0]!.id]!.trips=1;
  for(let i=0;i<5;i++){
    t.sceneCounts={book:i,"shelf-0":i};
    if(draw(structuredClone(t),"shelf-0",5)===3)break;
  }
  eveningDay(ix,t,heroNames);
  expect(t.evenings?.pending?.volume).toBe(3);
  const u=chooseEvening(ix,t,t.day,0);
  expect(u.stash.length).toBe(t.stash.length+2);
  expect(chooseEvening(ix,u,t.day,0)).toBe(u);
});

it("recalls a day 66 decision on days 141 and 260 through two reloads",()=>{
  let t=guild();
  const h=t.roster[0]!;
  h.alignment="good";
  t.day=66;
  investigateReturn(t,h,new Set([1]));
  t=respond(t,1,h.id,"accept");
  investigateReturn(t,t.roster[0]!,new Set([1]));
  t=respond(t,1,h.id,"sell");
  for(const [day,floor] of [[141,2],[260,3]] as const){
    t=copy(t);
    t.day=day;
    investigateReturn(t,t.roster[0]!,new Set([floor]));
    expect(t.investigations![0]!.closed).toBe(66);
    expect(t.investigations!.at(-1)!.history[0]).toContain("went to the collector. We disagreed");
  }
});

it("retires with an unfinished trail and lets the successor carry on months later",()=>{
  const base=guild(),h=offer(base,"badge"),heir=base.roster[1]!;
  base.records[h.id]!.trips=retireAt(base,h);
  base.day=66;
  const t=decideStory(ix,base,h.id,"accept",3);
  const u=copy(retire(t,h.id,"Advisor",heir.id));
  u.day=260;
  const q=u.stories!.threads[0]!;
  expect(q.heir).toBe(heir.id);
  expect(chosen(u,q)).toEqual(choices("badge",h)[3]);
  storyReturn(u,[u.roster.find(x=>x.id===heir.id)!],3);
  expect(q.stage).toBe("found");
  expect(u.settlement!.retired[0]!.hero.id).toBe(h.id);
});
