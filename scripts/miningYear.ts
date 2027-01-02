/** Repeat the opening and branch one May save per seed into five policies.
 * Keep the M15.30 orders. Check the recovery of each settlement and vary the
 * timing and route of the prepared assault. */
import assert from "node:assert/strict";
import floor from "../src/content/floors/diggings";
import {ix} from "../src/ui/game";
import {newMining,setPlan,staffSite} from "../src/sim/monthly/camp";
import {posts} from "../src/sim/monthly/community";
import {roadToll,type Mission,type Route,type Settlement} from "../src/sim/monthly/diggings";
import {decodeMonth,encodeMonth} from "../src/sim/monthly/save";
import {answerMonth,assign,nextMonth,planMonth,resumeMonth,stocks,terms,type MonthlyGame} from "../src/sim/monthly/turn";
import {savings} from "../src/sim/town/settlement";

let checkpoints=0;
function reload(game:MonthlyGame){
  const raw=encodeMonth(game),copy=decodeMonth(ix,raw);
  assert.ok(encodeMonth(copy)===raw,"Changed checkpoint on day "+game.town.day);
  checkpoints++;
  return copy;
}

// Count identities independently of the three deployment totals. A goblin
// sent home is still alive. Count combat deaths and departures separately.
function checkRoster(s:Settlement){
  const {groups,residents,leaderId,issued}=s.community;
  const ids=[leaderId,...residents];
  let dead=0;
  for(const role of posts){
    assert.equal(groups[role].members.length,s[role]);
    ids.push(...groups[role].members);
    dead+=groups[role].lost;
  }
  assert.equal(ids.length,s.population);
  assert.ok(ids.length<=s.recovery.beds&&s.recovery.beds<=floor.capacity);
  const {founding,births,migrants,reinforcements,departed,children}=s.recovery;
  assert.equal(founding,floor.startPopulation);
  assert.equal(issued,founding+births+migrants+reinforcements);
  assert.equal(ids.length+dead+departed,issued);
  assert.ok(children.every(child=>residents.includes(child.id)));
  assert.equal(new Set(children.map(child=>child.id)).size,children.length);
  assert.ok(children.length<=births);
  assert.equal(new Set(ids).size,ids.length);
  return {ids,dead,departed};
}

const uninterrupted=(g:MonthlyGame)=>g;
function turn(game:MonthlyGame,check=uninterrupted){
  let g=check(nextMonth(ix,game));
  const decision=g.pending?.incident.kind;
  if(decision){
    const answered=check(answerMonth(ix,g,decision!=="raid"));
    g=check(resumeMonth(ix,answered));
  }
  const before=game.mine!.settlement,after=g.mine!.settlement;
  if(before){
    assert.ok(after);
    const old=checkRoster(before),now=checkRoster(after);
    assert.equal(after.leader,before.leader);
    assert.equal(after.community.leaderId,before.community.leaderId);
    assert.equal(after.community.name,before.community.name);
    const emigrants=now.departed-old.departed;
    assert.ok(emigrants>=0);
    type Group=Settlement["community"]["groups"]["guards"];
    for(const role of posts){
      const from:Group=before.community.groups[role],to:Group=after.community.groups[role];
      assert.equal(from.name,to.name);
      const missing=from.members.filter(id=>!now.ids.includes(id)).length;
      const fallen=to.lost-from.lost;
      assert.ok(fallen>=0);
      // Returning raiders can leave as civilians at the end of a hungry month.
      if(role==="raiders"&&before.raidIn===1)assert.ok(missing>=fallen&&missing<=fallen+emigrants);
      else assert.equal(missing,fallen);
    }
    assert.equal(after.population,g.town.dungeon.floors[0]!.population);
    assert.equal(old.ids.filter(id=>!now.ids.includes(id)).length,now.dead-old.dead+emigrants);
    assert.ok(now.ids.every(id=>old.ids.includes(id)||id>before.community.issued));
    const bill=g.reports[0]!;
    const jobs=Object.values(bill.orders).filter(d=>d==="work").length;
    const toll=before.community.routes.track.holder==="goblins"?roadToll*jobs:0;
    assert.equal(bill.toll??0,toll);
    assert.equal(bill.balance+toll,terms.balance*jobs);
  }
  return {game:check(planMonth(g)),decision};
}

function opening(seed:number,check=uninterrupted){
  let g=check(newMining(ix,seed));
  for(let i=0;i<4;i++){
    if(i===0||i===2)g=check(staffSite(g));
    g=turn(g,check).game;
  }
  assert.equal(g.town.day,121);
  assert.equal(g.mine!.settlement!.raidIn,2);
  return encodeMonth(g);
}

