import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {expect,it} from "vitest";
import {heroNames} from "../../content";
import {autoStart,newTown,addParty} from "../../sim/town";
import {rememberMaster} from "../../sim/town/loyalty";
import {ix} from "../game";
import {companionsFor} from "./Companions";
import {PersonalityPanel,RelationshipsPanel,requestsFor} from "./PersonalPanels";
import {alignmentForecast} from "./Outlook";

function fixture(){
  const start=autoStart(ix,newTown(ix,heroNames,5));
  start.party=start.roster.slice(0,3).map(h=>h.id);
  const town=addParty(ix,start);
  const h=town.roster[0]!,peer=town.roster[1]!;
  h.alignment="good";
  peer.alignment="evil";
  town.roster[2]!.alignment="good";
  h.contacts={[peer.id]:"old friend"};
  town.companions.bonds[h.id]=[{id:peer.id,name:peer.name,returns:7,relationship:"friends",last:5,floor:2,rescues:1,savedOn:4}];
  return {town,h,peer};
}

it("merges a pre-guild tie with the bond by ID and keeps a namesake's loss separate",()=>{
  const {town,h,peer}=fixture();
  town.companions.bonds[h.id]!.push({id:"fallen",name:peer.name,returns:2,rescues:0,last:2,floor:1,lost:2});
  const rows=companionsFor(town,h);
  expect(rows.filter(row=>row.id===peer.id)).toHaveLength(1);
  const friend=rows.find(row=>row.id===peer.id)!;
  expect(friend.tie?.tie.id).toBe("contact");
  expect(friend.bond?.savedOn).toBe(4);
  expect(rows.find(row=>row.id==="fallen")?.peer).toBeUndefined();
});

it("uses actual crew friction and separates it from recorded morale",()=>{
  const {town,h,peer}=fixture();
  h.moraleLog=[{day:4,amount:-3,reason:"left behind"}];
  const estimate=alignmentForecast(town.roster.slice(0,3),town.leader,town)(h);
  expect(estimate.friend?.id).toBe(peer.id);
  const html=renderToStaticMarkup(createElement(PersonalityPanel,{town,h}));
  expect(html).toContain("left behind");
  expect(html).toContain("One day less friction if "+peer.name);
  expect(html).toContain("After the pit");
});

it("shows an outstanding promise to both heroes without leaking actions to a read-only sheet",()=>{
  const {town,h,peer}=fixture();
  rememberMaster(town,h.id,-4,"Denied leave");
  town.companions.requests.push({id:"pending",day:2,who:h.id,friend:peer.id,name:peer.name,reason:"Shared watch",state:"accepted",target:3});
  const before=structuredClone(town);
  for(const hero of [h,peer]){
    const html=renderToStaticMarkup(createElement(RelationshipsPanel,{town,h:hero}));
    expect(html).toContain("Shared watch");
    expect(html).toContain("Raise the target floor");
    expect(html).not.toContain("Cancel promise");
    expect(html).not.toContain("Send a letter home");
    expect(html.includes("Denied leave")).toBe(hero===h);
  }
  expect(town).toEqual(before);
  town.companions.requests[0]!.answered=3;
  expect(requestsFor(town,h.id)).toHaveLength(0);
  expect(requestsFor(town,peer.id)).toHaveLength(0);
});
