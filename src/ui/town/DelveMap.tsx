import {useState} from "react";
import type {TownState} from "../../sim/town";
import {homeCount,homeLimit} from "../../sim/town/stationHomes";
import {shift,type Duty} from "../../sim/town/stationDuties";
import {availability,projects} from "../../sim/town/stationServices";
import {constructionProject,storeStatus} from "../../sim/town/freight";
import {ix} from "../game";
import {SPRITES} from "./map/sprites";
import "./delveMap.css";

export function DelveMap({town,open}:{town:TownState;open:boolean}){
  const [selected,pick]=useState("Forward camp");
  const f=town.foothold!;
  const cache=storeStatus(ix,town);
  const plots:{name:string;art:string;x:number;y:number;frame:number;detail:string}[]=[];
  const add=(name:string,art:string,x:number,y:number,detail:string,frame=0)=>plots.push({name,art,x,y,frame,detail});
  const staff=(id:Duty)=>{
    const {worker,off}=shift(town,id);
    return worker?worker.hero.name+(f.homes?.[id]?" · "+(off??"resident"):" · visiting"):"No worker assigned";
  };
  add("Forward camp","guild-hall",50,43,(f.signal?"Signal line installed":"No signal line")+" · "+f.visits+(f.visits===1?" crew stop":" crew stops"),f.signal?1:0);
  add(cache.store.name,"vault",23,44,cache.used+"/"+cache.store.capacity+" units below",f.storeLevel===2?1:0);
  if(f.lowerCage)add("Second Mine Cage","mine-cage",77,43,(f.lowerCage.enabled?"Enabled":"Off")+" · "+f.lowerCage.trips+" rides since service",1);
  for(const [id,art,x] of [["workshop","blacksmith",20],["barracks","tavern",40],["infirmary","apothecary",80]] as const)
    if(f.facilities?.[id])add(projects[id].name,art,x,76,staff(id)+" · "+(open?availability(town,id):"Paused"));
  const homes=homeCount(town);
  if(homes)add("Homes","cottages",60,76,Object.values(f.homes!).map(h=>h.resident.hero.name+" · "+h.resident.hero.morale+" morale").join(", "),Math.min(2,homes-1));
  const current=plots.find(p=>p.name===selected)??plots[0]!;
  const job=f.construction;
  return <figure className="delve-map">
    <div className="delve-scene" data-open={open} role="group" aria-label="Old Delve buildings">
      {plots.map(p=>{
        const sheet=SPRITES[p.art]!;
        return <button className="delve-plot" key={p.name} type="button" aria-label={p.name} title={p.name}
          aria-pressed={p===current} onClick={()=>pick(p.name)}
          style={{left:p.x+"%",bottom:(100-p.y)+"%"}}>
          <span style={{backgroundImage:"url("+sheet.url+")",backgroundSize:sheet.count*100+"% 100%",
            backgroundPosition:(100*p.frame/Math.max(1,sheet.count-1))+"% 100%",aspectRatio:sheet.frameWidth+"/"+sheet.frameHeight}}/>
        </button>;
      })}
    </div>
    <figcaption>
      <strong>The Old Delve · {open?"Open":"Suspended"}</strong> · <span style={{whiteSpace:"nowrap"}}>{homes}/{Math.max(homes,homeLimit(town))} homes</span>
      <p aria-live="polite"><b>{current.name}</b> · {current.detail}</p>
      <small>Select a building to inspect it. Stair watch · {staff("watch")}</small>
      {job&&<p>{job.facility?constructionProject(job.facility).name:cache.next?.name} · {open?"Building":"Paused"} · {job.daysLeft} working days left</p>}
    </figcaption>
  </figure>;
}