function order(g:MonthlyGame,mission:Mission|"ignore",first:number,check=uninterrupted,route:Route="track"){
  if(mission==="ignore")return g;
  const team=g.mine!.launched?"second":"first";
  for(const h of g.town.roster.slice(first,first+2))g=check(assign(g,h.id,team));
  return check(setPlan(g,team,{mission,route}));
}

function counts(s:Settlement){
  const {births,migrants,reinforcements,departed,children}=s.recovery;
  return {births,migrants,reinforcements,departed,young:children.length};
}

const policies=["ignore","guard","recover"] as const;
type Policy=typeof policies[number];
function year(g:MonthlyGame,check=uninterrupted,policy:Policy="ignore"){
  const {leader}=g.mine!.settlement!,start=stocks(g.town);
  const wallets=(state:MonthlyGame)=>state.town.roster.reduce((sum,h)=>sum+savings(state.town,h),0);
  const openingPay=wallets(g);
  const raids:number[]=[],automatic:number[]=[],injuries:string[]=[];
  let decisions=0,work=0,toll=0,guarded=0,wages=0,rations=0,haul=0,shares=0,cover=0,losses=0;
  for(let month=1;month<=12;month++){
    const warned=g.mine!.settlement!.raidIn===1;
    // A guard gives up town work only in a raid month. Recovery concedes
    // June, patrols the cart track in July and guards later warnings.
    const protect=policy==="guard"||policy==="recover"&&month>2;
    if(protect){
      const id=g.town.roster[5]!.id,duty=warned?"guard":"work";
      if(g.orders[id]!==duty)g=check(assign(g,id,duty));
      if(policy==="recover"&&month===3)g=order(g,"patrol",0,check);
    }
    const result=turn(g,check);
    g=result.game;
    if(result.decision)decisions++;
    const bill=g.reports[0]!;
    if(warned)raids.push(month);
    if(warned&&protect){
      assert.equal(result.decision,undefined);
      assert.equal(bill.lost,0);
      guarded++;
    }else if(warned&&!result.decision){
      assert.equal(bill.opening.food-bill.rations,0);
      automatic.push(month);
    }else assert.equal(result.decision==="raid",warned);
    toll+=bill.toll??0;
    work+=bill.advance+bill.balance;
    wages+=bill.wages;
    rations+=bill.rations;
    haul+=bill.haul!;
    shares+=bill.shares;
    cover+=bill.cover;
    losses+=bill.lost;
    for(const h of g.town.roster)if(h.injuries.length)injuries.push(h.name);
  }
  const s=g.mine!.settlement!,{status,population,raidIn}=s;
  const {routes,residents}=s.community;
  const {gold,food}=stocks(g.town);
  assert.equal(gold,start.gold+work-wages+haul-shares-cover);
  assert.equal(food,start.food-rations-losses);
  assert.equal(wallets(g)-openingPay,wages+shares);
  assert.ok(g.mine!.followed);
  return {game:g,summary:{leader,place:s.community.name,status,population,residents:residents.length,dead:checkRoster(s).dead,
    ...counts(s),track:routes.track,tunnel:routes.tunnel,raids,guarded,automatic,raidIn,losses,injuries,
    letter:g.mine!.followed,decisions,work,toll,wages,rations,haul,shares,cover,gold,food}};
}

for(const seed of [4,17,42]){
  const may=opening(seed,reload);
  assert.ok(may===opening(seed),"Reload changed the Hall opening on seed "+seed);
  const run=(mission:Mission|"ignore")=>{
    const first=mission==="negotiate"?2:0;
    const {game,summary}=year(order(decodeMonth(ix,may),mission,first,reload),reload);
    const direct=year(order(decodeMonth(ix,may),mission,first));
    assert.ok(encodeMonth(game)===encodeMonth(direct.game),"Reload changed "+mission+" on seed "+seed);
    console.log(JSON.stringify({seed,mission,...summary}));
    return summary;
  };
  const idle=run("ignore"),patrol=run("patrol"),supply=run("supply"),assault=run("assault"),talks=run("negotiate");
  assert.deepEqual(idle.raids,[2,6,10]);
  assert.deepEqual(patrol.raids,idle.raids.slice(1));
  assert.deepEqual(supply.raids,[2,8]);
  assert.ok(supply.population<patrol.population&&patrol.population<idle.population);
  // A prosperous year adds one birth and two migrants. A cut costs the
  // settlement a civilian, then a tunnel reinforcement fills a vacant post.
  assert.deepEqual([idle.births,idle.migrants,idle.population],[1,2,31]);
  assert.deepEqual([supply.departed,supply.reinforcements],[1,1]);
  assert.equal(idle.toll,180);
  assert.equal(assault.status,seed===42?"hostile":"taken");
  assert.equal(talks.status,seed===42?"hostile":"passage");
  assert.deepEqual(talks.raids,seed===42?idle.raids:[]);
  assert.deepEqual(talks.automatic,seed===42?[10]:[]);
  for(const result of [idle,patrol,supply,assault,talks]){
    assert.equal(result.raidIn>0,result.status==="hostile");
    if(result.status!=="hostile"){
      assert.deepEqual(result.raids,[]);
      assert.equal(result.toll,0);
    }
  }
}
console.log("Monthly checkpoints reloaded",checkpoints);

