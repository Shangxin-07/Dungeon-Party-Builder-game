import { unzlibSync, zlibSync } from "fflate";
import type { TripReport } from "./town/state";

export const ARCHIVE_LIMIT=6;
export interface PackedTrip {
  encoding:"zlib";
  bytes:number;
  data:string;
}
export interface ArchivedTrip {
  key:string;
  day:number;
  name?:string;
  witness?:string;
  heroes:string[];
  report:PackedTrip|TripReport;
}

// A report is immutable after homecoming (edit shares it, settlement replaces
// it). Cache by identity so daily saves only compress new or revised reports.
const packed=new WeakMap<TripReport,PackedTrip>();
const maxBytes=16*1024*1024;
export function packTrip(trip:TripReport):PackedTrip|TripReport{
  const cached=packed.get(trip);
  if(cached)return cached;
  const bytes=new TextEncoder().encode(JSON.stringify(trip));
  if(bytes.length>maxBytes)return trip; // Never produce a save we cannot reopen.
  const compressed=zlibSync(bytes,{level:1});
  let data="";
  for(let i=0;i<compressed.length;i+=8192){
    data+=String.fromCharCode(...compressed.subarray(i,i+8192));
  }
  const value:PackedTrip={encoding:"zlib",bytes:bytes.length,data:btoa(data)};
  packed.set(trip,value);
  return value;
}

// fflate leaves verification of the zlib Adler-32 trailer to the caller.
function verified(plain:Uint8Array,source:Uint8Array){
  let a=1,b=0;
  for(const byte of plain){
    a=(a+byte)%65521;
    b=(b+a)%65521;
  }
  return b*65536+a===new DataView(source.buffer,source.byteOffset,source.byteLength).getUint32(source.length-4);
}

export function unpackTrip(value:PackedTrip|TripReport):TripReport{
  if(!("encoding" in value))return value;
  try{
    if(value.encoding!=="zlib" || !Number.isSafeInteger(value.bytes) || value.bytes<1 ||
       value.bytes>maxBytes || value.data.length>2*maxBytes)throw new Error();
    const binary=atob(value.data);
    const compressed=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)compressed[i]=binary.charCodeAt(i);
    const plain=unzlibSync(compressed,{out:new Uint8Array(value.bytes+1)});
    if(plain.length!==value.bytes || !verified(plain,compressed))throw new Error();
    const trip:TripReport=JSON.parse(new TextDecoder().decode(plain));
    if(!Array.isArray(trip.party)||!Array.isArray(trip.result.log)||!Array.isArray(trip.raids))throw new Error();
    packed.set(trip,value);
    return trip;
  }catch{
    throw new Error("A replay is damaged. Try an earlier recovery point or a downloaded save.");
  }
}

export function archiveTrip(trip:TripReport):ArchivedTrip{
  return {key:reportKey(trip),day:trip.day,name:trip.name,witness:trip.account?.by,
    heroes:trip.party.map(h=>h.name),report:packTrip(trip)};
}

export const reportKey=(trip:TripReport)=>`${trip.seed}:${trip.account?.by??""}`;
