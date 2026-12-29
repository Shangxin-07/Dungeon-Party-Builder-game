import {rememberOrders,townVisits} from "./town/legacy";
import {chapterChoice,nextFloor} from "./town/stories";
import {temperament} from "./temperament";
import {category} from "../ui/tutorial/Inbox";
import {heirlooms} from "../content/heirlooms";
import {growTogether,tributeDay,tribute,fulfilTributes} from "./town/legacy";
import {describe,it,expect} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {planRescue} from "./town/parties";
import {autoStart,newTown,launch,cantLaunch,type TownState} from "./town";
import {eveningDay,chooseEvening} from "./town/evenings";
import {trust} from "./town/companions";
import {rememberMaster,opinion,negotiate} from "./town/loyalty";
import {storyReturn,personalDay,decideStory,tales} from "./town/stories";
import {exportSave,importSave} from "./save";
const ix=indexLibrary(library);
const guild=()=>autoStart(ix,newTown(ix,heroNames,1));
const copy=(t:TownState)=>importSave(ix,exportSave(t,new Date()));
describe("Personal goals",()=>{
  for(const [origin,key] of [["miners-child","tally"],["deserter","badge"],["hunter","bell"]] as const)
    it("follows "+key+" with the right adventurer and grants the reward once",()=>{
      const t=guild(),[h,x]=t.roster,a=tales[key];
      h!.backstory=origin;
      storyReturn(t,[h!],1);
      const u=copy(decideStory(ix,t,h!.id,"accept"));
      storyReturn(u,[x!],5);
      storyReturn(u,[h!],a.floor-1);
      expect(u.stories?.threads[0]?.stage).toBe("search");
      storyReturn(u,[h!],a.floor);
      const v=decideStory(ix,u,h!.id,"keep");
      expect(v.roster[0]!.stats[a.stat]).toBe(h!.stats[a.stat]+2);
      expect(decideStory(ix,v,h!.id,"keep")).toBe(v);
      expect(decideStory(ix,u,h!.id,"share").stories?.threads[0]?.ending).toContain(a.share);
    });
  it("counts only a day spent at home",()=>{
    const t=guild(),id=t.roster[0]!.id;
    t.stories={threads:[],need:{kind:"rest",who:id,day:t.day,level:1}};
    t.day++;
    personalDay(ix,t,new Set([id]));
    expect(t.stories.need).toBeDefined();
    personalDay(ix,t,new Set());
    expect(opinion(t,id).score).toBe(1);
    expect(t.stories.need).toBeUndefined();
  });
  it("collects one advance per deep launch",()=>{
    const t=guild(),id=t.party[0]!;
    t.gold=100;
    rememberMaster(t,id,-3,"Broken promise");
    t.orders.targetFloor=3;
    expect(cantLaunch(ix,t)).toContain("refuses");
    const u=copy(negotiate(t,id));
    expect(u.gold).toBe(75);
    expect(negotiate(u,id)).toBe(u);
    expect(opinion(launch(ix,u,heroNames),id).advance).toBeUndefined();
    t.orders.targetFloor=2;
    expect(cantLaunch(ix,t)).toBeUndefined();
  });
  it("varies the gap and can turn a quarrel into rivalry or friendship",()=>{
    const gaps=new Set<number>();
    for(let i=0;i<50;i++){
      const t=guild(),[h,x]=t.roster;
      t.seed=i;
      t.buildings.tavern=1;
      h!.alignment="evil"; x!.alignment="good";
      t.evenings={recent:["tavern","invite","gift"],log:[],speakers:[],last:-10};
      for(const [a,b] of [[h!,x!],[x!,h!]] as const){
        t.records[a.id]!.trips=2;
        t.companions.bonds[a.id]=[{id:b.id,name:b.name,last:t.day,floor:1,returns:3,rescues:0}];
      }
      eveningDay(ix,t,heroNames);
      if(t.evenings.pending?.social!=="argument")continue;
      gaps.add(t.evenings.nextDay!-t.day);
      for(const a of [h!,x!]){
        expect(trust(chooseEvening(ix,t,t.day,1).companions.bonds[a.id]![0]!)).toBe(0);
        expect(trust(chooseEvening(ix,t,t.day,0).companions.bonds[a.id]![0]!)).toBe(5);
      }
    }
    expect(gaps.size).toBeGreaterThan(1);
  });
});

