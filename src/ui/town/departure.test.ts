import {expect,it,vi} from "vitest";
import {campaignNames} from "../../content/names";
import {autoStart,newTown} from "../../sim/town";
import * as confirm from "../Confirm";
import {ix} from "../game";
import {confirmDeparture} from "./departure";

it("keeps standing conditions accessible without treating each ordinary dispatch as a danger",async()=>{
  const t=autoStart(ix,newTown(ix,campaignNames,4));
  const [a,b]=t.roster;
  t.party=[a!.id,b!.id];
  a!.alignment="good";
  b!.alignment="evil";
  t.posts.salvage=[a!.id];
  t.buildings["mine-cage"]=1;
  t.cage={mode:"operational",trips:10};
  t.orders.mission="scout";
  const ask=vi.spyOn(confirm,"askConfirm").mockResolvedValue(true);
  try{
    await confirmDeparture(t,()=>{},new Set());
    const regular=ask.mock.calls[0]![0];
    expect(regular.ok).toBe("Send party");
    expect(regular.danger).toBe(false);
    expect(regular.notes?.join(" ")).toContain("Expected home day");
    expect(regular.conditions?.map(c=>c.label)).toEqual(["Salvage unstaffed","Divided crew"]);
    regular.checks!.find(c=>c.label.includes("Walk on floor 1"))!.onChange(false);
    const revised=regular.preview!();
    expect(revised.danger).toBe(false);
    expect(revised.conditions?.at(-1)?.label).toBe("Walking · Winch needs service");

    a!.morale=20;
    t.dungeon.floors[1]!.population=35;
    t.dungeon.pressure={charge:0,waves:2,pending:{floor:2,siege:true,due:t.dungeon.days}};
    await confirmDeparture(t,()=>{},new Set());
    const urgent=ask.mock.calls[1]![0];
    expect(urgent.ok).toBe("Send anyway");
    expect(urgent.danger).toBe(true);
    expect(urgent.notes?.join(" ")).toMatch(/Divided.*Siege.*Expected home day/);
    expect(urgent.conditions?.some(c=>c.label==="Divided crew")).toBe(false);
  }finally{
    ask.mockRestore();
  }
});
