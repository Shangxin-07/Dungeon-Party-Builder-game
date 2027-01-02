import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {storyStep} from "./town/progression";
import {indexLibrary} from "./library";
import {exportSave,importSave} from "./save";
import {autoStart,newTown} from "./town";
import {assignDesk,changePriority,deskTopic,investigateReports,learnMonster,monsterNeeds,pauseQueue,
  sendToLibrary,studyDay,studyPlan,studyQueue,studyRate} from "./town/research";

const ix=indexLibrary(library);
const goblin="monster:goblin",troll="monster:cave-troll",survey="shard:diggings-library";
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.buildings.library=1;
  const h=t.roster[0]!;
  t.records[h.id]!.seen=["goblin","cave-troll"];
  return assignDesk(ix,t,h.id);
}
type Town=ReturnType<typeof guild>;
const add=(t:Town,id:string)=>changePriority(ix,t,id,"add");
const current=(t:Town)=>deskTopic(ix,t,t.research.desks[0]!)?.id;

it("keeps priorities and progress across urgent changes, saves and removals",()=>{
  const t=add(add(guild(),goblin),troll);
  studyDay(ix,t,new Set());
  const points=t.research.monsters.goblin;
  const urgent=changePriority(ix,t,troll,"first");
  const loaded=importSave(ix,exportSave(urgent,new Date(0)));
  expect(current(loaded)).toBe(troll);
  expect(current(t)).toBe(goblin);
  expect(current(changePriority(ix,loaded,troll,"remove"))).toBe(goblin);
  expect(loaded.research.monsters.goblin).toBe(points);
  expect(()=>add(t,goblin)).toThrow();
  expect(()=>add(t,"monster:unseen")).toThrow();
});

it("moves on after one tier even if a specimen or kill completed the study",()=>{
  const t=add(add(guild(),goblin),troll);
  learnMonster(ix,t,"goblin",monsterNeeds(ix,ix.monster("goblin"))[0]);
  expect(current(t)).toBe(troll);
  expect(studyQueue(ix,t)).toHaveLength(1);
  const again=add(t,goblin);
  expect(studyQueue(ix,again)[1]?.entry.goal).toBe(monsterNeeds(ix,ix.monster("goblin"))[1]);
});

it("skips blocked evidence, then uses the next desk on the newly unlocked survey",()=>{
  let t=add(add(guild(),survey),troll);
  expect(current(t)).toBe(troll);
  expect(studyQueue(ix,t)[0]!.blocked).toBeTruthy();
  t.fieldwork={reports:[],returns:{1:3,2:3}};
  const id="spider-matriarch";
  t=investigateReports(ix,t,id);
  t=add(changePriority(ix,t,troll,"remove"),"monster:"+id);
  t=assignDesk(ix,t,t.roster[1]!.id);
  t.research.monsters[id]=monsterNeeds(ix,ix.monster(id))[0]-1;
  const gold=t.gold;
  studyDay(ix,t,new Set());
  expect(t.shards["diggings-library"]?.points).toBe(studyRate(ix,t.roster[1]!));
  expect(t.gold).toBe(gold);
  expect(studyQueue(ix,t).map(q=>q.entry.id)).toEqual([survey]);
});

it("pauses automatic desks only, and never studies with absent staff or in a damaged Library",()=>{
  const t=pauseQueue(add(guild(),goblin),true);
  const assigned=assignDesk(ix,t,t.roster[1]!.id,troll);
  studyDay(ix,assigned,new Set());
  expect(assigned.research.monsters.goblin).toBeUndefined();
  expect(assigned.research.monsters["cave-troll"]).toBeGreaterThan(0);
  const resumed=pauseQueue(assigned,false);
  studyDay(ix,resumed,new Set([t.roster[0]!.id]));
  resumed.damaged.push("library");
  studyDay(ix,resumed,new Set());
  expect(resumed.research.monsters.goblin).toBeUndefined();
  expect(current(resumed)).toBe(goblin);
});

it("identifies a specific shelf item, retires its entry and restores automatic study",()=>{
  const t=guild();
  sendToLibrary(ix,t,"trinket");
  sendToLibrary(ix,t,"trinket");
  const [first,second]=t.research.shelf;
  second!.points=ix.item("trinket").research!.points-1;
  const queued=add(t,"shelf:"+second!.id);
  studyDay(ix,queued,new Set());
  expect(queued.research.shelf).toEqual([first]);
  expect(queued.research.priorities).toBeUndefined();
  expect(current(queued)).toBe("shelf:"+first!.id);
});

it("queues a search with every known missing study and never duplicates an existing one",()=>{
  const t=add(guild(),goblin);
  t.records[t.roster[0]!.id]!.seen.push("cave-spider","spider-matriarch");
  const spider="monster:spider-matriarch",cave="monster:cave-spider",warrens="shard:warrens-library";
  const planned=changePriority(ix,t,warrens,"withStudies");
  expect(studyQueue(ix,planned).map(q=>q.entry.id)).toEqual([goblin,cave,spider,warrens]);
  const second=changePriority(ix,planned,survey,"withStudies");
  const loaded=importSave(ix,exportSave(second,new Date(0)));
  expect(studyQueue(ix,loaded).map(q=>q.entry.id)).toEqual([goblin,cave,spider,warrens,survey]);
  expect(current(t)).toBe(goblin);
  expect(()=>changePriority(ix,loaded,survey,"withStudies")).toThrow();
});

it("waits for real evidence and can insert a newly discovered prerequisite before the queued shard",()=>{
  const t=changePriority(ix,guild(),survey,"withStudies");
  expect(studyQueue(ix,t).map(q=>q.entry.id)).toEqual([survey]);
  expect(studyPlan(ix,t).status(survey)).toMatch(/waiting for evidence/);
  t.fieldwork={reports:[],returns:{1:3,2:3}};
  const known=investigateReports(ix,t,"spider-matriarch");
  expect(studyPlan(ix,known).missing(survey)).toHaveLength(1);
  const corrected=changePriority(ix,known,survey,"withStudies");
  expect(studyQueue(ix,corrected).map(q=>q.entry.id)).toEqual(["monster:spider-matriarch",survey]);
  expect(current(corrected)).toBe("monster:spider-matriarch");
});

it("reports real desk progress, unqueued searches, pauses and absent staff in the same clue",()=>{
  const t=guild(),id=t.roster[0]!.id;
  t.records[id]!.seen.push("spider-matriarch");
  t.research.monsters["spider-matriarch"]=1000;
  expect(storyStep(ix,t).text).toMatch(/In progress · outside the queue/);
  const busy=add(t,goblin);
  expect(storyStep(ix,busy).text).toMatch(/Search · Not queued/);
  const next=add(busy,survey);
  expect(storyStep(ix,next).text).toMatch(/another topic is ahead/);
  const held=pauseQueue(next,true);
  expect(storyStep(ix,held).text).toMatch(/Queue paused/);
  expect(storyStep(ix,assignDesk(ix,held,id,survey)).text).toMatch(/In progress · queued/);
  expect(storyStep(ix,assignDesk(ix,next,id,undefined,true)).text).toMatch(/needs a researcher/);
});
