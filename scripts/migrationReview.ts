import {isDeepStrictEqual as equal} from "node:util";
// Read only. Report totals, never the contents of the optional player save.
import assert from "node:assert/strict";
import {readdirSync,readFileSync} from "node:fs";
import {heroNames,library} from "../src/content";
import {indexLibrary} from "../src/sim/library";
import {importSave,exportSave} from "../src/sim/save";
import {rest} from "../src/sim/town";

const ix=indexLibrary(library);
const dir="src/sim/fixtures/saves";
const fixtures=readdirSync(dir).filter(f=>/^v\d+\.json$/.test(f)).map(f=>dir+"/"+f);
const date=new Date(0);
function check(raw:string){
  const town=importSave(ix,raw);
  const encoded=exportSave(town,date);
  const loaded=importSave(ix,encoded);
  const plain=(v:unknown)=>JSON.parse(JSON.stringify(v));
  assert(!!loaded && equal(plain(loaded),plain(town)),"Reload changed town on day "+town.day);
  if(!town.closed){
    const next=rest(ix,town,heroNames);
    assert.equal(next.day,town.day+1);
    assert(equal(plain(next),plain(rest(ix,loaded,heroNames))),"Different next day");
  }
  return encoded;
}
for(const path of fixtures)check(readFileSync(path,"utf8"));
console.log(fixtures.length,"historical versions checked");
for(const file of process.argv.slice(2)){
  const raw=readFileSync(file,"utf8");
  const current=check(raw);
  for(const [label,text] of [["original",raw],["resaved",current]] as const){
    const times=Array.from({length:7},()=>{
      const start=performance.now();
      const t=importSave(ix,text);
      const elapsed=performance.now()-start;
      assert(equal(JSON.parse(exportSave(t,date)),JSON.parse(current)),"Inconsistent migration");
      return elapsed;
    }).sort((a,b)=>a-b);
    console.log(label,Buffer.byteLength(text),"bytes, median import",times[3]!.toFixed(1),"ms");
  }
}
