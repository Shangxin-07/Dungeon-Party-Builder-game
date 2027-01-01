// Four departures from the same guild. The reserve pair makes the same
// full-fee bid on the same day in every branch. Play and reload each morning.
import assert from "node:assert/strict";
import {heroNames} from "../src/content";
import {exportSave,importSave} from "../src/sim/save";
import {autoStart,newTown,rest,type TownState} from "../src/sim/town";
import {commission} from "../src/sim/town/commissionBoard";
import {influence,localTie} from "../src/sim/town/localTies";
import {dispatchOverland,previewOverland,type Dispatch,type Order} from "../src/sim/town/overland";
import {toggleParty} from "../src/sim/town/parties";
import {ix} from "../src/ui/game";

const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
const options=[
  {choice:undefined,days:0,trust:0,reputation:1,points:0},
  {choice:"keeper",days:1,trust:2,reputation:-1,points:-3},
  {choice:"neighbour",days:1,trust:-1,reputation:2,points:-3},
  {choice:"both",days:2,trust:1,reputation:1,points:3}
] as const;

for(const [seed,day] of [[4,22],[17,22],[42,8]] as const){
  let base=autoStart(ix,newTown(ix,heroNames,seed));
  base.gold=1500;
  Object.assign(base.buildings,{palisade:5,gate:4});
  const reserve=base.party.slice(2);
  for(const id of reserve)base=toggleParty(ix,base,id);
  const {job,destination,week,place}=commission(seed,day);
  const escort:Order={job:"escort",destination,avoidFords:false};
  const bid:Order={job,destination,avoidFords:false,commission:{week,mode:"bid",discount:0}};
  const ordinary=previewOverland(ix,base,escort).trip;
  let reference:Dispatch|undefined;
  for(const {choice,days,trust,reputation,points} of options){
    const order=choice?{...escort,local:{choice,index:0}}:escort;
    const {trip}=previewOverland(ix,base,order);
    assert.equal(trip.back,ordinary.back+days);
    assert.equal(trip.expenses,ordinary.expenses+days*trip.crew.length);
    assert.equal(trip.fee,ordinary.fee);
    assert(trip.back<=day);
    let t=reload(dispatchOverland(ix,base,order));
    for(const id of reserve)t=toggleParty(ix,t,id);
    while(t.day<day){
      if(t.day<trip.back)assert.equal(localTie(t,destination).history.length,0);
      t=reload(rest(ix,t,heroNames));
    }
    const link=localTie(t,destination);
    assert.deepEqual(Object.keys(t.localTies!),[destination]);
    assert.equal(link.trust,trust);
    assert.equal(link.reputation,reputation);
    assert.equal(link.count,Number(!!choice));
    assert.equal(influence(link),points);
    assert.equal(link.history.length,1);
    const memory=link.history[0]!;
    assert.equal(memory.day,trip.back);
    assert.deepEqual(memory.crew,trip.crew);
    assert.deepEqual(memory.names,trip.names);
    assert.equal(memory.choice,choice);
    assert.deepEqual(link.lastChoice,choice?memory:undefined);
    assert.deepEqual(t.guildTies,base.guildTies);
    assert.deepEqual(t.leadership,base.leadership);

    const quote=previewOverland(ix,t,bid);
    assert.equal(quote.block,undefined);
    assert.deepEqual(quote.trip.crew,reserve);
    reference??=quote.trip;
    assert.deepEqual(quote.trip,reference);
    const decision=quote.decision!;
    assert.equal(decision.influence??0,points);
    // Highwick starts tied, Fallowstead six behind, Crowstead three ahead.
    const won=seed===4?points>0:seed===42&&points>=0;
    assert.equal(decision.result,won?"won":"lost");
    const sent=reload(dispatchOverland(ix,t,bid));
    assert.deepEqual(sent.overland!.decisions![0],decision);
    assert.equal(sent.overland!.active.length,Number(won));
    assert.deepEqual(localTie(sent,destination),link);
    console.log(JSON.stringify({seed,place,choice:choice??"ordinary",crew:trip.names,back:trip.back,
      expenses:trip.expenses,memory:memory.text,trust,reputation,points,day,bidders:quote.trip.names,bid:decision.message}));
  }
}
