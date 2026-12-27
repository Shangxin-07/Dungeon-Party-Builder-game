import {readStored, writeStored, type StorageFailure} from "./stored";

// Keep synchronous UI reads on a committed snapshot. All writes compare against
// that snapshot inside the same transaction, including across browser tabs.
const name="dpb-campaigns";
const store="slots";
const marker="dpb-indexed";
let db:IDBDatabase|undefined;
const slots=new Map<number,string>();
export const indexed=()=>!!db;
export const campaignRaw=(n:number)=>slots.get(n)??null;
export const slotKey=(n:number)=>"dpb-slot-"+n;
export const SLOTS=[1,2,3] as const;
export const leftovers:{slot:number;raw:string}[]=[];

function open(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open(name,1);
    let cancelled=false;
    const timeout=setTimeout(stop,8000);
    function stop(){
      clearTimeout(timeout);
      cancelled=true;
      reject(new Error("Campaign database unavailable"));
    }
    request.onblocked=request.onerror=stop;
    request.onupgradeneeded=()=>{
      if(cancelled)request.transaction?.abort();
      else request.result.createObjectStore(store);
    };
    request.onsuccess=()=>{
      clearTimeout(timeout);
      const connection=request.result;
      connection.onversionchange=()=>connection.close();
      if(cancelled)connection.close();
      else resolve(connection);
    };
  });
}

function read(connection:IDBDatabase,n:number){
  return new Promise<string|null|undefined>((resolve,reject)=>{
    const tx=connection.transaction(store);
    const request=tx.objectStore(store).get(n);
    tx.onabort=()=>reject(tx.error);
    tx.oncomplete=()=>{
      const raw:unknown=request.result;
      if(raw===undefined || raw===null || typeof raw==="string")resolve(raw);
      else reject(new Error("Unexpected campaign format"));
    };
  });
}

function replace(connection:IDBDatabase,n:number,expected:string|null,raw:string|null){
  return new Promise<void>((resolve,reject)=>{
    const tx=connection.transaction(store,"readwrite");
    const table=tx.objectStore(store);
    const current=table.get(n);
    let conflict=false;
    current.onsuccess=()=>{
      if((current.result??null)!==expected){
        conflict=true;
        tx.abort();
        return;
      }
      // A deletion marker prevents leftover local copies from reappearing.
      table.put(raw,n);
    };
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(conflict?new Error("conflict"):tx.error);
  });
}

let pending=Promise.resolve();
export function commitSlot(n:number,raw:string|null):Promise<StorageFailure|undefined>{
  const write=pending.then(async():Promise<StorageFailure|undefined>=>{
    try{
      await replace(db!,n,campaignRaw(n),raw);
      if(raw===null)slots.delete(n);
      else slots.set(n,raw);
    }catch(e){
      if(e instanceof Error && e.message==="conflict")return "conflict";
      if(e instanceof Error && e.name==="QuotaExceededError")return "quota";
      return "unknown";
    }
  });
  pending=write.then(()=>{});
  return write;
}

// A failed migration never authorises a fresh game over an existing database.
// Retrying after interruption can finish cleanup of an identical copy.
export async function prepareCampaigns(legacy:(raw:string)=>string,readOnly=false){
  let connection:IDBDatabase;
  try{
    connection=await open();
  }catch(error){
    if(readStored(marker) || (error instanceof Error && error.name==="VersionError"))throw new Error("Cannot reopen saved campaigns");
    return;
  }
  try{
    for(const n of SLOTS){
      let saved=await read(connection,n);
      let key=slotKey(n);
      let source=readStored(key);
      let candidate=source;
      if(n===1 && source===null && saved===undefined){
        const old=readStored("dpb-town");
        if(old!==null){
          try{
            candidate=legacy(old);
            source=old;
            key="dpb-town";
          }catch{ /* Leave an unreadable single-save file untouched. */ }
        }
      }
      if(!readOnly && candidate!==null && source!==null){
        if(saved===undefined){
          await replace(connection,n,null,candidate);
          saved=await read(connection,n);
          if(saved!==candidate)throw new Error("Could not verify campaign");
        }
        // The marker must survive before removing the only local copy. Even
        // unparseable JSON is moved byte-for-byte for the recovery screen.
        if(saved===candidate && readStored(key)===source && writeStored(marker,"1")){
          writeStored(key,null);
        }
        const remaining=readStored(key);
        if(remaining!==null)leftovers.push({slot:n,raw:remaining});
      }
      const raw=readOnly?saved??candidate:saved;
      if(raw!=null)slots.set(n,raw);
    }
    if(!readOnly)writeStored(marker,"1");
    db=connection;
  }catch(error){
    connection.close();
    throw error;
  }
}
