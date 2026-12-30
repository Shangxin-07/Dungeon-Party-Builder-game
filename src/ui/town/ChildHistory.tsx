import {courses} from "../../sim/town/education";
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
      {p.school&&<>
        <p>Day {p.school.started} · {courses[p.school.interest].start}</p>
        <div>{p.school.subject} → {courses[p.school.subject].trade} · {courses[p.school.subject].skill}{p.apprentice&&" · Apprentice from day "+p.apprentice}</div>
        {p.school.practical&&<p>Day {p.school.practical} · {courses[p.school.subject].project}</p>}
        {p.school.qualified&&<p>Qualified day {p.school.qualified} · {courses[p.school.subject].memory}</p>}
        {p.school.lesson&&<p>Last taught {p.school.lesson.pupil} on day {p.school.lesson.day}.</p>}
      </>}
      {p.care?.map((e,i)=><p key={i}>Day {e.day} · {e.text}</p>)}
    </details>
  </div>;
}
