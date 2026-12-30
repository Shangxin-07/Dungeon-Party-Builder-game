import {projects,operating} from "../../sim/town/districts";
import {buildSite,sitePlan} from "../../sim/town/districtBuild";
import {grants} from "../../sim/town/expansion";
import {materialWords,standing} from "../../sim/town/read";
import {folkIdle,setFolkJob} from "../../sim/town/folk";
import type {TownState} from "../../sim/town";
import {ix} from "../game";
import type {Act} from "./shared";

export function WorkSites({town,act,reserve}:{town:TownState;act:Act;reserve:number}){
  const sites=town.land?.sites??[];
  return <details className="guild-plan" id="district-work">
    <summary>Work sites · {sites.length}/{town.land!.grants} built</summary>
    <p>Each grant has one work site beside its homes. Building takes the next free site and assigns one idle Cottage settler. Each project can be built once. Housing and named households stay in place.</p>
    <p>{folkIdle(town)} settlers free · {town.gold} gold available</p>
    {projects.map(p=>{
      const index=sites.indexOf(p.job);
      const worker=town.folk.residents?.find(r=>r.job===p.job);
      const {needs,slot,place}=sitePlan(ix,town,p.job);
      return <section key={p.job} id={index>=0?"district-work-"+index:undefined}>
        <h4>{p.name} · {index>=0?grants[index]!.name:place??"No free site"}</h4>
        <p>{p.effect}</p>
        {index>=0?<><p>{worker?.hero.name??"Vacant"} · {operating(town,p.job)?"Working":
          !standing(town,p.building)?"Repair "+ix.building(p.building).name:"Needs a settler"}</p>
          <button className="btn" disabled={!worker&&!folkIdle(town)}
            onClick={()=>act(t=>setFolkJob(ix,t,p.job,worker?0:1))}>
            {worker?"Release "+worker.hero.name:"Staff "+p.name}</button></>:<>
          <p>{p.gold} gold · {materialWords(ix,p.materials)} · {ix.building(p.building).name}</p>
          {needs.length?<p className="warn">Still needed · {needs.join(" · ")}</p>:
            <p>{town.gold-p.gold} gold left{town.gold-p.gold<reserve&&<span className="warn"> · Less than a week of full pay</span>}</p>}
          <button className="btn" disabled={!!needs.length} onClick={()=>act(t=>buildSite(ix,t,p.job,slot))}>
            Build {p.name} · {p.gold} gold</button>
        </>}
      </section>;
    })}
  </details>;
}