describe("Living history",()=>{
  it("does not carry a no-retreat order into a new search",()=>{
    const t=launch(ix,guild(),heroNames),o=t.outings[0]!;
    t.day=o.expected+1;
    t.orders.retreat={kind:"never"};
    t.orders.targetFloor=3;
    t.orders.clearPercent=100;
    for(const mission of ["recover","rescue"] as const){
      const orders=planRescue(ix,t,o.id,mission).orders;
      expect(orders.retreat).toEqual({kind:"hero-hp-below",percent:30});
      expect(orders.targetFloor).toBe(o.result.orders.targetFloor);
      expect(orders.clearPercent).toBeUndefined();
    }
    expect(t.orders.retreat.kind).toBe("never");
  });
  it("gives every background a unique story and sends one letter",()=>{
    const keys=new Set<string>();
    for(const origin of ["miners-child","deserter","hunter","farmhand","temple-orphan","disgraced-noble","goblin-raised","grave-digger","scholar","smuggler","sellsword","pilgrim"]){
      const t=guild(),h=t.roster[0]!;
      h.backstory=origin;
      storyReturn(t,[h],1);
      const u=decideStory(ix,t,h.id,"accept");
      storyReturn(u,[h],5);
      const v=copy(decideStory(ix,u,h.id,"share"));
      const q=v.stories!.threads[0]!;
      keys.add(q.key);
      v.day+=2;
      personalDay(ix,v,new Set());
      expect(q.reply?.text).toBeUndefined();
      v.day++;
      personalDay(ix,v,new Set());
      personalDay(ix,v,new Set());
      expect(v.stash.length).toBe(t.stash.length+2);
      expect(q.reply?.text).toBeTruthy();
    }
    expect(keys.size).toBe(12);
  });
  it("reconciles rivals and teaches a permanent skill only once",()=>{
    const t=guild(),a=t.roster[0]!,b=t.roster[1]!;
    for(const [x,y] of [[a,b],[b,a]] as const)t.companions.bonds[x.id]=[
      {id:y.id,name:y.name,last:0,returns:4,rescues:0,floor:1,relationship:"rivals"}];
    const bond=t.companions.bonds[a.id]![0]!;
    growTogether(ix,t,[a,b]);
    expect(bond.truce).toBe(1);
    growTogether(ix,t,[a,b]);
    expect(bond.relationship).toBe("friends");
    bond.relationship="mentor";
    for(let i=0;i<4;i++)growTogether(ix,t,[a,b]);
    expect(copy(t).roster[0]!.lessons).toEqual([bond.learned]);
    expect(bond.lessons).toBe(3);
  });
  it("waits for confirmation, then lets the closest companion finish the search",()=>{
    const t=guild(),a=t.roster[0]!,b=t.roster[1]!;
    a.backstory="hunter";
    storyReturn(t,[a],1);
    t.companions.bonds[b.id]=[{id:a.id,name:a.name,last:0,returns:5,rescues:0,floor:1}];
    const u=copy(t);
    u.roster.shift();
    u.party=u.party.filter(x=>x!==a.id);
    u.memorial.push({heroId:a.id,name:a.name,day:u.day,classId:a.classId,fate:"lost",floor:1,record:t.records[a.id]!});
    tributeDay(ix,u,t);
    personalDay(ix,u,new Set());
    expect(u.stories!.tributes).toBeUndefined();
    expect(u.stories!.threads[0]!.stage).toBe("offer");
    const v=copy(u);
    v.memorial[0]!.fate="dead";
    tributeDay(ix,v,u);
    personalDay(ix,v,new Set());
    const loss=v.stories!.tributes![0]!;
    expect(loss.who).toBe(b.id);
    expect(tribute(ix,v,loss.id,"honour").stories!.tributes![0]!.ending).toContain("supper");
    const w=copy(tribute(ix,v,loss.id,"finish"));
    const o=launch(ix,t,heroNames).outings[0]!;
    o.result.outcome="returned";
    o.result.deepestFloor=2;
    o.left=w.day;
    fulfilTributes(ix,w,o,w.roster);
    fulfilTributes(ix,w,o,w.roster);
    expect(w.roster[0]!.stats.DEX).toBe(b.stats.DEX+1);
    expect(w.stories!.threads[0]!.stage).toBe("done");
  });
});

