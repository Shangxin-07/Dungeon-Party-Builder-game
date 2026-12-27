/** Read-only comparison of a saved campaign and its current export. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {library} from "../src/content";
import {indexLibrary} from "../src/sim/library";
import {exportSave,importSave} from "../src/sim/save";
import {unpackTrip} from "../src/sim/replayArchive";

const ix=indexLibrary(library);
const files=process.argv.slice(2);
if(!files.length)throw new Error("Pass one or more campaign files.");
function median(run:()=>unknown){
  const times=Array.from({length:7},()=>{
    const start=performance.now();
    run();
    return performance.now()-start;
  });
  return +times.sort((a,b)=>a-b)[3]!.toFixed(1);
}
for(const file of files){
  const original=readFileSync(file,"utf8");
  const t=importSave(ix,original);
  const save=()=>exportSave(t,new Date(0));
  const compact=save();
  const load=()=>importSave(ix,compact);
  const restored=load();
  assert.deepEqual(restored,t);
  for(const archived of restored.replayArchive??[])unpackTrip(archived.report);
  const archive=restored.replayArchive??[];
  console.log({day:t.day,original:Buffer.byteLength(original),compact:Buffer.byteLength(compact),
    archived:archive.length,archiveBytes:archive.length?Buffer.byteLength(JSON.stringify(archive)):0,
    saveMs:median(save),loadMs:median(load),oldestReplayMs:archive.length?median(()=>unpackTrip(archive[0]!.report)):undefined});
}
