import type {Hero} from "../../sim/hero";
import type {TownState} from "../../sim/town";
import {aims,type Aim} from "../../sim/town/ambitions";
import {retireAt} from "../../sim/town/settlement";

export function AmbitionHistory({town,h}:{town:TownState;h:Hero}){
  const record=town.records[h.id];
  const a=record?.ambitions;
  if(!a)return null;
  const {current,goals,changes}=a;
  function entry(key:Aim){
    const goal=goals[key]!;
    const {title,unit,help,target}=aims[key];
    const amount=key==="retirement"?record!.trips:goal.amount;
    const total=key==="debt"?amount+(h.owed??0):key==="retirement"&&!goal.done?retireAt(town,h):target;
    const status=goal.done?"Completed day "+goal.done:current===key?"Current":"Paused";
    return <div className="personal-row" key={key}>
      <strong>{title} · {status}</strong>
      <p>Since day {goal.started} · {amount}{total?"/"+total:""} {unit}</p>
      {goal.words?<p>“{goal.words}”</p>:<small>{help}</small>}
    </div>;
  }
  const past=(Object.keys(goals) as Aim[]).filter(k=>k!==current);
  return <>
    {current&&entry(current)}
    <details className="guild-plan small">
      <summary>Ambition history · {past.length} paused or completed</summary>
      {past.map(entry)}
      {changes.map((c,i)=><p key={i}>Day {c.day} · {aims[c.goal].title}<br/>“{c.reason}”</p>)}
    </details>
  </>;
}
