// node --import tsx scripts/outlook.ts 100 16
// Hold the adventurers and kit fixed between trips. Count first choices, not conversions.
import { library, heroNames } from "../src/content";
import { indexLibrary } from "../src/sim/library";
import { DEFAULT_ORDERS, runExpedition } from "../src/sim/expedition";
import { autoStart, newTown } from "../src/sim/town";
import { threshold, tripOutlook } from "../src/sim/town/convictions";

const ix=indexLibrary(library);
const seeds=Number(process.argv[2]??100), trips=Number(process.argv[3]??16);
if(!process.argv.includes("--natural")) for(const [start,majority] of [["good","evil"],["neutral","evil"],["neutral","good"],
    ["evil","good"],["evil","neutral"],["good","neutral"]] as const) {
  const opened:number[]=[];
  let partial=0;
  for(let seed=1;seed<=seeds;seed++) {
    const t=autoStart(ix,newTown(ix,heroNames,seed));
    const crew=t.roster.slice(0,4), h=crew[0]!, rec=t.records[h.id]!;
    if(crew.length!==4) throw Error("Expected four adventurers");
    for(const x of crew) x.alignment=x===h?start:majority;
    for(let i=1;i<=trips;i++) {
      const r=runExpedition(ix,structuredClone(crew),{...DEFAULT_ORDERS,targetFloor:1},seed*7919+i);
      t.day+=5;
      if(!["returned","retreated"].includes(r.outcome) ||
          !r.party.some(x=>x.id===h.id && x.condition!=="dead") || r.deserters?.some(x=>x.id===h.id)) continue;
      rec.trips++;
      tripOutlook(t,h,r.deeds,r);
      if(rec.reflection?.reasons.length===threshold) { opened.push(i); break; }
    }
    if(rec.reflection && rec.reflection.reasons.length<threshold) partial++;
  }
  opened.sort((a,b)=>a-b);
  console.log(start,majority,"ready",opened.length,"partial",partial,"median trip when ready",opened[Math.floor(opened.length/2)]??"-");
}

// Count all four starting heroes in unmodified guilds for comparison.
const natural = new Map<string,{total:number; ready:number; partial:number}>();
for (let seed=1;seed<=seeds;seed++) {
  const t=autoStart(ix,newTown(ix,heroNames,seed));
  const crew=t.roster.slice(0,4);
  for(let i=1;i<=trips;i++) {
    const r=runExpedition(ix,structuredClone(crew),{...DEFAULT_ORDERS,targetFloor:1},seed*7919+i);
    t.day+=5;
    if(r.outcome!=="returned" && r.outcome!=="retreated") continue;
    for(const h of crew) {
      if(!r.party.some(x=>x.id===h.id && x.condition!=="dead") || r.deserters?.some(x=>x.id===h.id)) continue;
      t.records[h.id]!.trips++;
      tripOutlook(t,h,r.deeds,r);
    }
  }
  for(const h of crew) {
    const row=natural.get(h.alignment)??{total:0,ready:0,partial:0};
    row.total++;
    const count=t.records[h.id]!.reflection?.reasons.length??0;
    if(count===threshold) row.ready++;
    else if(count) row.partial++;
    natural.set(h.alignment,row);
  }
}
console.log("Starting alignments",natural);
