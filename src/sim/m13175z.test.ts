import {expect,it} from "vitest";
import {library,heroNames} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown} from "./town";
import {importSave,exportSave} from "./save";
import {specialist,heldItem,pendingTrade,placeTrade,reserveItem,tradeOffer} from "./town/services";
import {addNewFloors} from "./dungeon";
import {studyOptions} from "./town/research";
import {ledgerFor,note,morningMessages,conversations} from "../ui/tutorial/conversations";

const load=(t:ReturnType<typeof guild>)=>importSave(ix,exportSave(t,new Date(0)));
const ix=indexLibrary(library);
function guild(day=22){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=3000;
  t.day=day;
  t.buildings.market=1;
  t.buildings.blacksmith=2;
  t.fieldwork={returns:{5:1},reports:[]};
  return t;
}

for(const start of [3,4,5]){
  it("rotates twelve offers and preserves old receipts for trader "+start,()=>{
    const stock=new Set<string>();
    for(let visit=0;visit<12;visit++){
      const week=start+3*visit,t=guild(week*7+1);
      const shop=specialist(ix,t),q=tradeOffer(ix,t,"fitted");
      expect(ix.item(shop.item).name).toBeTruthy();
      expect(ix.item(q.item!).name).toBeTruthy();
      stock.add(shop.item);
      if(visit!==1)continue;
      const held=load(reserveItem(ix,t)),ordered=load(placeTrade(ix,t,"fitted",week));
      expect(heldItem(ix,held)?.shop.item).toBe(shop.item);
      expect(pendingTrade(ix,ordered)?.item).toBe(q.item);
      delete held.reservation!.rotation;
      delete ordered.specialOrder!.rotation;
      const old=guild(start*7+1);
      expect(heldItem(ix,load(held))?.shop.item).toBe(specialist(ix,old).item);
      expect(pendingTrade(ix,load(ordered))?.item).toBe(tradeOffer(ix,old,"fitted").item);
    }
    expect(stock.size).toBe(12);
  });
}

it("keeps stories and replies through repeated reminders, separating deliveries from offers",()=>{
  const first={id:"tale-1",name:"Ash",title:"Home",text:"Back",day:1};
  const reply={...first,id:"offers-1",reply:"Yes"};
  let book=note(note(ledgerFor(guild()),first),reply);
  for(let day=2;day<=100;day++)for(const kind of ["offers","offers-soon","perks","perks"])
    book=note(book,{...first,day,id:kind+"-"+day});
  expect(book.journal).toHaveLength(14);
  expect(book.journal.slice(0,2)).toEqual([first,reply]);
  expect(book.journal.slice(-3).map(l=>l.id)).toEqual(["offers-100","offers-soon-100","perks-100"]);
});

it("shows one actionable morning kit check with each affected hero",()=>{
  const t=guild();
  t.party=t.roster.map(h=>h.id);
  t.orders.targetFloor=9;
  for(const h of t.roster){h.row="front";delete h.equipment.armor;}
  const raw=conversations(ix,t).filter(m=>m.id.startsWith("gear-"));
  expect(raw.length).toBeGreaterThan(1);
  const cards=morningMessages(ix,t).filter(m=>m.id.startsWith("kit-review-")||m.id.startsWith("gear-"));
  expect(cards).toHaveLength(1);
  expect(cards[0]!.action?.target).toBe("party-kit");
  for(const m of raw)expect(cards[0]!.text).toContain(m.hero!.name);
});

it("distinguishes each Kiln study for the ninth seal",()=>{
  const t=guild();
  for(const h of library.hearts)if(h.floor<10){
    t.dungeon.hearts[h.id]={reached:1,shut:{day:1,by:"Review"}};
    addNewFloors(ix,t.dungeon);
  }
  const labels=studyOptions(ix,t).map(o=>o.label).filter(l=>l.includes("Search floor 10")&&l.includes("floor 9 seal"));
  expect(labels.length).toBeGreaterThan(1);
  expect(new Set(labels).size).toBe(labels.length);
});
