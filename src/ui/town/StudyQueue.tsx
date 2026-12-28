import {changePriority,pauseQueue,studyOptions,studyQueue} from "../../sim/town/research";
import {researchDesks,studyRate,type TownState} from "../../sim/town";
import {ix} from "../game";
import {showFold} from "../Fold";
import type {Act} from "./shared";
import "./studyQueue.css";

export function StudyQueue({town:t,act,options,queue,followers}:{
  town:TownState;act:Act;options:ReturnType<typeof studyOptions>;queue:ReturnType<typeof studyQueue>;followers:TownState["roster"];
}){
  const choices=options.filter(o=>!queue.some(q=>q.entry.id===o.topic.id));
  const selected=queue.find(q=>!q.blocked);
  const paused=t.research.paused;
  const rate=followers.reduce((n,h)=>n+studyRate(ix,h,t),0);
  const working=researchDesks(ix,t)>0;
  const message=!working?"Requires a working Library":paused?"Queue paused · Manual assignments continue":
    !selected?"Waiting for evidence or study · Add the missing monster when available":
    !rate?"Needs a researcher · Assign a hero below or switch a desk to Follow queue":
    followers.map(h=>h.name).join(", ")+" · "+Number(rate.toFixed(1))+" points a day";
  return <section className="study-queue" aria-label="Research queue">
    <h3>Research queue · {queue.length}</h3>
    <p>Free desk work. Researchers follow the first available priority. Each monster entry covers one tier. Named assignments stay in place.</p>
    {choices.length>0?<select aria-label="Add research priority" value="" onChange={e=>{
      const id=e.target.value;
      if(id)act(town=>changePriority(ix,town,id,"add"));
    }}>
      <option value="">Add a priority…</option>
      {choices.map(o=><option key={o.topic.id} value={o.topic.id}>{o.label}{o.blocked?" · needs evidence":""}</option>)}
    </select>:<p>{queue.length?"All known topics queued.":"No open topics yet."}</p>}
    {!!queue.length&&<>
      <p role="status">{message}</p>
      {!working&&<button className="btn" onClick={()=>showFold("buildings","building-library")}>Review Library →</button>}
      <button className="btn" onClick={()=>act(town=>pauseQueue(town,!paused))}>{paused?"Resume queue":"Pause queue"}</button>
      <ol>{queue.map(({topic:x,entry,blocked,label,prerequisites},i)=>{
        const next=selected?.entry.id===x.id;
        const days=Math.ceil((entry.goal-x.points)/rate);
        const change=(action:"first"|"up"|"down"|"remove")=>act(town=>changePriority(ix,town,x.id,action));
        return <li key={x.id}>
          <strong>{i+1}. {label}</strong>
          <p>{x.points}/{entry.goal} points{next&&working&&!paused&&rate>0&&
            " · "+days+" "+(days===1?"day":"days")+" at queue pace"}</p>
          {blocked?<p className="warn">Waiting · {blocked}</p>:<p>{x.unlocks}</p>}
          <div>
            {prerequisites.filter(id=>choices.some(c=>c.topic.id==="monster:"+id)).map(id=>
              <button className="btn" key={id} onClick={()=>act(town=>changePriority(ix,town,"monster:"+id,"add"))}>
                Queue {ix.monster(id).name}
              </button>)}
            {i>0&&<button className="btn" onClick={()=>change("first")}>Make first</button>}
            {i>1&&<button className="btn" onClick={()=>change("up")}>Move up</button>}
            {i<queue.length-1&&<button className="btn" onClick={()=>change("down")}>Move down</button>}
            <button className="btn" onClick={()=>change("remove")}>Remove</button>
          </div>
        </li>;
      })}</ol>
      <small>Changing the order keeps all progress. When the queue empties, desks return to automatic study.</small>
    </>}
  </section>;
}
