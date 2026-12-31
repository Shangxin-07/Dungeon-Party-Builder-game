import { approach, pursuits } from "./town/threads";
import {otherTrails} from "./otherTrails";
import {draw} from "./town/episodes";
import type { Hero } from "./hero";
import type { Index } from "./library";
import type { ExpeditionResult } from "./expedition";
import type { TownState } from "./town/state";
import { edit, news } from "./town/internal";
import { awaySet } from "./town/read";

export interface Rival {
  monster:string;
  name:string;
  floor:number;
  meetings:number;
  defeated?:boolean;
}
const alternateBonus:Record<string,"evasion"|"initiative"|"accuracy"|"resist">={
  "temple-orphan":"resist","goblin-raised":"initiative","miners-child":"accuracy",
  "disgraced-noble":"resist",deserter:"evasion",farmhand:"initiative",
  "grave-digger":"resist",hunter:"evasion",pilgrim:"evasion",scholar:"accuracy",
  sellsword:"accuracy",smuggler:"initiative"
};
export interface Legacy {
  branch?:number;
  stage:number;
  sets:Record<number,number>;
  worn?:number;
  relic?:{bonus?:"attack"|typeof alternateBonus[string];name:string; day:number; trips:number; kills:number};
}

// A clue, a second expedition to follow it and one last trip to bring it home.
type Trail = [number,string,string,string,string];
const paths:Record<string,Trail>={
  "temple-orphan":[2,"Find the bell from the old chapel","Someone stitched my temple’s knot into a bell rope.","The bell still hangs above a door too small for me.","First Prayer"],
  "goblin-raised":[2,"Trace the warren’s lost family","I know those teeth marks. We used to race to finish supper.","Three cuts in the lintel. My height is still there.","Little Fang"],
  "miners-child":[5,"Find the last shift","Dad’s tally mark. He made the same one on our gate.","The shift book says he stayed to turn the winch.","Last Shift"],
  "disgraced-noble":[2,"Recover the family seal","Our crest turned up on a forged note.","I found the mould. Half those debts were never ours.","Honest Debt"],
  deserter:[2,"Account for the missing patrol","My old colours were tied around a pick.","They deserted too. They left a map for the rest of us.","Free March"],
  farmhand:[2,"Follow the stolen grain","That sack bears our miller’s mark.","They planted the grain down here. It grew.","Second Harvest"],
  "grave-digger":[3,"Put a name to an empty grave","I know my own coffin nails.","The name was scratched inside the lid.","Quiet Earth"],
  hunter:[2,"Track the white hind","A white hair caught in a split timber.","Twin slots in soft clay. There’s a calf now.","Soft Step"],
  pilgrim:[3,"Recover the shrine offering","I found wax from a pilgrim’s taper.","The offering bowl was full of miners’ buttons.","Small Mercies"],
  scholar:[2,"Finish the missing survey","I recognise the hand in these margins.","The map makes sense if you hold it to a lamp.","True North"],
  sellsword:[2,"Collect the company’s last pay","I found a pay chit with our captain’s thumbprint.","The strongbox held a letter for each of us.","Last Wage"],
  smuggler:[4,"Reopen the coast road","A salt stain on the low wall. The tide reaches here.","The customs men missed a whole landing stage.","Low Tide"],
};
const endings:Record<string,string>={
  "temple-orphan":"I rang the bell for morning prayer. Someone down there rang back.",
  "goblin-raised":"I cut a new line above the old one. They’ll know I came home.",
  "miners-child":"I found Dad’s winch pin. The others scratched their thanks into the brass.",
  "disgraced-noble":"I sent the mould to the magistrate. The real debts are mine to pay.",
  deserter:"I rubbed out the trail behind them. Nobody else will find that patrol.",
  farmhand:"I sent a handful of seed home. Enough to save the strain. A whole field will take more.",
  "grave-digger":"I carved the name into the headstone before supper.",
  hunter:"I covered their tracks. Let the little one grow.",
  pilgrim:"I left a button too. My coat hangs a little crooked now.",
  scholar:"I inked in the last passage. I’ll leave the first copy with the guild.",
  sellsword:"I delivered the letters. I kept the empty box.",
  smuggler:"I left a lantern in the window. The first boat came in at dusk.",
};
export function trail(h:Pick<Hero,"backstory"|"legacy">&{branch?:number}){
  const [floor,title,clue,proof,name]=paths[h.backstory]??paths.scholar!;
  const alt=otherTrails[h.backstory];
  const branch=h.branch??h.legacy?.branch??0;
  // Parity still selects the original relic. Values 0 and 1 are legacy saves.
  const path=pursuits[Math.floor(branch/2)-1];
  const expand=(clue:string,proof:string,ending:string|undefined)=>path?
    {clue:clue+" "+path[0],proof:proof+" "+path[1],ending}:{clue,proof,ending};
  if(branch%2===1&&alt){
    const [title,clue,proof,name,ending]=alt;
    return {floor,title,name,...expand(clue,proof,ending)};
  }
  return {floor,title,name,...expand(clue,proof,endings[h.backstory]??endings.scholar)};
}
export const collections=[
  ["Pitlight","A wick still smoulders in an abandoned lamp."],
  ["Burrow","A toy cart rolls back when I let go."],
  ["Pallbearer","Every skull faces the same doorway."],
  ["Tidewatch","A brass tide gauge marks a flood above my head."],
  ["Last Lantern","The shift bell rings when the lift moves."],
  ["Wardkeeper","My shadow climbed a step before I did."],
  ["Coalheart","Someone drew a garden in charcoal."],
  ["Prism","The crystals showed me an older face."],
  ["Ashwalker","A boot print glowed beneath the ash."],
  ["Kilnborn","A hammer struck the anvil with nobody there."],
] as const;
export const pieces=["clasp","cord","mantle"];
export const bonus=(floor:number)=>floor%2?"evasion":"attack";

