import {useState} from "react";
import {civicProjects,type CivicId} from "../../sim/town/civic";
import {civicPlan,fundCivic} from "../../sim/town/civicBuild";
import {grants} from "../../sim/town/expansion";
import {materialWords} from "../../sim/town/read";
import type {TownState} from "../../sim/town";
import {ix} from "../game";
import type {Act} from "./shared";

export function CivicPlots({town,act,reserve}:{town:TownState;act:Act;reserve:number}){
  const [review,setReview]=useState<{id:CivicId;place:string}>();
  const funded=town.land?.civic??[];
  const next=funded.length<(town.land?.grants??0)?grants[funded.length]?.name:undefined;
  return <details className="guild-plan" id="district-civic">
    <summary>Civic projects · {funded.length}/{town.land!.grants} funded</summary>
    <p>Each grant adds one permanent civic plot alongside homes and work sites. Projects serve the whole town and take no Cottage workers.</p>
    {funded.map((id,i)=>{
      const p=civicProjects.find(c=>c.id===id)!;
      return <section key={id} id={"district-civic-"+i}>
        <h4>{p.name} · {grants[i]!.name}</h4>
        <p>{p.effect}</p>
        {id==="theatre"&&<p>Next performance · Day {town.day+(7-town.day%7)%7}</p>}
      </section>;
    })}
    {funded.length<civicProjects.length&&<p>{next?"Next plot · "+next+" · "+town.gold+" gold available":"Open another land grant to fund a project."}</p>}
    {civicProjects.filter(p=>!funded.includes(p.id)).map(p=>{
      const {needs,place}=civicPlan(ix,town,p.id);
      const left=town.gold-p.gold;
      return <section key={p.id}>
        <h4>{p.name}</h4>
        <p>{p.effect}</p>
        <p>{p.gold} gold · {materialWords(ix,p.materials)}</p>
        {needs.length?<p className="warn">{needs.join(" · ")}</p>:
          <p>{left} gold left{left<reserve&&<span className="warn"> · Less than a week of full pay</span>}</p>}
        {place&&!needs.length&&review?.id===p.id&&review.place===place?<div>
          <p>This permanently fills the civic plot at {place}.</p>
          <button className="btn" onClick={()=>{act(t=>fundCivic(ix,t,p.id,place));setReview(undefined);}}>
            Fund {p.name} · {p.gold} gold</button>
          <button className="btn" onClick={()=>setReview(undefined)}>Cancel</button>
        </div>:<button className="btn" disabled={!!needs.length} onClick={()=>place&&setReview({id:p.id,place})}>
          Review {p.name}</button>}
      </section>;
    })}
  </details>;
}
