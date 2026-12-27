/** Read-only size audit. Only totals and field names are printed, never player content. */
import {readFileSync} from "node:fs";
import {LOCAL_BUDGET} from "../src/ui/saves";

const files=process.argv.slice(2);
if(!files.length)throw new Error("Pass one or more exported campaign paths.");
for(const file of files){
  const raw=readFileSync(file,"utf8");
  const {town,game}=JSON.parse(raw);
  if(game!=="dungeon-party-builder"||!town)throw new Error("Expected a guild export.");
  const bytes=Buffer.byteLength(raw);
  const fields=Object.entries(town).map(([field,value])=>({
    field,bytes:Buffer.byteLength(JSON.stringify(value)),
  })).sort((a,b)=>b.bytes-a.bytes).slice(0,6);
  console.log({day:town.day,bytes,units:raw.length,
    budgetPercent:Math.ceil(raw.length*100/LOCAL_BUDGET),fields});
}
