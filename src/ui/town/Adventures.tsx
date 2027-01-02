import {useState} from "react";
import {showFold} from "../Fold";
import {adventures,collectionTitle,finalFind,missingFinds,siteAdventures,type AdventureOrder} from "../../sim/town/adventures";
import {materialWords} from "../../sim/town/read";
import type {previewOverland,RoadBook} from "../../sim/town/overland";
import type {Landmark} from "../../sim/town/region";
import {ix} from "../game";

function terrain(id:string){
  return id.startsWith("forest-")?"Forest trail":id.startsWith("ruins-")?"Abandoned settlement":"Mountain dungeon";
}

export function SiteFinds({log,place}:{log?:RoadBook;place:string}){
  const jobs=siteAdventures(place);
  if(!jobs.length)return null;
  return <section className="village-projects" aria-label="Site discoveries">
    <strong>{terrain(place)} · Regional adventures</strong>
    {jobs.map(a=>{
      const d=log?.discoveries?.find(x=>x.id===a.id);
      const away=log?.active.find(x=>x.adventure?.id===a.id);
      const missing=missingFinds(a,log?.discoveries);
      return <p key={a.id}>
        <b>{a.legendary&&"Legendary · "}{a.title}</b><br/>
        {d?<>{a.find} · Day {d.back} · {d.names.join(", ")}<br/>{a.story}</>:
          away?"Expedition due back on day "+away.back+".":
          missing.length?"First complete "+missing.map(x=>x.title).join(", ")+".":a.brief}
      </p>;
    })}
    {jobs.every(a=>log?.discoveries?.some(d=>d.id===a.id))?
      <strong>Site complete · All finds recorded in the museum.</strong>:
      <small>Choose a crew under Guild → Prepare expedition, then Overland → Regional adventures.</small>}
  </section>;
}

type Preview=ReturnType<typeof previewOverland>;
type Spec=typeof adventures[number];
export function adventureReward(spec:Spec){
  return spec.find+" and "+materialWords(ix,{[spec.material]:spec.amount});
}

export function nextAdventure(log?:RoadBook){
  const pending=adventures.filter(a=>!log?.discoveries?.some(d=>d.id===a.id));
  return pending.find(a=>!missingFinds(a,log?.discoveries).length&&!log?.active.some(t=>t.destination===a.destination))
    ??pending[0]??adventures[0]!;
}

export function AdventurePlan({sites,log,spec,preview,choose}:{
  sites:Landmark[];log?:RoadBook;spec:Spec;preview:Preview;choose:(order:AdventureOrder)=>void;
}){
  const [showAll,toggle]=useState(false);
  const {trip:a,experience}=preview;
  const {score,target,swift,help}=preview.adventure!;
  const found=log?.discoveries??[];
  function done(s:Spec){return found.some(d=>d.id===s.id);}
  function pickSite(destination:string){
    const jobs=siteAdventures(destination);
    choose({id:(jobs.find(s=>!done(s))??jobs[0]!).id,careful:false});
  }
  const kind=terrain(spec.destination);
  const completed=found.find(d=>d.id===spec.id);
  const unfinished=sites.filter(s=>!siteAdventures(s.id).every(done));
  const include=showAll||!unfinished.some(s=>s.id===spec.destination);
  return <div className="commission">
    <strong>Regional adventures · {found.length} of {adventures.length} finds</strong>
    {finalFind(found)?<p><strong>{collectionTitle}</strong></p>:
      <p>Explore each site twice. Bring back all six finds from one terrain to unlock its legend at the third site. The Pit holds the only Emberstone.</p>}
    {unfinished.length>0&&unfinished.length<sites.length&&<label>
      <input type="checkbox" checked={include} onChange={e=>{
        toggle(e.target.checked);
        if(!e.target.checked&&!unfinished.some(s=>s.id===spec.destination))
          choose({id:nextAdventure(log).id,careful:false});
      }}/> Include completed sites ({sites.length-unfinished.length})
    </label>}
    <label>Adventure site<select value={spec.destination} onChange={e=>pickSite(e.target.value)}>
      {(include?sites:unfinished).map(s=><option key={s.id} value={s.id}>{s.name} · {terrain(s.id)} · {siteAdventures(s.id).filter(done).length}/{siteAdventures(s.id).length}</option>)}
    </select></label>
    <label>Expedition objective<select value={spec.id} onChange={e=>choose({id:e.target.value,careful:false})}>
      {siteAdventures(spec.destination).map(s=><option key={s.id} value={s.id}>
        {s.legendary?"Legendary":s.depth===1?"First":"Second"} · {s.title}
        {done(s)?" · Found":missingFinds(s,found).length?" · Locked":""}
      </option>)}
    </select></label>
    <strong>{spec.legendary?"Legendary expedition":kind} · {spec.title}</strong>
    {completed?<>
      <p>{spec.find} · Day {completed.back} · {completed.names.join(", ")}</p>
      <p>{spec.story}</p>
      <button className="btn" onClick={()=>showFold("memorial","guild-museum")}>Visit the museum →</button>
    </>:<>
    <p>{spec.brief}</p>
    <p>Bring home {adventureReward(spec)}. Each find is unique.</p>
    <label><input type="checkbox" checked={a.adventure!.careful} onChange={e=>choose({id:spec.id,careful:e.target.checked})}/> Take two days on site to prepare (+15)</label>
    <div aria-live="polite">
      <strong>Readiness {score} · Need {target}</strong>
      <p>{a.expert||"Lead"} · {spec.skill} {a.rating-experience} + {experience} experience + {help} assistance{a.adventure!.careful&&" + 15 preparation"}.</p>
      <small>The best lead adds 2 per level above first, up to 20. Each helper adds 5, up to 20. {swift?"This crew saves one day.":"Reach "+(target+15)+" to save one day."}</small>
    </div>
    </>}
  </div>;
}
