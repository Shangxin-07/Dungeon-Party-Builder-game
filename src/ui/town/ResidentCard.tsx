import {useState} from "react";
import {folkAt,folkRoom,jobName,type TownState} from "../../sim/town";
import {placeResident} from "../../sim/town/folk";
import {ambition,enlist,teach} from "../../sim/town/residents";
import {canTeach,lessonsNeeded,qualified,serviceInterval,trades} from "../../sim/town/professions";
import type {Resident} from "../../sim/town/state";
import {hirePrice} from "../../sim/town/roster";
import {askConfirm} from "../Confirm";
import {ix} from "../game";
import type {Act} from "./shared";

export function ResidentCard({town,act,r,locals,working,jobs,room}:{
  town:TownState; act:Act; r:Resident; locals:Resident[]; working:Set<string>; jobs:string[]; room:number;
}){
  const [selected,select]=useState("");
  const [post,pick]=useState("");
  const {hero:h,bed,preferred,job,training,shifts=0}=r;
  const nameOf=(id:string)=>locals.find(x=>x.hero.id===id)?.hero.name;
  const openings=jobs.filter(id=>!!trades[id]&&id!==preferred && !qualified(r,id) && folkRoom(ix,town,id)>folkAt(town,id));
  const price=hirePrice(ix,town,h);
  const role=ix.cls(h.classId).name;
  const want=h.alignment==="good"?"I’d like to help at":h.alignment==="evil"?"Put me in charge of":"I know my way around";
  const pupil=locals.find(x=>x.training?.mentor===h.id);
  const mentor=locals.find(x=>x.hero.id===training?.mentor);
  const candidates=locals.filter(x=>canTeach(r,x) && !locals.some(y=>y.training?.mentor===x.hero.id));
  const choice=candidates.find(x=>x.hero.id===selected);
  const status=training?"Apprentice · "+ambition(training.job):job?jobName(ix,job)+(working.has(h.id)?"":" · waiting"):"Unassigned";
  return <article className="resident-card">
    <strong>{h.name} · {status}</strong>
    <p>{room?"Bed "+bed:"Sheltering"} · {h.alignment}</p>
    <p>“{want} the {jobName(ix,preferred)}.”</p>
    {r.neighbour&&<p>{r.rivalry?"Rival":"Friend"} · {nameOf(r.neighbour)} · Cart project {r.shared??0}/4 days both working</p>}
    {Object.entries(trades).map(([id,trade])=>{
      const trained=qualified(r,id);
      if(id!==preferred && job!==id && !trained && !r.lessons?.[id] && training?.job!==id)return null;
      const free=jobs.includes(id)&&folkRoom(ix,town,id)>folkAt(town,id);
      return <div key={id} className="trade-line">
        <strong>{trade.name} · {trained?"Qualified":id===preferred?shifts+"/5 shifts":(r.lessons?.[id]??0)+"/"+lessonsNeeded+" lessons"}</strong>
        <p>{trade.benefit}{trade.output && " every "+serviceInterval+" qualified shifts"+(trained?" · "+(r.serviceShifts?.[id]??0)+"/"+serviceInterval:"")}</p>
        {!job && !training && (trained || id===preferred) &&
          (free?<button className="btn" onClick={()=>act(t=>placeResident(ix,t,h.id,id))}>Assign {h.name} · {jobName(ix,id)}</button>:
          <span className="muted">{jobName(ix,id)} · {jobs.includes(id)?"No free place":"Unavailable"}</span>)}
      </div>;
    })}
    {r.queueCover&&<p>Temporary workshop cover · released when the queue empties or awaits parts.</p>}
    {r.lastService&&<p>Day {r.lastService.day} · Supplied {trades[r.lastService.job]?.benefit}</p>}
    {training && <div>
      <p>Learning from {mentor?.hero.name} · {mentor?.job===training.job && working.has(mentor.hero.id)?"Lesson tonight":"Paused until the teacher works at the "+jobName(ix,training.job)}</p>
      <button className="btn" onClick={()=>act(t=>teach(ix,t,h.id))}>Stop lessons · keep progress</button>
    </div>}
    {pupil ? <p>Teaching {pupil.hero.name} · {ambition(pupil.training!.job)}{job!==pupil.training!.job || !working.has(h.id)?" · paused":""}</p> :
      job && qualified(r,job) && <div>
        {candidates.length ? <>
          <select aria-label={"Apprentice for "+h.name} value={choice?.hero.id??""} onChange={e=>select(e.target.value)}>
            <option value="">Choose apprentice</option>
            {candidates.map(x=><option key={x.hero.id} value={x.hero.id}>{x.hero.name} · {x.lessons?.[job]??0}/{lessonsNeeded}</option>)}
          </select>
          <button className="btn" disabled={!choice} onClick={()=>{
            if(choice)act(t=>teach(ix,t,choice.hero.id,h.id));
            select("");
          }}>Teach {choice?.hero.name??"apprentice"} · {ambition(job)}</button>
          {!working.has(h.id)&&<p>Lessons begin when work resumes.</p>}
        </>:<p>No free learner for this trade.</p>}
      </div>}
    {!job && !training && openings.length>0 && <div>
      <select aria-label={"New trade for "+h.name} value={openings.includes(post)?post:""} onChange={e=>pick(e.target.value)}>
        <option value="">Learn on the job</option>
        {openings.map(id=><option key={id} value={id}>{jobName(ix,id)} · {ambition(id)}</option>)}
      </select>
      <button className="btn" disabled={!openings.includes(post)} onClick={()=>{
        act(t=>placeResident(ix,t,h.id,post));
        pick("");
      }}>Start work · ½ lesson per shift</button>
    </div>}
    {job && <button className="btn" onClick={()=>act(t=>placeResident(ix,t,h.id))}>Release from duty</button>}
    <button className="btn" onClick={async()=>{
      if(await askConfirm({message:"Train "+h.name+" as a "+role+" for "+price+" gold? They leave the Cottages and join the roster without gear."+
        (job?" This frees a place at the "+jobName(ix,job)+".":"")+(pupil?" "+pupil.hero.name+" will need a new teacher.":"")+
        (training?" Their apprenticeship ends.":""),ok:"Enlist"}))
        act(t=>enlist(ix,t,h.id));
    }}>Enlist as {role} · {price} gold</button>
  </article>;
}
