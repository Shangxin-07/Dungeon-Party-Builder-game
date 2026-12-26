import {expect,it} from "vitest";
import {heroNames} from "../../content";
import {exportSave,importSave} from "../../sim/save";
import {autoStart,dismiss,newTown} from "../../sim/town";
import {retire,retireAt,serviceNotice,settlementDay,visitRetiree,visitors,weeklyBenefit} from "../../sim/town/settlement";
import {ix} from "../game";
import {townHistory} from "./remembrance";

function fixture(){
  const t=autoStart(ix,newTown(ix,heroNames,1));
  const h=t.roster[0]!,x=t.roster[1]!;
  t.records[h.id]!.trips=25;
  t.buildings.blacksmith=1;
  t.companions.bonds[h.id]=[{id:x.id,name:x.name,returns:6,rescues:0,last:t.day,floor:2}];
  return {t,h,x};
}

it("gives separate advance and eligibility reminders without compelling retirement",()=>{
  const {t,h}=fixture(),record=t.records[h.id]!;
  record.trips=retireAt(t,h)-3;
  expect(serviceNotice(t)).toBeUndefined();
  record.trips++;
  expect(serviceNotice(t)).toMatchObject({phase:"soon",left:2});
  record.retirementSeen="soon";
  expect(serviceNotice(t)).toBeUndefined();
  record.trips+=2;
  expect(serviceNotice(t)).toMatchObject({phase:"ready",left:0});
  record.retirementSeen="ready";
  expect(serviceNotice(t)).toBeUndefined();
  expect(t.roster).toContain(h);
});

it("records a keepsake and weekly reunion without spending gold or inventing returns",()=>{
  const {t,h,x}=fixture();
  const u=importSave(ix,exportSave(retire(t,h.id,"Blacksmith"),new Date(0)));
  expect(u.gold).toBe(t.gold);
  const veteran=u.settlement!.retired[0]!;
  expect(veteran.guest?.name).toBe(x.name);
  expect(veteran.farewell).toContain("6 trips");
  expect(veteran.gift).toContain("stamp");
  expect(u.records[x.id]?.diary?.[0]?.words).toContain("stamp");
  expect(()=>visitRetiree(u,h.id,x.id)).toThrow();
  u.day+=7;
  u.damaged.push("blacksmith");
  expect(()=>visitRetiree(u,h.id,x.id)).toThrow();
  u.damaged=[];
  expect(visitors(u,h.id)).toHaveLength(1);
  expect(()=>visitRetiree(u,h.id,u.roster[1]!.id)).toThrow();
  const bands=u.materials["iron-bands"]??0;
  settlementDay(ix,u);
  expect(u.materials["iron-bands"]).toBe(bands+weeklyBenefit(u,h,"Blacksmith"));
  const v=visitRetiree(u,h.id,x.id);
  expect(v.records[x.id]?.diary?.[0]?.words).toContain(h.name);
  expect(v.records[h.id]?.diary?.[0]?.words).toContain(x.name);
  expect(v.companions.bonds[h.id]![0]!.returns).toBe(6);
  expect(()=>visitRetiree(v,h.id,x.id)).toThrow();
  v.day+=7;
  expect(visitRetiree(v,h.id,x.id).settlement!.retired[0]!.reunion?.count).toBe(2);
});

it("distinguishes a guild presentation, dismissal and a death in the history",()=>{
  const {t,h,x}=fixture();
  t.companions.bonds[h.id]=[];
  const u=dismiss(ix,retire(t,h.id,"Blacksmith"),x.id);
  expect(u.settlement!.retired[0]!.guest).toBeUndefined();
  expect(u.memorial).toEqual([]);
  const lines=townHistory(u).map(e=>e.text).join(" ");
  expect(lines).toContain(h.name+" retired");
  expect(lines).toContain(x.name+" was dismissed");
  expect(lines).not.toContain("died");
});