// Follow the consequences of one order for 120 months, starting in May.
// Continue granting leave and conceding raids, including automatic breaches.
function follow(seed:number,mission:Mission|"ignore"){
  const first=mission==="negotiate"?2:0;
  let g=order(decodeMonth(ix,opening(seed)),mission,first);
  let capacity=0,firstRepair=0,restored=0,scoutsReturn=0,raids=0;
  for(let month=1;month<=120;month++){
    const before=g.mine!.settlement!;
    g=turn(g).game;
    const s=g.mine!.settlement!;
    assert.equal(s.recovery.month,month);
    if(before.raidIn===1)raids++;
    if(s.population===floor.capacity)capacity||=month;
    if(s.defences>before.defences)firstRepair||=month;
    if(firstRepair&&s.defences===3)restored||=month;
    if(s.scouts>before.scouts)scoutsReturn||=month;
    if(month%12===0)g=reload(g);
    if(month===12||month===120){
      const {status,population,defences,food,morale}=s;
      console.log(JSON.stringify({seed,mission,month,status,population,defences,food,morale,capacity,
        firstRepair,restored,scoutsReturn,raids,...counts(s)}));
    }
  }
  // No branch should fill the floor in a year. The two peaceful
  // settlements still raise families without ever resuming raids.
  assert.ok(capacity>12);
  if(seed===4){
    assert.equal(raids,0);
    assert.equal(g.mine!.settlement!.recovery.reinforcements,0);
  }else if(mission==="assault"){
    assert.ok(firstRepair>2&&restored>firstRepair);
  }else if(mission==="supply"){
    assert.ok(scoutsReturn>4);
  }
}
for(const mission of ["ignore","patrol","supply","assault","negotiate"] as const)follow(42,mission);
follow(4,"negotiate");
follow(4,"assault");
console.log("Including annual checks",checkpoints);

// Consume all twelve provisions on three escorts without losing the road.
// Only the October guard order differs. Compare the first November payroll.
function emptyStores(){
  let g=decodeMonth(ix,opening(4));
  const guard=g.town.roster[5]!.id;
  for(let month=1;month<=5;month++){
    if(month%2)for(const h of g.town.roster.slice(0,2))g=assign(g,h.id,"escort");
    if(month===2||month===3)g=assign(g,guard,month===2?"guard":"work");
    g=turn(g).game;
  }
  const road=g.mine!.settlement!;
  assert.equal(g.town.folk.food,0);
  assert.equal(road.raidIn,1);
  assert.equal(road.community.routes.track.holder,"contested");
  for(const defend of [false,true]){
    const {game:october,decision}=turn(defend?assign(g,guard,"guard"):g);
    assert.equal(decision,undefined);
    const holder=october.mine!.settlement!.community.routes.track.holder;
    assert.equal(holder,defend?"contested":"goblins");
    const november=turn(defend?assign(october,guard,"work"):october).game;
    const [payment,raid]=november.reports;
    assert.equal(raid!.lost,0);
    assert.equal(raid!.toll??0,0);
    assert.equal(payment!.toll??0,defend?0:18);
    console.log(JSON.stringify({seed:4,empty:true,defend,holder,october:october.town.gold,
      november:november.town.gold,toll:payment!.toll??0}));
  }
}
emptyStores();

