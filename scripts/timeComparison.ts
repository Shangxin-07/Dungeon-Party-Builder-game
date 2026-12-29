/** Read-only, deterministic comparison. Run once per ending and policy. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {isDeepStrictEqual} from "node:util";
import {campaignNames} from "../src/content/names";
import {DEFAULT_ORDERS} from "../src/sim/expedition";
import {reportKey,unpackTrip} from "../src/sim/replayArchive";
import {exportSave,importSave,missingContent} from "../src/sim/save";
import {cantLaunch,launch,rest,setOrders,settleByRule,type TownState} from "../src/sim/town";
import {chooseLegacy} from "../src/sim/town/afterStone";
import {grant,pendingLeave} from "../src/sim/town/leave";
import {dismissOffer} from "../src/sim/town/offers";
import {ix} from "../src/ui/game";
import {pause,step} from "../src/ui/town/advance";
import {preserveMail} from "../src/ui/tutorial/mail";

const [, ,file,policy]=process.argv;
assert(file&&(policy==="idle"||policy==="active"),"Supply a chapter export and idle or active");
const encode=(t:TownState)=>exportSave(t,new Date(0));
const ordinary=(t:TownState)=>preserveMail(ix,t,rest(ix,t,campaignNames));
const source=importSave(ix,readFileSync(file,"utf8"));
assert(source.afterStone?.finish&&!source.outings.length);
const way=source.afterStone.way;
const start=source.afterStone.legacy?source:chooseLegacy(source,way==="mended"?"cottages":"rampart");
// Isolate continuity from insolvency. Never write this reserve to the source file.
start.gold+=500000;
const raw=encode(start);
let manual=importSave(ix,raw),fast=importSave(ix,raw);
let runs=0,short=0,singles=0,launches=0,longest=0;
const times:number[]=[],normal:number[]=[],sizes=[Buffer.byteLength(raw)];
function decide(t:TownState){
  const act=(next:TownState)=>{t=preserveMail(ix,t,next);};
  if(t.lossReports?.some(r=>!r.read))act({...t,lossReports:t.lossReports.map(r=>({...r,read:true}))});
  act(settleByRule(ix,t,"sell"));
  for(const q of pendingLeave(t))act(grant(t,q.id,q.kind));
  for(const o of t.offers)if(!o.taken&&o.until===t.day)act(dismissOffer(ix,t,o.id));
  if(policy==="active"&&!t.outings.length){
    act(setOrders(ix,t,{...DEFAULT_ORDERS,targetFloor:10}));
    if(!cantLaunch(ix,t))act(launch(ix,t,campaignNames));
  }
  return t;
}
function verify(){
  const saved=encode(fast);
  assert.ok(saved===encode(manual),"Different exports on day "+fast.day);
  const copy=importSave(ix,saved);
  assert.ok(isDeepStrictEqual(JSON.parse(saved),JSON.parse(encode(copy))),"Reload changed day "+fast.day);
  assert.deepEqual(missingContent(ix,copy),[]);
  assert.equal(copy.afterStone?.legacy,start.afterStone?.legacy);
  assert.equal(copy.dungeon.hearts.emberstone?.way?.id,way);
  for(const a of copy.replayArchive??[]){
    const trip=unpackTrip(a.report);
    assert.equal(reportKey(trip),a.key);
    assert.equal(trip.day,a.day);
    assert.deepEqual(trip.party.map(h=>h.name),a.heroes);
  }
  sizes.push(Buffer.byteLength(saved));
  console.log(JSON.stringify({way,policy,day:fast.day,bytes:sizes.at(-1),replays:copy.replayArchive?.length,
    trips:copy.trips.length,people:Object.keys(copy.people??{}).length,launches,runs,short,singles}));
}
let span=0;
for(let i=1;i<=1000;i++){
  if(!span){
    const away=fast.outings.length;
    fast=decide(fast);
    manual=decide(manual);
    launches+=fast.outings.length-away;
    if(pause(fast))singles++;
    else {runs++;span=7;}
  }
  const before=performance.now();
  manual=ordinary(manual);
  normal.push(performance.now()-before);
  if(!span)fast=ordinary(fast);
  else {
    const tick=performance.now();
    const result=step(fast);
    times.push(performance.now()-tick);
    fast=result.town;
    span--;
    longest=Math.max(longest,7-span);
    if(result.reason&&span){short++;span=0;}
  }
  assert.equal(fast.day,start.day+i);
  assert(!fast.closed);
  if(i%100===0)verify();
}
assert(times.length>0);
if(policy==="active")assert(launches>0);
function timing(values:number[]){
  values.sort((a,b)=>a-b);
  return [0.5,0.95,1].map(p=>+values[Math.ceil(values.length*p)-1]!.toFixed(1));
}
console.log(JSON.stringify({way,policy,sizes,runs,short,longest,singles,launches,accelerated:times.length,
  manualMs:timing(normal),stepMs:timing(times),delta:fast.gold-start.gold}));