describe("The guild between trips",()=>{
  it("separates requests, events, stories and chatter",()=>{
    const base={id:"memo",title:"Day",text:"",priority:"story"} as const;
    expect(category(base)).toBe("Personal");
    expect(category({...base,evening:true})).toBe("Personal");
    expect(category({...base,id:"tribute-a"})).toBe("Personal");
    expect(category({...base,priority:"urgent"})).toBe("Urgent");
    expect(category({...base,priority:"guide"})).toBe("Guidance");
    expect(category({...base,priority:"chatter"})).toBe("Chatter");
  });
  it("keeps traits stable and allows a quiet day with a friend without a prompt",()=>{
    const t=guild(),[h,x]=t.roster;
    expect(temperament(h!)).toEqual(temperament(copy(t).roster[0]!));
    t.stories={threads:[],nextVisit:t.day+1};
    t.companions.bonds[h!.id]=[{id:x!.id,name:x!.name,last:t.day,floor:1,returns:3,rescues:0}];
    const seed=t.seed;
    townVisits(ix,t);
    expect(t.stories.memories).toBeUndefined();
    t.day++;townVisits(ix,t);townVisits(ix,t);
    expect(t.stories.memories).toHaveLength(1);
    expect(t.stories.memories![0]!.text).toContain(x!.name);
    expect(t.seed).toBe(seed);
  });
  it("saves a second map, checks its floor, and never gives duplicate heirlooms",()=>{
    const t=guild(),h=t.roster[0]!;
    h.backstory="scholar";
    storyReturn(t,[h],1);
    const a=decideStory(ix,t,h.id,"accept");
    storyReturn(a,[h],2);
    const kept=decideStory(ix,a,h.id,"keep");
    const shared=decideStory(ix,a,h.id,"share");
    expect(nextFloor(kept.stories!.threads[0]!)).toBe(4);
    expect(nextFloor(shared.stories!.threads[0]!)).toBe(3);
    kept.day+=3;personalDay(ix,kept,new Set());
    const u=copy(chapterChoice(ix,kept,h.id,"follow"));
    storyReturn(u,[h],3);
    expect(chapterChoice(ix,u,h.id,"keep")).toBe(u);
    storyReturn(u,[h],4);
    const v=copy(chapterChoice(ix,u,h.id,"keep"));
    expect(v.stash).toContain("legacy-ink");
    expect(chapterChoice(ix,v,h.id,"keep")).toBe(v);
    expect(chapterChoice(ix,u,h.id,"give").stash).not.toContain("legacy-ink");
    for(const key of Object.keys(heirlooms))expect(ix.item("legacy-"+key).slot).toBe("offhand");
  });
  it("responds to reckless orders only on confirmation, then offers comfort and remembrance",()=>{
    const t=guild(),a=t.roster[0]!,b=t.roster[1]!;
    a.hp=1;a.pack=[];
    rememberOrders(ix,t,[a]);
    const u=copy(t);
    u.roster.shift();u.party=u.party.filter(x=>x!==a.id);
    u.memorial.push({heroId:a.id,name:a.name,classId:a.classId,record:t.records[a.id]!,day:t.day,floor:2,fate:"lost"});
    tributeDay(ix,u,t);
    expect(opinion(u,b.id).score).toBe(0);
    const v=copy(u);
    v.memorial[0]!.fate="dead";
    tributeDay(ix,v,u);
    const penalty=opinion(v,b.id).score;
    expect(penalty).toBeLessThanOrEqual(-2);
    expect(v.stories?.tributes?.[0]?.words).toContain("without medicine");
    v.day+=3;tributeDay(ix,v,v);
    expect(v.stories?.tributes?.[0]?.comforted).toBe(v.day);
    v.day+=27;tributeDay(ix,v,v);
    expect(v.stories?.tributes?.[0]?.anniversary).toBe(v.day);
    expect(opinion(v,b.id).score).toBe(penalty);
  });
});
