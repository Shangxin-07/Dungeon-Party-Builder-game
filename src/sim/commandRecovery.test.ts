import { expect, it, vi } from "vitest";
import { heroNames, library } from "../content";
import { DEFAULT_ORDERS } from "./expedition";
import { Expedition } from "./expedition/run";
import { commandWarnings, doubtLeft, partyCommand } from "./leadership";
import { indexLibrary } from "./library";
import { createRng } from "./rng";
import { autoStart, launch, newTown, setLeader } from "./town";
import { homecoming } from "./town/homecoming";

const ix=indexLibrary(library);
function fixture() {
  const t=autoStart(ix,newTown(ix,heroNames,1),["fighter","scout","mage","fighter"]);
  const party=t.party.map(id=>t.roster.find(h=>h.id===id)!);
  for(const h of party) h.alignment="neutral";
  const first=party[0]!, second=party[1]!;
  first.lead={trips:10,points:80,streak:0,traits:[{id:"doubted",day:1,party:"A",left:3}]};
  return {town:setLeader(ix,t,first.id),party,first,second};
}

class Trial extends Expedition {
  protected looksBad(){return true;}
  fightCheck() { this.desertions(["goblin"]); }
  order(n:number) { this.depth=n; return this.unruly(); }
  get commander() { return this.extras.leader; }
  get departures() { return this.deserters; }
  changeLeader(id:string) { this.extras.leader!.id=id; }
}

it("doesn't reroll loyal followers on deeper floors or when command changes",()=>{
  const {party,first,second}=fixture();
  const chance=vi.fn(()=>false);
  const risks={[second.id]:0.2};
  const trip=new Trial(ix,party,DEFAULT_ORDERS,{...createRng(1),chance},undefined,
    {leader:{id:first.id,desert:risks,disobey:risks}});
  trip.fightCheck();
  trip.order(1);
  trip.changeLeader(party[2]!.id);
  trip.fightCheck();
  trip.order(1);
  expect(chance).toHaveBeenCalledTimes(2);
  trip.order(2);
  trip.order(1);
  trip.fightCheck();
  expect(chance).toHaveBeenCalledTimes(3);
});

it("records the commander and frees capacity before the next bad fight",()=>{
  const {party,first,second}=fixture();
  first.lead!.traits=[];
  const trial=new Trial(ix,party,DEFAULT_ORDERS,createRng(1),undefined,
    {leader:{id:first.id,deputy:party[2]!.id,desert:{[second.id]:1},disobey:{[second.id]:1}}});
  trial.fightCheck();
  expect(trial.departures[0]).toMatchObject({id:second.id,commander:first.id});
  expect(trial.commander).toMatchObject({desert:{},disobey:{},deputy:party[2]!.id});
});

it("shows combined risk for a single group check and explains rebuilding trust",()=>{
  const {first,party}=fixture();
  for(const h of party) h.morale=50;
  const c=partyCommand(ix,party,first.id);
  expect(Object.values(c.desert)).toEqual([.025,.025,.025]);
  const text=commandWarnings(ix,party,first.id).join(" ");
  expect(text).toContain("together · 7.3%");
  expect(text).toContain("once per trip");
  expect(text).toContain("counts as two trips");
});

it.each([0,1])("awards accelerated recovery only for orderly returns (%i refusals)",refusals=>{
  const {town,first}=fixture();
  const t=launch(ix,town,heroNames);
  const o=t.outings[0]!;
  expect(o.result.outcome).toBe("returned");
  o.result.disobeyed=refusals;
  homecoming(ix,t,o);
  expect(doubtLeft(t.roster.find(h=>h.id===first.id)!)).toBe(refusals?2:1);
  expect(t.news.some(n=>n.text.includes("earning back"))).toBe(true);
});

it.each([true,false])("tracks the acting leader separately after a handover (desertion %s)",deserted=>{
  const {town,first,second,party}=fixture();
  first.lead!.traits=[];
  second.lead={trips:8,points:20,streak:0,traits:deserted?[]:[{id:"doubted",day:1,party:"A",left:1}]};
  const t=launch(ix,town,heroNames);
  const o=t.outings[0]!, r=o.result;
  r.leaderFell=true;
  r.log.push({...r.log[0]!,kind:"leader",handover:{from:first.id,to:second.id,used:2,limit:6,unrest:0}});
  if(deserted) {
    const h=party[3]!;
    r.party=r.party.filter(x=>x.id!==h.id);
    r.deserters=[{commander:second.id,id:h.id,name:h.name,hero:h,home:true,left:1,back:2,saw:1,from:"goblin",floor:1,room:1}];
  }
  homecoming(ix,t,o);
  const acting=t.roster.find(h=>h.id===second.id)!;
  expect(doubtLeft(acting)).toBe(deserted?3:0);
  expect(acting.lead!.trips).toBe(8);
  expect(doubtLeft(t.roster.find(h=>h.id===first.id)!)).toBe(0);
});
