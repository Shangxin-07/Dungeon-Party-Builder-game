import { it, expect } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { autoStart, newTown } from "./town";
import { raiseTalk } from "./town/days";
import { eveningDay } from "./town/evenings";
import { rememberMaster } from "./town/loyalty";
import { venueVisit } from "./town/settlement";
import { conversations } from "../ui/tutorial/conversations";

const ix=indexLibrary(library);

// Control eligibility so an unrelated evening can't replace the scene under test.
// Count objects, pitches and choice lists separately. A new title alone isn't a new offer.
it.each([1,2,3,4,5])("checks the first rotation of recurring scenes in guild %i",seed=>{
  const t=autoStart(ix,newTown(ix,heroNames,seed));
  const h=t.roster[0]!, other=t.roster[1]!;
  const pay=new Set<string>();
  for(const alignment of ["good","neutral","evil"]) {
    h.alignment=alignment;
    for(let n=0;n<6;n++) {
      h.level=h.payLevel+ix.lib.town.raises.everyLevels;
      h.raiseAsk=undefined;
      raiseTalk(ix,t);
      const line=conversations(ix,t).find(e=>e.hero?.id===h.id && e.id.startsWith("morale-"));
      expect(line).toBeDefined();
      pay.add(line!.text);
      t.day+=3;
    }
  }
  expect(pay.size).toBe(18);
  t.evenings={last:0,speakers:[],recent:[],log:[]};
  t.records[h.id]!.trips=1;
  rememberMaster(t,h.id,1,"Prior favour");
  const favours=new Set<string>();
  for(let i=0;i<10;i++) {
    if(i){
      t.day+=59;
      eveningDay(ix,t,heroNames);
      expect(t.evenings.pending).toBeUndefined();
    }
    t.day+=i?1:16;
    eveningDay(ix,t,heroNames);
    expect(t.evenings.pending?.kind).toBe("gift");
    favours.add(t.evenings.pending!.text);
    delete t.evenings.pending;
  }
  expect(favours.size).toBe(10);
  t.buildings.library=1;
  const titles=new Set<string>(), choices=new Set<string>();
  for(let i=0;i<15;i++){
    t.day+=14;
    t.sceneCounts!.lastFavour=t.day;
    eveningDay(ix,t,heroNames);
    expect(t.evenings.pending?.kind).toBe("library");
    titles.add(t.evenings.pending!.title);
    choices.add(t.evenings.pending!.choices.join("|"));
    delete t.evenings.pending;
  }
  expect(titles.size).toBe(15);
  expect(choices.size).toBe(15);
  for(const [a,b] of [[h,other],[other,h]] as const)
    t.companions.bonds[a.id]=[{id:b.id,name:b.name,returns:2,last:t.day,floor:1,rescues:0}];
  const studies=new Set<string>();
  for(let i=0;i<10;i++) {
    expect(venueVisit(ix,t,h,other,1)).toBe(true);
    studies.add(t.stories!.memories![0]!.text);
  }
  expect(studies.size).toBe(10);
});