export function note(t:TownState,id:string,words:string,milestone=true){
  const record=t.records[id];
  if(!record)return;
  const entries=record.diary??=[];
  entries.unshift({day:t.day,words,milestone});
  // Keep permanent milestones and the latest 24 routine entries.
  let routine=0;
  record.diary=entries.filter(e=>e.milestone||++routine<=24);
}

export function wearSet(t:TownState,id:string,floor:number){
  const h=t.roster.find(x=>x.id===id);
  if(!h?.legacy||awaySet(t).has(id)||h.legacy.sets[floor]!==3)return t;
  const next=edit(t);
  next.roster.find(x=>x.id===id)!.legacy!.worn=floor;
  return next;
}

export function chronicle(ix:Index,t:TownState,h:Hero,result:ExpeditionResult,kills:number){
  const rec=t.records[h.id]!;
  const life=h.legacy??={stage:0,sets:{}} as Legacy;
  const rooms=new Set(result.log.filter(e=>e.kind==="room"&&e.floor>0).map(e=>e.floor));
  const announce=(words:string)=>{
    note(t,h.id,words);
    news(t,h.name+" · "+words,"story");
  };
  // Leave ordinary shifts factual. Record the reported outcome even on a retreat.
  const details = [
    result.outcome==="retreated" ? "We turned back." : "",
    result.stoneSet ? "We set the Seal Stone below floor "+result.stoneSet.floor+"." : "",
    result.core ? (result.core.shut ? "We stilled the heart." : "We reached the heart.") : "",
    result.shards?.length ? "Shards found · "+result.shards.length+"." : "",
    result.bodies?.length ? "We carried home the dead · "+result.bodies.map(b=>b.hero.name).join(", ")+"." : "",
  ].filter(Boolean);
  note(t,h.id,[`Trip ${rec.trips} · Floor ${result.deepestFloor} · ${kills} ${kills===1?"kill":"kills"}.`,...details].join(" "),rec.trips===1);
  for(const lost of result.party??[])if(lost.condition==="dead")
    note(t,h.id,lost.name+" died on our trip. "+[
      "I kept looking back for them.", "I counted the packs twice at the gate.", "I had to tell the clerk. I made them put the pen down first.",
      "Nobody spoke on the way up.", "I still have the last bit of bread we shared.", "I wish I could remember the last thing I said."
    ][Math.max(0,result.party!.findIndex(x=>x.id===h.id))%6]);
  for(const saved of result.rescued??[])note(t,h.id,"We brought "+saved.name+" out alive.");
  for(const e of result.log)if(e.rivalHero===h.id)note(t,h.id,e.text);
  if(h.inherited){
    h.inherited.trips++;
    h.inherited.kills+=kills;
    if(rec.received&&!rec.received.heir)rec.received.relic={...h.inherited};
  }
  if(life.relic){
    life.relic.trips++;
    life.relic.kills+=kills;
    rec.bequest = {relic:{...life.relic}};
    if(life.relic.trips===1)note(t,h.id,"First outing wearing "+life.relic.name+".");
  }
  for(const floor of rooms){
    const set=collections[floor-1],count=life.sets[floor]??0;
    if(!set||count>=3)continue;
    life.sets[floor]=count+1;
    note(t,h.id,`${ix.floor(floor).name} · ${count===0?set[1]+" ":""}Found the ${set[0]} ${pieces[count]}.`);
    if(count===2){
      life.worn??=floor;
      announce(set[0]+" set complete. "+(life.worn===floor?"Wearing it now.":"Available to wear."));
    }
  }
  if(rec.unfinishedTrail?.heir)return;
  if(!life.stage&&rooms.has(1)&&life.branch===undefined){
    life.branch=draw(t,"trail-"+h.backstory,2)+2*(1+approach(t,h,"trail/"+h.backstory));
  }
  const path=trail(h);
  if(life.stage===0&&rooms.has(1)){
    life.stage=1;
    rec.unfinishedTrail={name:h.name,backstory:h.backstory,branch:life.branch,stage:1};
    announce(path.clue+" When we’re ready, I’ll look on floor "+path.floor+" in "+ix.floor(path.floor).name+".");
  }else if(life.stage===1&&rooms.has(path.floor)){
    life.stage=2;
    rec.unfinishedTrail={name:h.name,backstory:h.backstory,branch:life.branch,stage:2};
    announce(path.proof+" I need one more trip to floor "+path.floor+".");
  }else if(life.stage===2&&rooms.has(path.floor)){
    life.stage=3;
    delete rec.unfinishedTrail;
    const name=path.name+" · "+h.name+" "+h.surname;
    life.relic={name,bonus:(life.branch??0)%2?alternateBonus[h.backstory]:"attack",day:t.day,trips:0,kills:0};
    rec.bequest = {relic:{...life.relic}};
    const wheat=h.backstory==="farmhand"&&(life.branch??0)%2===0?
      t.stories?.threads.find(q=>q.key==="farm"&&q.who===h.id&&!q.heir&&q.reply):undefined;
    const ending=wheat?.reply?(wheat.reply.share?
      "The winter wheat went to the guild plot. I saved a handful for home, too.":
      "We’d already set the winter wheat aside for home. Now there’s a handful in reserve if the first sowing fails."):path.ending;
    announce(ending+" "+[
      "I wear "+path.name+" to remember it by.","I pinned "+path.name+" inside my coat, next to my heart.",
      "I showed the others "+path.name+" over supper. Even the cook stopped to listen.",
      "I almost left "+path.name+" behind. I’m glad I didn’t.","When I close my hand around "+path.name+", I’m back there."
    ][draw(t,"relic-ending",5)]);
  }
}
