import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {it,expect} from "vitest";
import {heroNames} from "../content";
import {autoStart,newTown,launchAndWait} from "../sim/town";
import {DEFAULT_ORDERS,runExpedition,type ExpeditionEvent} from "../sim/expedition";
import {ix} from "./game";
import {ReplayTimeline,replayMoments,TurnNote} from "./ReplayTimeline";

function entry(kind:ExpeditionEvent["kind"],text:string):ExpeditionEvent{
  return {kind,text,floor:1,room:2};
}
const witness=[entry("depart","Down the shaft"),entry("desert","Pell fled")];

it("uses the recorded cutoff even when the full account includes a later death",()=>{
  const full=[...witness,entry("wipe","A later death")];
  const log=full.slice(0,2);
  const html=renderToStaticMarkup(createElement(ReplayTimeline,{
    log,shown:2,departure:31,witness:"Pell",seek:()=>{},pause:()=>{}
  }));
  expect(html).toContain("End of account");
  expect(html).toContain('max="2"');
  expect(html).not.toContain("A later death");
  expect(replayMoments(log,31).at(-1)?.at).toBe(2);
});

it("indexes recorded fights, casualties and revivals without treating cover as a second fight",()=>{
  const log:ExpeditionEvent[]=[
    {...entry("fight","A fight"),monsters:[],hour:1},entry("fight","Trusted cover"),
    {...entry("combat","Down"),combat:{kind:"downed",round:3,text:"Down"}},
    {...entry("combat","Up"),combat:{kind:"revived",round:4,text:"Up"}},
  ];
  const marks=replayMoments(log,37);
  expect(marks.map(m=>m.at)).toEqual([1,3,4]);
  expect(marks[0]?.location).toContain("Day 37");
  expect(marks[2]?.location).toContain("Round 4");
});

it("distinguishes standing orders from a completed trip and preserves the actual health check",()=>{
  const town=autoStart(ix,newTown(ix,heroNames,4));
  town.orders.retreat={kind:"hero-hp-below",percent:90};
  const log=launchAndWait(ix,town,heroNames).trips[0]!.result.log;
  const turn=log.find(e=>e.turn)!;
  expect(turn.turn).toMatchObject({cause:"order",detail:expect.stringMatching(/\d+\/\d+ HP, below 90%/)});
  expect(turn.turn?.order).toContain("90%");
  const normal=runExpedition(ix,town.roster,{...DEFAULT_ORDERS,targetFloor:1,retreat:{kind:"never"}},4);
  expect(normal.log.find(e=>e.turn)?.turn?.cause).toBe("return");
});

it("does not invent a rule or a late discovery in an old recording",()=>{
  const event=entry("retreat","Heading home");
  const html=renderToStaticMarkup(createElement(TurnNote,{event}));
  expect(html).toContain(event.text);
  expect(html).not.toContain("Standing order");
  const raid=replayMoments([{...entry("raid","At the pit"),floor:0,room:0}],12);
  expect(raid[0]?.location).toBe("");
});

it("records the leader's threshold separately from the original order",()=>{
  const {roster}=autoStart(ix,newTown(ix,heroNames,4));
  const result=runExpedition(ix,roster,{...DEFAULT_ORDERS,targetFloor:1,
    retreat:{kind:"hero-hp-below",percent:75}},4,undefined,
    {leader:{id:roster[0]!.id,retreatEarly:20,disobey:{},desert:{}}});
  const turn=result.log.find(e=>e.turn)?.turn;
  expect(turn?.order).toContain("75%");
  expect(turn?.detail).toContain("95%");
});
