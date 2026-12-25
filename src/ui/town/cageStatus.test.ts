import {describe,expect,it} from "vitest";
import {heroNames} from "../../content";
import {autoStart,newTown,launch,repair,upgrade} from "../../sim/town";
import {cagePlan,dispatchCage,serviceInterval,setCage} from "../../sim/town/cage";
import {ix} from "../game";
import {cageStatus} from "./cageStatus";

function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.buildings["mine-cage"]=2;
  t.gold=1500;
  return t;
}

describe("Mine Cage at the pit",()=>{
  it("only shows completed landings and never opens controls at camp",()=>{
    const t=guild();
    delete t.buildings["mine-cage"];
    Object.assign(t.materials,{"iron-ore":30,"spider-silk":10,"deep-silver":10});
    expect(cageStatus(upgrade(ix,t,"mine-cage"))).toBeUndefined();
    t.buildings["mine-cage"]=1;
    expect(cageStatus(upgrade(ix,t,"mine-cage"))?.depth).toBe(1);
    expect(cageStatus(newTown(ix,heroNames,4,{camp:true}))).toBeUndefined();
  });

  it("shows only served fares and keeps cheaper landings available",()=>{
    const t=guild();
    t.orders.targetFloor=3;
    t.gold=6;
    expect(cagePlan(t).blocked).toBe("Short of operating gold");
    expect(cageStatus(t)).toMatchObject({fares:[5,12],reason:undefined});
    const urgent=setCage(t,"emergency");
    expect(cageStatus(urgent)).toMatchObject({fares:[8,18],risk:3,reason:"Short of operating gold"});
  });

  it("shows service due even when sealed and respects the free walk",()=>{
    const t=guild();
    t.cage={mode:"operational",trips:serviceInterval-1};
    dispatchCage(t,1,true);
    expect(cageStatus(t)?.wear).toBe("1 ride left");
    dispatchCage(t,2);
    const closed=setCage(t,"sealed");
    expect(cageStatus(closed)).toMatchObject({wear:"Service due",reason:"Shaft sealed",service:90});
    const serviced=setCage(closed,"service");
    expect(cageStatus(serviced)).toMatchObject({left:10,state:"Sealed"});
    expect(serviced.gold).toBe(closed.gold-90);
  });

  it("preserves a booked shaft's risk when sealed and removes it when fortified",()=>{
    const t=guild();
    const out=launch(ix,setCage(t,"emergency"),heroNames,"Party A");
    const sealed=setCage(out,"sealed");
    expect(cageStatus(sealed)?.risk).toBe(3);
    expect(cageStatus(setCage(sealed,"fortify"))?.risk).toBe(0);
  });

  it("routes damage and repairs to the building, never a missing control",()=>{
    const t=guild();
    t.damaged=["mine-cage"];
    t.damageGrade={"mine-cage":2};
    expect(cageStatus(t)).toMatchObject({state:"Damaged",target:"building-mine-cage"});
    expect(cageStatus(repair(ix,t,"mine-cage"))).toMatchObject({state:"Under repair",offline:true});
  });
});
