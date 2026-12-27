import {readStored, writeStored, type StorageFailure} from "./stored";

// Keep synchronous UI reads on a committed snapshot. All writes compare against
// that snapshot inside the same transaction, including across browser tabs.
const name="dpb-campaigns";
const store="slots";
const history="recovery";
const limit=3;
export type Replacement="Before import"|"Before restore"|"Before restart"|"Before overwrite";
export type Point={raw:string;reason:Replacement|"Before migration"|"End of day";at:number};
type Stamp={day:number;version:number};
const stamps=new Map<number,Stamp>();
export const skipped=new Set<number>();
export const missingPrimary=new Set<number>();

// Parse an existing slot once. Later saves supply these fields directly.
function remember(n:number,raw:string,stamp?:Stamp){
  slots.set(n,raw);
  if(stamp){stamps.set(n,stamp);return;}
  try{
    const {day,version}=JSON.parse(raw).town;
    stamps.set(n,{day,version});
  }catch{ /* The recovery screen handles unreadable slots. */ }
}

const range=(n:number)=>IDBKeyRange.bound([n,0],[n,limit-1]);

function validCursor(value:unknown):value is number{
  return typeof value==="number" && Number.isSafeInteger(value) && value>0;
}

// Keep the physical positions until after rotation. A missing entry must not
// shift a newer backup into an older one's place. When the cursor is lost,
// timestamps are the best evidence available.
function orderedPoints(values:unknown[],count:unknown){
  const next=validCursor(count)?count%limit:0;
  const points=[...values.slice(next),...values.slice(0,next)].filter((v):v is Point=>{
    const p=v as Partial<Point>|null;
    return typeof p?.raw==="string" && typeof p.reason==="string" && Number.isFinite(p.at);
  });
  if(!validCursor(count))points.sort((a,b)=>a.at-b.at);
  return points;
}

// Only fetch the large records when the player opens this slot's history.
export async function recoveryPoints(n:number){
  await pending;
  return new Promise<Point[]>((resolve,reject)=>{
    const tx=db!.transaction(history);
    const table=tx.objectStore(history);
    const count=table.get(n);
    const entries=Array.from({length:limit},(_,i)=>table.get([n,i]));
    tx.onabort=()=>reject(tx.error);
    tx.oncomplete=()=>resolve(orderedPoints(entries.map(e=>e.result),count.result).reverse());
  });
}

function appendPoint(table:IDBObjectStore,n:number,point:Point){
  const cursor=table.get(n);
  cursor.onsuccess=()=>{
    const count:unknown=cursor.result;
    if(validCursor(count)){
      table.put(point,[n,count%limit]);
      table.put(count+1,n);
      return;
    }
    // First write or damaged cursor. Rebuild in this same transaction, so a
    // failed repair never discards the only surviving history.
    const entries=table.getAll(range(n));
    entries.onsuccess=()=>{
      const prior=orderedPoints(entries.result,count).slice(1-limit);
      if(entries.result.length)table.delete(range(n));
      [...prior,point].forEach((p,i)=>table.put(p,[n,i]));
      table.put(prior.length+1,n);
    };
  };
}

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
    const request=indexedDB.open(name,2);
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
      else {
        if(!request.result.objectStoreNames.contains(store))request.result.createObjectStore(store);
        request.result.createObjectStore(history);
      }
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
    const tx=connection.transaction([store,history]);
    const count=tx.objectStore(history).count(range(n));
    const request=tx.objectStore(store).get(n);
    tx.onabort=()=>reject(tx.error);
    tx.oncomplete=()=>{
      const raw:unknown=request.result;
      if(raw==null && count.result)missingPrimary.add(n);
      if(raw===undefined || raw===null || typeof raw==="string")resolve(raw);
      else reject(new Error("Unexpected campaign format"));
    };
  });
}

function replace(connection:IDBDatabase,n:number,expected:string|null,raw:string|null,point?:Point){
  return new Promise<void>((resolve,reject)=>{
    const tx=connection.transaction([store,history],"readwrite");
    const table=tx.objectStore(store);
    const current=table.get(n);
    let conflict=false;
    current.onsuccess=()=>{
      if((current.result??null)!==expected){
        conflict=true;
        tx.abort();
        return;
      }
      const backups=tx.objectStore(history);
      if(raw===null){
        backups.delete(n);
        backups.delete(range(n));
      }else if(point){
        // Cursor, one ring entry and the live slot commit or roll back together.
        appendPoint(backups,n,point);
      }
      // A deletion marker prevents leftover local copies from reappearing.
      table.put(raw,n);
    };
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(conflict?new Error("conflict"):tx.error);
  });
}

let pending=Promise.resolve();
export function commitSlot(n:number,raw:string|null,stamp?:Stamp,reason?:Replacement):Promise<StorageFailure|undefined>{
  const write=pending.then(async():Promise<StorageFailure|undefined>=>{
    try{
      const prior=campaignRaw(n);
      const last=stamps.get(n);
      const why=reason??(stamp && last && last.version!==stamp.version?"Before migration":
        stamp && last && stamp.day!==last.day?"End of day":undefined);
      const point:Point|undefined=raw!==null && prior!==null && why
        ? {raw:prior,at:Date.now(),reason:why}:undefined;
      try{
        await replace(db!,n,prior,raw,point);
        if(point || raw===null)skipped.delete(n);
      }catch(error){
        // Only a routine daily point is optional. Never retry a conflict,
        // interrupted write or deliberate replacement without its backup.
        if(point?.reason!=="End of day" || !(error instanceof Error) || error.name!=="QuotaExceededError")throw error;
        await replace(db!,n,prior,raw);
        skipped.add(n);
      }
      missingPrimary.delete(n);
      if(raw===null){slots.delete(n);stamps.delete(n);}
      else remember(n,raw,stamp);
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
        if(saved===undefined && !missingPrimary.has(n)){
          await replace(connection,n,null,candidate,{raw:candidate,reason:"Before migration",at:Date.now()});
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
      if(raw!=null)remember(n,raw);
    }
    if(!readOnly)writeStored(marker,"1");
    db=connection;
  }catch(error){
    connection.close();
    throw error;
  }
}
