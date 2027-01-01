import {latest,ongoing,relationshipsOf,stages} from "../../sim/town/relationships";
import type {Hero} from "../../sim/hero";
import type {TownState} from "../../sim/town";
import {outcomes,invitations,inviteNeighbour,localHost,shareTable,supperBlock} from "../../sim/town/social";
import {availableContact} from "../../sim/town/lifePlans";
import {ix} from "../game";
import type {Act} from "./shared";

export function SocialCircle({town,h,act}:{town:TownState;h:Hero;act?:Act}){
  const contacts=town.records[h.id]?.contacts??[];
  const choices=act?invitations(ix,town,h):[];
  if(!contacts.length&&!choices.length)return null;
  const why=supperBlock(town,h);
  const kin=town.families?.find(f=>f.members.includes(h.id))?.kin;
  return <section>
    <h3>Social circle</h3>
    {act&&<p>One free supper for the guild every seven days. A second meeting can turn an introduction into friendship or rivalry. Supper never counts as a delve.</p>}
    {act&&why&&<p>{why}</p>}
    {contacts.map(c=>{
      const person=town.people?.[c.id];
      const local=localHost(town,c.id);
      const relation=Object.entries(kin??{}).find(([,k])=>k.personId===c.id)?.[0];
      const couple=relationshipsOf(town,h.id).find(r=>ongoing(r)&&r.ids.includes(c.id));
      const state=couple?stages[latest(couple).stage]:!availableContact(town,c.id)?"Past contact":relation??
        (person?.parent===h.id?"Family":c.days>=3||person?.role==="friend"?"Friend":"Acquaintance");
      return <details key={c.id}>
        <summary>{c.name} · {state} · {town.day===c.last?"Seen today":(town.day-c.last)+(town.day-c.last===1?" day since meeting":" days since meeting")}</summary>
        <p>Day {c.first} · {c.firstEvent}</p>
        {c.last!==c.first&&<p>Day {c.last} · {c.latest}</p>}
        <p>{c.days} days together{c.reunion&&<><br/>{c.reunion}</>}</p>
        {act&&local&&c.last<town.day&&<button disabled={!!why}
          onClick={()=>act(t=>inviteNeighbour(t,h.id,c.id))}>Invite {c.name} to supper</button>}
      </details>;
    })}
    {!!choices.length&&<details>
      <summary>Share a table · {choices.length} possible meetings</summary>
      {choices.map(({peer,host,via,blocked,outcome})=><div key={peer.id} className="personal-row">
        <strong>{peer.name}{host&&" · through "+host}</strong>
        <p>{outcomes[outcome]}</p>
        {blocked&&!why&&<p>{blocked}</p>}
        <button disabled={!!blocked} onClick={()=>act!(t=>shareTable(ix,t,h.id,peer.id,via))}>Meet {peer.name} for supper</button>
      </div>)}
    </details>}
  </section>;
}
