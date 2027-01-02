import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {downloadMonth,readMonth,writeMonth} from "./storage";

const data=new Map<string,string>();
const storage={
  getItem:(key:string)=>data.get(key)??null,
  setItem:(key:string,value:string)=>data.set(key,value),
};
const slot="dpb-monthly-trial";
beforeEach(()=>{
  data.clear();
  data.set("dpb-active-slot","2");
  data.set("dpb-slot-2","daily save");
  vi.stubGlobal("localStorage",storage);
});
afterEach(()=>{
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("replaces only the trial, once per action, and refuses a stale tab",()=>{
  const daily=new Map(data),writes=vi.spyOn(storage,"setItem");
  expect(readMonth()).toBeNull();
  expect(writeMonth(null,"orders")).toBeUndefined();
  const original=readMonth();
  expect(writeMonth(original,"emergency")).toBeUndefined();
  expect(writeMonth(original,"report")).toBe("conflict");
  expect(writeMonth(null,"restart")).toBe("conflict");
  expect(writes).toHaveBeenCalledTimes(2);
  expect(data).toEqual(daily.set(slot,"emergency"));
});

it("keeps the previous checkpoint through blocked reads, failed writes and retries",()=>{
  data.set(slot,"orders");
  const before=new Map(data);
  const denied=()=>{throw new DOMException("Denied","SecurityError");};
  vi.spyOn(storage,"getItem").mockImplementationOnce(denied).mockImplementationOnce(denied);
  expect(readMonth()).toBeNull();
  expect(writeMonth(null,"restart")).toBe("blocked");
  vi.spyOn(storage,"setItem").mockImplementationOnce(denied)
    .mockImplementationOnce(()=>{throw new DOMException("Full","QuotaExceededError");})
    .mockImplementationOnce(()=>{throw new Error("IO failure");});
  for(const failure of ["blocked","quota","unknown"]){
    expect(writeMonth("orders","report")).toBe(failure);
    expect(data).toEqual(before);
  }
  expect(writeMonth("orders","report")).toBeUndefined();
  expect(readMonth()).toBe("report");
});

it.each(["","{damaged 🏮\n"])("preserves unreadable trial bytes for download",async raw=>{
  data.set(slot,raw);
  expect(readMonth()).toBe(raw);
  expect(writeMonth(null,"restart")).toBe("conflict");
  vi.useFakeTimers();
  const create=vi.spyOn(URL,"createObjectURL").mockReturnValue("blob:trial");
  const revoke=vi.spyOn(URL,"revokeObjectURL").mockImplementation(()=>{});
  const link={download:"",href:"",click:vi.fn()};
  vi.stubGlobal("document",{createElement:()=>link});
  downloadMonth(readMonth()!);
  expect(link.click).toHaveBeenCalledOnce();
  expect(link.download).toBe("dungeon-party-monthly.json");
  expect(link.href).toBe("blob:trial");
  const blob=create.mock.calls[0]![0];
  expect(blob instanceof Blob&&await blob.text()).toBe(raw);
  vi.runAllTimers();
  expect(revoke).toHaveBeenCalledWith("blob:trial");
  expect(readMonth()).toBe(raw);
});
