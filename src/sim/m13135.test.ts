import {expect,it} from "vitest";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,launch,type TownState} from "./town";
import {friendsApart,makeTime,separateShifts} from "./town/bondHistory";
import {rememberCrew,trust,type Bond} from "./town/companions";
import {growTogether} from "./town/legacy";
import {holdGrudges} from "./town/deserters";
import {exportSave,importSave} from "./save";
import {RelationshipsPanel} from "../ui/town/PersonalPanels";

const ix=indexLibrary(library);
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
const pair=(t:TownState)=>t.roster.slice(0,2);
const links=(t:TownState)=>pair(t).map(h=>t.companions.bonds[h.id]![0]!);

function guild(relationship:Bond["relationship"]="friends"){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const [a,b]=pair(t);
  for(const [h,x] of [[a!,b!],[b!,a!]] as const)
    t.companions.bonds[h.id]=[{id:x.id,name:x.name,relationship,returns:12,floor:3,last:1,rescues:0}];
  if(relationship==="friends")growTogether(ix,t,pair(t));
  return t;
}
function apart(){
  const t=guild();
  for(const h of pair(t))for(let i=0;i<5;i++)separateShifts(t,[h]);
  t.day=46;
  friendsApart(t);
  return t;
}

it("remembers both sides of an old friendship once and never penalises mere absence",()=>{
  const t=guild();
  t.day=301;
  growTogether(ix,t,pair(t));
  for(let i=0;i<9;i++)separateShifts(t,[t.roster[0]!]);
  friendsApart(t);
  for(const b of links(reload(t))){
    expect(b.close).toBe(1);
    expect(b.history).toHaveLength(1);
    expect(b.relationship).toBe("friends");
  }
});

it("protects active promises and requires five separate delves each and 45 days",()=>{
  const t=guild(),[a,b]=pair(t);
  for(const h of pair(t))for(let i=0;i<5;i++)separateShifts(t,[h]);
  t.day=45;
  friendsApart(t);
  expect(links(t)[0]!.relationship).toBe("friends");
  t.day++;
  t.companions.requests.push({id:"q",who:a!.id,friend:b!.id,name:b!.name,day:44,state:"accepted",reason:"Our promise"});
  friendsApart(t);
  expect(links(t)[0]!.relationship).toBe("friends");
  t.companions.requests=[];
  friendsApart(t);
  expect(links(t).every(x=>x.relationship==="estranged"&&!trust(x))).toBe(true);
});

it("lets either hero start a conversation once and still needs a safe delve",()=>{
  const t=reload(apart()),[a,b]=pair(t);
  const panel=renderToStaticMarkup(createElement(RelationshipsPanel,{town:t,h:a!,act:()=>{}}));
  expect(panel).toContain("Make time to talk");
  expect(panel).toContain("No companion cover");
  const away=launch(ix,t,heroNames);
  expect(()=>makeTime(away,a!.id,b!.id)).toThrow(/home/);
  const u=reload(makeTime(t,b!.id,a!.id));
  expect(()=>makeTime(u,a!.id,b!.id)).toThrow();
  growTogether(ix,u,pair(u),false);
  expect(links(u).every(x=>x.truce===1&&!trust(x))).toBe(true);
  growTogether(ix,u,pair(u));
  for(const x of links(u)){
    expect(x.relationship).toBe("friends");
    expect(x.history?.[0]?.text).toContain("back to each other");
    expect(trust(x)).toBeGreaterThan(3);
  }
  for(const h of pair(u))for(let i=0;i<6;i++)separateShifts(u,[h]);
  u.day+=60;
  friendsApart(u);
  expect(links(u).every(x=>x.relationship==="friends")).toBe(true);
});

it("reunites friends on two safe trips without a conversation and ignores duplicate reports",()=>{
  const t=launch(ix,apart(),heroNames),o=t.outings[0]!;
  o.result.outcome="returned";
  o.result.roomsVisited=2;
  rememberCrew(ix,t,o);
  rememberCrew(ix,t,o);
  expect(links(t).every(x=>x.truce===1)).toBe(true);
  growTogether(ix,t,pair(t));
  expect(links(t).every(x=>x.relationship==="friends")).toBe(true);
});

it("keeps desertion distinct from drifting apart and clears grudges only after four safe trips",()=>{
  const t=apart(),h=t.roster[0]!,x=t.roster[1]!;
  holdGrudges(ix,t,[{id:x.id,name:x.name,hero:x,home:true,left:1,back:2,floor:3,room:1,saw:1,from:"the dead"}],new Set([h.id]));
  expect(()=>makeTime(t,h.id,x.id)).toThrow();
  for(let i=0;i<3;i++)growTogether(ix,t,pair(t));
  expect(h.grudges).toContain(x.id);
  expect(links(t).every(b=>b.truce===3&&b.abandoned)).toBe(true);
  growTogether(ix,t,pair(t));
  expect(h.grudges).not.toContain(x.id);
  expect(links(t).every(b=>b.relationship==="friends"&&!b.abandoned)).toBe(true);
});

it("does not lose a rival’s safe return because another companion spoke that day",()=>{
  const t=guild("rivals");
  (t.sceneCounts??={})["bondDay/"+t.roster[0]!.id]=t.day;
  growTogether(ix,t,pair(t));
  expect(links(t).every(b=>b.truce===1)).toBe(true);
});

it("can mend old friendships through a second battlefield revival",()=>{
  const t=launch(ix,apart(),heroNames),o=t.outings[0]!;
  const [h,x]=pair(t);
  links(t)[1]!.revived={day:2,floor:1};
  const combat=o.result.log.find(e=>e.combat)!;
  o.result.log.push({...combat,floor:2,combat:{...combat.combat!,kind:"revived",actor:h!.id,target:x!.id}});
  rememberCrew(ix,t,o);
  expect(links(t).every(b=>b.relationship==="friends"&&b.history?.[0]?.text.includes("Revived"))).toBe(true);
});

it("restores an estranged pair when one comes back for the other",()=>{
  const t=launch(ix,apart(),heroNames),o=t.outings[0]!;
  const [h,x]=pair(t);
  o.result.party=[h!];
  o.result.rescued=[x!];
  rememberCrew(ix,t,o);
  expect(links(t).every(b=>b.relationship==="friends"&&b.history?.[0]?.text.includes("rescue"))).toBe(true);
  expect(links(t).map(b=>b.rescues)).toEqual([0,1]);
});
