import type {TownState} from "../../sim/town";
import type {LostSite} from "../../sim/town/state";
import {journeyPlan,lowerRoute,serviceInterval,setLowerCage,transferFare} from "../../sim/town/cage";
import {availableSupply,stationRoute} from "../../sim/town/stationDuties";
import {contactable,reliefBlock,sendRelief} from "../../sim/town/stationLinks";
import {ix} from "../game";
import {showFold} from "../Fold";
import type {Act} from "./shared";

type Props={town:TownState;act:Act};
export function Relief({town,act,site}:{site:LostSite}&Props){
  if(!town.foothold?.signal||!contactable(town,site))return null;
  if(site.relieved)return <p>Emergency supplies delivered · two extra nights. A search is still needed.</p>;
  const block=reliefBlock(ix,town,site);
  return <div>
    <p>Floor {site.floor} · {site.trapped.filter(x=>x.until>=town.day).map(x=>x.hero.name+" through day "+x.until+" → "+(x.until+2)).join(", ")}. Once per site, before leaving to search.</p>
    <button className="btn" disabled={!!block} onClick={()=>act(t=>sendRelief(ix,t,site.id))}>Send two glowcaps · +2 nights</button>
    {block&&<p className="warn">{block}</p>}
  </div>;
}

export function StationLinks({town,act}:Props){
  const f=town.foothold;
  if(!f?.signal)return null;
  const open=stationRoute(ix,town).active;
  const lower=f.lowerCage;
  const {reach,blocked}=lowerRoute(ix,town);
  const ride=journeyPlan(ix,town,reach+1);
  const sites=town.sites.filter(s=>contactable(town,s));
  const short=availableSupply(town,"iron-bands")<2;
  return <section className="freight" aria-label="Foothold communications">
    <p className="small">The lower shaft ends at floor 7. Sealing deeper floors does not extend the rails.</p>
    <h4>Signal line · {open?"Connected":"Silent"}</h4>
    {sites.map(site=><Relief key={site.id} town={town} act={act} site={site}/>)}
    {sites.length?<button className="btn" onClick={()=>showFold("lost","lost-heading")}>Plan a rescue</button>:
      <p className="small">No known survivors waiting for a search below floor 5. Keep two spare glowcaps here to buy two nights in an emergency.</p>}
    <details><summary>Signal book · last eight messages</summary>
      {f.messages?.map((m,i)=><p key={i}>Day {m.day} · {m.text}</p>)}
    </details>
    {lower&&<>
      {!lower.enabled&&!lower.trips&&<p className="warn">Construction complete · switch on the second cage below to transfer crews to floor 7.</p>}
      <h4>Second Mine Cage · {lower.trips}/{serviceInterval} rides</h4>
      <label><input type="checkbox" checked={lower.enabled} disabled={!!town.closed}
        onChange={e=>{const mode=e.target.checked?"on":"off";act(t=>setLowerCage(ix,t,mode));}}/>
        Use the second cage · +{transferFare} gold per round trip</label>
      <p>{blocked??("Transfer at floor 5 to ride past floor "+reach+". "+(reach===6?"Hold gateway 7 to go further.":""))}</p>
      {!blocked&&lower.enabled&&<p>{ride.reason??("Both cages · "+ride.cost+" gold return")}</p>}
      <p className="small">Only skips held floors with gates shut or trickling. Crews keep their booked return if the link closes.</p>
      <button className="btn" disabled={!open||!lower.trips||short}
        onClick={()=>act(t=>setLowerCage(ix,t,"service"))}>Service lower winch · 2 sets of iron bands</button>
      {lower.trips>0&&short&&<p className="warn">Needs two spare sets in the floor 5 cache.</p>}
    </>}
  </section>;
}