// Probe the opening beyond the three reference guilds. Try both missions
// with each pair to separate the choice of envoy from the choice of order.
const pairs=[0,2].map(first=>({
  first,assault:0,alert:0,secondAssault:0,passage:0,
  waited:0,prepared:0,patrolled:0,drainWait:0,drain:0,augustWait:0,augustCut:0,augustPatrol:0,
}));
let bestPassage=0;
const economy:Record<Policy,number[]>={ignore:[],guard:[],recover:[]};
let recovered=0;
for(let seed=1;seed<=100;seed++){
  const may=opening(seed);
  const start=decodeMonth(ix,may);
  for(const policy of policies){
    const result=year(start,uninterrupted,policy).summary;
    economy[policy].push(result.gold);
    if(policy==="ignore")assert.equal(result.toll,180);
    if(policy==="guard"){
      assert.equal(result.toll,0);
      assert.equal(result.food,12);
      assert.equal(result.guarded,result.raids.length);
    }
    if(policy==="recover"&&result.track.holder==="guild"){
      assert.equal(result.toll,12);
      recovered++;
    }
    if(seed===4)console.log(JSON.stringify({seed,policy,...result}));
  }
  // The player sees all six CHA values and the negotiation threshold.
  const stats=start.town.roster.map(h=>h.stats.CHA);
  const best=Math.max(...stats),envoy=stats.indexOf(best);
  const selected=turn(order(start,"negotiate",envoy-envoy%2)).game;
  const agreed=selected.mine!.settlement!.status==="passage";
  assert.equal(agreed,best>=16);
  if(agreed)bestPassage++;
  const waited=turn(start).game;
  const august=turn(turn(waited).game).game;
  for(const pair of pairs){
    // The same June crew and combat seed, with or without a May supply cut.
    const prepared=turn(order(start,"supply",2-pair.first)).game;
    const patrolled=turn(order(start,"patrol",2-pair.first)).game;
    assert.equal(prepared.town.seed,waited.town.seed);
    assert.equal(patrolled.town.seed,waited.town.seed);
    const wins=(g:MonthlyGame,route:Route="track")=>
      turn(order(g,"assault",pair.first,uninterrupted,route)).game.mine!.settlement!.status==="taken";
    if(wins(waited))pair.waited++;
    if(wins(prepared))pair.prepared++;
    if(wins(patrolled))pair.patrolled++;
    if(wins(waited,"tunnel"))pair.drainWait++;
    if(wins(prepared,"tunnel"))pair.drain++;

    // Keep the cut running. Let June’s raid through and attack in August
    // on the last turn of the cut. Compare against waiting until August.
    const late=turn(turn(prepared).game).game;
    const safe=turn(turn(patrolled).game).game;
    assert.equal(late.town.seed,august.town.seed);
    assert.equal(safe.town.seed,august.town.seed);
    if(wins(august))pair.augustWait++;
    if(wins(late))pair.augustCut++;
    if(wins(safe))pair.augustPatrol++;
    const assault=turn(order(start,"assault",pair.first)).game;
    const talks=turn(order(start,"negotiate",pair.first)).game;
    if(assault.mine!.settlement!.status==="taken")pair.assault++;
    else{
      // Counterfactual only. Can the other miners exploit the ruined gate
      // in June while their wounded colleagues are still below?
      assert.equal(assault.mine!.settlement!.raidIn,1);
      if(assault.mine!.settlement!.community.alert>0)pair.alert++;
      const retry=turn(order(assault,"assault",2-pair.first)).game;
      if(retry.mine!.settlement!.status==="taken")pair.secondAssault++;
    }
    if(talks.mine!.settlement!.status==="passage")pair.passage++;
  }
  assert.ok(encodeMonth(start)===may,"A branch altered its starting guild");
}
for(const pair of pairs){
  assert.equal(pair.alert,100-pair.assault);
  assert.ok(pair.assault>0&&pair.assault+pair.secondAssault<100);
  // In M15.30 the cut won 99 or 100 of the 100 June assaults on the
  // track, and all 100 in the tunnel. Preserve the benefit without a lock.
  assert.ok(pair.prepared>pair.waited&&pair.prepared<99);
  assert.ok(pair.drain>pair.drainWait&&pair.drain<100);
  assert.ok(pair.patrolled>pair.waited&&pair.patrolled<99);
  assert.ok(pair.augustCut>pair.augustPatrol&&pair.augustPatrol>pair.augustWait);
}

function range(values:number[]){
  return {min:Math.min(...values),mean:values.reduce((sum,n)=>sum+n,0)/values.length,max:Math.max(...values)};
}
console.log(JSON.stringify({seeds:economy.ignore.length,pairs,bestPassage,recovered,
  idleGold:range(economy.ignore),guardGold:range(economy.guard),recoverGold:range(economy.recover)}));
