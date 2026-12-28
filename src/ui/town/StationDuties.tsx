import {spendingNote} from "../../sim/town/services";
import {StationFamily} from "./StationFamily";
import {homeOffer,settleBelow,homeCost} from "../../sim/town/stationHomes";
import {askConfirm} from "../Confirm";
import {Portrait} from "../art/Portrait";
import type {TownState} from "../../sim/town";
import {placeResident} from "../../sim/town/folk";
import {residents} from "../../sim/town/residents";
import {qualified,trades} from "../../sim/town/professions";
import {duties,dutyBuilt,dutyIds,shift,stairWatch,stationRoute} from "../../sim/town/stationDuties";
import {dailyLimit,keepSupplies} from "../../sim/town/stationServices";
import {ix} from "../game";
import type {Act} from "./shared";

export function StationDuties({town,act}:{town:TownState;act:Act}){
  const f=town.foothold!;
  const locals=residents(ix,town);
  const free=locals.filter(r=>!r.job&&!r.training&&!locals.some(p=>p.training?.mentor===r.hero.id));
  const open=stationRoute(ix,town).active;
  const watch=stairWatch(ix,town);
  const last=f.lastWatch;
  return <>
    <h4>Floor 5 duties</h4>
    <p className="small">{free.length} available in town. Visiting workers keep their surface beds and normal rations. A shift takes them off surface work until released, even during closures.</p>
    <p className="small">Workers volunteer after three active shifts, or one in their trade. Permanent homes need barracks and a signal line. More homes open at 120, 200 and 300 renown.</p>
    <label><input type="checkbox" checked={!!f.keepLast} disabled={!!town.closed}
      onChange={e=>{const keep=e.target.checked;act(t=>keepSupplies(t,keep));}}/>
      Keep the last of each supply for building or freight</label>
    <p className="small">Used so far · {f.lampsUsed??0} glowcaps for lamps · {f.watches??0} planks for defence</p>
    <details open={!!f.watches || dutyIds.some(id=>shift(town,id).worker)}>
      <summary>Assign settlers · Stair watch +{watch} defence</summary>
      {dutyIds.filter(id=>dutyBuilt(town,id)).map(id=>{
        const {name,trade}=duties[id];
        const {worker,expert,off}=shift(town,id);
        const home=f.homes?.[id];
        const offer=homeOffer(ix,town,id);
        const specialist=trades[trade]!.name;
        return <div className="station-duty" key={id}>
          <strong>{name}</strong>
          <p className="small">{id==="watch"?
            "Spend one plank only if attackers would pass the walls. +2 defence, or +3 with a watch captain.":
            "One extra crew per day. A qualified "+specialist+" saves the supply on that extra crew."}</p>
          {worker?<div>
            <Portrait hero={worker.hero} size={54}/>
            <p>{worker.hero.name}{expert?" · "+specialist:""} · {!open?"Paused":off?off:id==="watch"?watch?"+"+watch+" defence":"Needs a spare plank":
              f.facilities?.[id]?.enabled?dailyLimit(town,id)+" crews/day":"Service off"}</p>
            {home?<StationFamily town={town} act={act} id={id}/>:<>
            {offer.remaining<=0&&<p>“{offer.reason}”</p>}
            {offer.blocked?<p className="small">{offer.blocked}</p>:
              <button className="btn" onClick={async()=>{
                if(await askConfirm({message:"Make a permanent home for "+worker.hero.name+"?",
                  notes:[homeCost+" gold · "+(town.gold-homeCost)+" left · 4 planks and 2 glowcaps from the cache.",
                    spendingNote(ix,town,homeCost),
                    "A bunk and mushroom bed replace surface housing and meals. Town taxes stop.",
                    "Permanent "+name.toLowerCase()+" duty. They cannot be released or recruited. Closures suspend work."],ok:"Settle on floor 5"}))
                  act(t=>t===town?settleBelow(ix,t,id,worker.hero.id):t);
              }}>Settle {worker.hero.name} · {homeCost} gold</button>}
            <button className="btn" disabled={!!town.closed} onClick={()=>act(t=>placeResident(ix,t,worker.hero.id))}>Release {worker.hero.name}</button></>}
          </div>:free.length&&open?<select aria-label={"Floor 5 "+id+" duty"} value="" onChange={e=>{
            const person=e.target.value;
            if(person)act(t=>placeResident(ix,t,person,"station:"+id));
          }}>
            <option value="">Assign a settler…</option>
            {free.map(r=><option key={r.hero.id} value={r.hero.id}>{r.hero.name}{qualified(r,trade)?" · "+specialist:""}</option>)}
          </select>:<p>{open?"Free a settler in Town first.":"Reopen the foothold to assign."}</p>}
        </div>;
      })}
      {last&&<p>Day {last.day} · {last.name} braced the stairs · +{last.bonus} defence</p>}
    </details>
  </>;
}
