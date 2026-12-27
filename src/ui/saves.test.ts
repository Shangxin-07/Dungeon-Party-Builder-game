import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {heroNames} from "../content";
import {newTown} from "../sim/town";
import {exportSave} from "../sim/save";
import {ix} from "./game";
import {adoptLegacySave,clearSlot,fileSize,inspectSlot,saveSlot,storageReport} from "./saves";

const guild=()=>newTown(ix,heroNames,4);
const data=new Map<string,string>();
const storage={
  get length(){return data.size;},
  key:(i:number)=>[...data.keys()][i]??null,
  getItem:(key:string)=>data.get(key)??null,
  setItem:(key:string,value:string)=>data.set(key,value),
  removeItem:(key:string)=>data.delete(key),
};
beforeEach(()=>{data.clear();vi.stubGlobal("localStorage",storage);});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

it("counts keys and other site data, credits replaced slots, and never writes probes",()=>{
  const t=guild();
  data.set("unrelated","🏮");
  data.set("dpb-slot-1","old");
  const before=[...data];
  const report=storageReport(t);
  const length=exportSave(t,new Date(0)).length;
  expect(report.used).toBe("unrelated🏮dpb-slot-1old".length);
  expect(report.slots[0]!.projected).toBe(report.used!+length-3);
  expect(report.slots[1]!.projected).toBe(report.used!+length+"dpb-slot-2".length);
  expect([...data]).toEqual(before);
  expect(fileSize("🏮")).toBe("4 B");
  expect(fileSize("a".repeat(1024*1024))).toBe("1.00 MiB");
});

it("keeps the original on an interrupted legacy migration and upgrades safely on retry",()=>{
  const t=guild();
  const raw=JSON.stringify(t);
  data.set("dpb-town",raw);
  vi.spyOn(storage,"setItem").mockImplementationOnce(()=>{throw new DOMException("Full","QuotaExceededError");});
  expect(adoptLegacySave()?.day).toBe(t.day);
  expect(data.get("dpb-town")).toBe(raw);
  expect(inspectSlot(1).state).toBe("empty");
  adoptLegacySave();
  expect(inspectSlot(1).state).toBe("ok");
  expect(data.has("dpb-town")).toBe(false);
});

it("never replaces a damaged slot during adoption or loses a blocked deletion",()=>{
  data.set("dpb-town",JSON.stringify(guild()));
  data.set("dpb-slot-1","");
  adoptLegacySave();
  expect(inspectSlot(1).state).toBe("unreadable");
  expect(data.has("dpb-town")).toBe(true);
  vi.spyOn(storage,"removeItem").mockImplementationOnce(()=>{throw new Error("Denied");});
  expect(clearSlot(1)).toBe(false);
  expect(data.has("dpb-slot-1")).toBe(true);
});

it("reports restricted storage separately from a full slot and recovers without clearing it",()=>{
  const t=guild();
  data.set("dpb-slot-1","original");
  vi.spyOn(storage,"key").mockImplementationOnce(()=>{throw new Error("Denied");});
  expect(storageReport(t).used).toBeUndefined();
  vi.spyOn(storage,"setItem").mockImplementationOnce(()=>{throw new DOMException("Denied","SecurityError");})
    .mockImplementationOnce(()=>{throw new DOMException("Full","QuotaExceededError");});
  expect(saveSlot(1,t)).toBe("blocked");
  expect(saveSlot(1,t)).toBe("quota");
  expect(data.get("dpb-slot-1")).toBe("original");
  expect(saveSlot(1,t)).toBeUndefined();
  expect(inspectSlot(1).state).toBe("ok");
});
