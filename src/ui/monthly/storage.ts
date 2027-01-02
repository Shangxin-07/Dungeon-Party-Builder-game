import {readStored,readValue,storeValue,type StorageFailure} from "../stored";

// The trial never uses a numbered campaign slot or changes the active guild.
const slot="dpb-monthly-trial";

export function readMonth():string|null{
  return readStored(slot);
}

/** Compare the exact bytes last seen by this tab, even for damaged files.
 * A failed read or write leaves the old slot alone. */
export function writeMonth(previous:string|null,raw:string):StorageFailure|undefined{
  try{
    if(readValue(slot)!==previous)return "conflict";
  }catch(e){
    return e instanceof Error&&e.name==="SecurityError"?"blocked":"unknown";
  }
  return storeValue(slot,raw);
}

export function downloadMonth(raw:string):void{
  const url=URL.createObjectURL(new Blob([raw],{type:"application/json"}));
  const link=document.createElement("a");
  link.href=url;
  link.download="dungeon-party-monthly.json";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
