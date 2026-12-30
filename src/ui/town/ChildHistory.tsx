import {careLine,child,relatives} from "../../sim/town/childCare";
import type {Person} from "../../sim/town/people";
import type {TownState} from "../../sim/town/state";

export function ChildHistory({town,p}:{town:TownState;p?:Person}){
  if(!p||!child(p))return null;
  const current=careLine(town,p);
  return <div className="child-history">
    {current&&<div>{current}</div>}
    <details>
      <summary>{p.name} · Family and childhood</summary>
      {relatives(town,p).map(r=><div key={r.id}>{r.name} · {r.role}{r.status&&" · "+r.status}</div>)}
      {p.care?.map((e,i)=><p key={i}>Day {e.day} · {e.text}</p>)}
    </details>
  </div>;
}
