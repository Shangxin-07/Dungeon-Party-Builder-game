import {careLine,child,relation} from "../../sim/town/childCare";
import {former} from "../../sim/town/safety";
import {HomeLine} from "./Homes";
import type {Hero} from "../../sim/hero";
import type {TownState} from "../../sim/town";
import {leaveDays,pendingLeave,answerLetter,blocked,defer,grant,needWords,trips,type Need,type Purpose} from "../../sim/town/leave";
import type {ExitCard} from "../../sim/town/loyalty";
import {rosterSize} from "../../sim/town/read";
import {ix} from "../game";
import type {Act} from "./shared";

type Props={town:TownState;act:Act};
export function LeaveChoice({town,h,q,act}:Props&{h:Hero;q:Need}){
  const why=blocked(town,h,q.kind);
  const person=q.personId?town.people?.[q.personId]:undefined;
  const kin=person?town.families?.flatMap(f=>Object.values(f.kin)).find(k=>k.personId===person.id):undefined;
  const absent=!!person?.absence||!!kin&&former(kin.state);
  return <>
    {person&&<div className="small">{person.name} · {child(person)?relation(person)+" · "+careLine(town,person):person.role}{kin&&kin.state!=="alive"?" · "+kin.state:""}<HomeLine town={town} life={person.life} former={absent} day={absent?kin?.day??person?.absence?.day:undefined}/></div>}
    {q.plan&&<small>Personal ambition · +1 trust on return or −1 if missed. No guild reward.</small>}
    {q.recovery&&<small>Time after the raid · +1 trust on return or −1 if missed.</small>}
    <div className="row-buttons">
      <button className="btn btn-main small" disabled={!!why} onClick={()=>act(t=>grant(t,h.id,q.kind))}>Grant leave · back day {town.day+leaveDays(town,q)}</button>
      {q.due>town.day&&q.next<=town.day&&<button className="link small" onClick={()=>act(t=>defer(t,h.id))}>Ask again tomorrow</button>}
    </div>
    <small>{why??"Off duty and out of the active party. Normal pay continues."}</small>
  </>;
}
export function TimeOff({town,h,act}:Props&{h:Hero}){
  if(town.camp||h.untrained||h.porter)return null;
  const q=pendingLeave(town).find(x=>x.id===h.id);
  if(q?.id===h.id)return <div className="guild-plan small">
    <strong>Leave request · day {q.due} deadline</strong>
    <p>{needWords(h,q,town)}</p><LeaveChoice town={town} h={h} act={act} q={q}/>
  </div>;
  return <details className="guild-plan small">
    <summary>Offer time off</summary>
    <p>Normal pay continues. Leaves the active party and pauses work. +1 trust on return for time offered before they ask.</p>
    {(Object.keys(trips) as Purpose[]).map(k=>{
      const why=blocked(town,h,k);
      return <div key={k}><button className="link small" disabled={!!why} onClick={()=>act(t=>grant(t,h.id,k))}>
        {trips[k].name} · {trips[k].days} {trips[k].days===1?"day":"days"} · back day {town.day+trips[k].days}</button> {why}</div>;
    })}
  </details>;
}
export function LetterChoice({town,act,card}:Props&{card:ExitCard}){
  const full=town.roster.length>=rosterSize(ix,town);
  const reply=(yes:boolean)=>act(t=>answerLetter(ix,t,card.hero.id,card.day,yes));
  return <div className="row-buttons">
    {card.letter==="return"&&<button className="btn small" disabled={full} onClick={()=>reply(true)}>{full?"Roster full":"Welcome back"}</button>}
    <button className="link small" onClick={()=>reply(false)}>File the letter</button>
  </div>;
}
