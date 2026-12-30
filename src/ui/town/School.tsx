import {useState} from "react";
import {canStudy,courses,study,subjects,training,type Subject} from "../../sim/town/education";
import {bookLesson,lessonOptions,lessonPrice} from "../../sim/town/generations";
import type {TownState} from "../../sim/town/state";
import type {Person} from "../../sim/town/people";
import {yearsSince} from "../../sim/town/year";
import type {Act} from "./shared";

type Props={town:TownState;act:Act};

export function School({town,act}:Props){
  const students=Object.values(town.people??{}).filter(p=>p.school&&canStudy(town,p));
  if(!students.length)return null;
  return <section className="guild-plan small">
    <strong>School · {students.length}</strong>
    <p>Choose freely until apprenticeship at 13. At 18 a graduate can teach their trade’s skill or join with +1 in it. A scholarship adds +1 in their first interest’s skill.</p>
    {students.map(p=><div key={p.id}>
      <label>{p.name}, {yearsSince(p.life!.born,town.day)} · Likes {p.school!.interest} ({courses[p.school!.interest].skill}){" "}
        <select value={p.school!.subject} onChange={e=>{
          const subject=e.currentTarget.value as Subject;
          act(t=>study(t,p.id,subject));
        }}>
          {subjects.map(k=><option key={k} value={k}>{k} → {courses[k].trade} · {courses[k].skill}</option>)}
        </select>
      </label>
    </div>)}
  </section>;
}

export function Graduate({town,p,act}:Props&{p:Person}){
  const [id,setId]=useState("");
  const offer=lessonOptions(town,p);
  if(!offer)return null;
  const {next,pupils,skill}=offer;
  const pupil=pupils.find(h=>h.id===id)??pupils[0];
  return <div>
    Joining practice · {Object.entries(training(p)!).map(([k,n])=>"+"+n/5+" "+k).join(", ")}
    <div>Civilian lesson · +1 {skill} every 30 days while available</div>
    {next>town.day?<>Next lesson on day {next}</>:!pupil?<>Needs a trained, healthy hero free at home below the practice cap.</>:<>
      <select aria-label={"Pupil for "+p.name} value={pupil.id} onChange={e=>setId(e.currentTarget.value)}>
        {pupils.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}
      </select>{" "}
      <button className="btn small" disabled={town.gold<lessonPrice}
        onClick={()=>act(t=>bookLesson(t,p.id,pupil.id))}>Book lesson · {lessonPrice} gold</button>
    </>}
  </div>;
}
