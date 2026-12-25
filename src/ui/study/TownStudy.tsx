import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { GAME_VERSION } from "../../version";
import { ConfirmHost } from "../Confirm";
import { onShowTarget } from "../Fold";
import { ix } from "../game";
import { Crews } from "../town/Overview";
import { TownPlay } from "../town/TownGame";
import { sampleTown, tasks, type Result } from "./session";
import "./study.css";

function Exercise({index,finish}:{index:number;finish:(r:Result)=>void}){
  const [town]=useState(()=>sampleTown(index));
  const [returning,back]=useState(false);
  const [found,showFound]=useState(false);
  const task=tasks[index]!;
  const clock=useRef(0);
  const trial=useRef<Result>({task:task.name,seconds:null,firstActionSeconds:null,skipped:false,actions:0,otherJumps:[],interrupted:false});
  const tapped=useRef<HTMLElement|null>(null);
  const finished=useRef(false);
  const frame=useRef(0);
  useLayoutEffect(()=>{
    document.querySelector<HTMLElement>(".study-task")?.focus();
    window.scrollTo(0,0);
    clock.current=performance.now();
    const mark=()=>{if(document.hidden)trial.current.interrupted=true;};
    document.addEventListener("visibilitychange",mark);
    let last=-1;
    const stop=onShowTarget(id=>{
      // A single jump may retry while its panel mounts.
      const r=trial.current;
      if(r.seconds!==null||last===r.actions||!r.actions||task.goal==="#"+id)return;
      last=r.actions;
      r.otherJumps.push(id);
    });
    return ()=>{stop();cancelAnimationFrame(frame.current);document.removeEventListener("visibilitychange",mark);};
  },[task]);
  function done(){
    if(finished.current)return;
    finished.current=true;
    finish({...trial.current});
  }
  function reach(node:Element){
    const r=trial.current;
    if(!r.actions||r.seconds!==null||!node.closest(task.goal))return;
    r.seconds=Math.round((performance.now()-clock.current)/100)/10;
    if(index===0)back(true);
    else showFound(true);
  }
  return <main className="page page-town">
    <header className="study-task" tabIndex={-1}>
      <strong aria-live="polite">{index+1}/{tasks.length} · {found?"Destination reached.":returning?"Go back to the town overview.":task.prompt}</strong>
      <button className="btn" onClick={()=>{trial.current.skipped=!found;done();}}>{found?"Continue":"Skip"}</button>
    </header>
    <div className="study-game" onFocusCapture={e=>reach(e.target)} onClickCapture={e=>{
      const el=e.target as Element;
      const action=el.closest<HTMLElement>("button,summary,label,select,a");
      if(!action)return;
      const r=trial.current;
      if(found)return;
      if(!returning){
        r.firstActionSeconds??=Math.round((performance.now()-clock.current)/100)/10;
        r.actions++;
        if(action.matches("[data-crew]"))tapped.current=action;
        reach(action);
      }else if(action.matches(".destinations button:first-child")){
        // Town restores focus on the next frame after its click handler.
        frame.current=requestAnimationFrame(()=>{
          frame.current=requestAnimationFrame(()=>{
            r.returned=!!tapped.current&&document.activeElement===tapped.current;
            done();
          });
        });
      }
    }}>
      <TownPlay initial={{slot:1,town}}/>
      <ConfirmHost/>
    </div>
  </main>;
}

type Phase="start"|"glance"|"recall"|"identify"|"task"|"feedback"|"results";
export default function TownStudy(){
  const [phase,go]=useState<Phase>("start");
  const [group,choose]=useState("");
  const [town]=useState(()=>sampleTown());
  const hero=town.roster[1]!;
  const [recall,remember]=useState("");
  const [answer,pick]=useState("");
  const [rows,record]=useState<Result[]>([]);
  const [interrupted,flag]=useState(false);
  const [viewport,size]=useState("");
  const correct=ix.alignment(hero.alignment).name;
  const card=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(phase!=="task"){
      window.scrollTo(0,0);
      card.current?.focus({preventScroll:true});
    }
  },[phase]);
  useEffect(()=>{
    if(phase!=="glance")return;
    const timer=setTimeout(()=>go("recall"),5000);
    const hidden=()=>{if(document.hidden)flag(true);};
    document.addEventListener("visibilitychange",hidden);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",hidden);};
  },[phase]);
  if(phase==="task")return <Exercise index={rows.length} finish={r=>{record([...rows,r]);go("feedback");}}/>;
  const report=JSON.stringify({version:GAME_VERSION,group,viewport,recall,interrupted,hero:hero.name,answer,correct,matched:answer===correct,rows},null,2);
  return <main className="page page-town study">
    <div className="study-card" tabIndex={-1} ref={card}>
      <p className="eyebrow">Guild field notes · {GAME_VERSION}</p>
      {phase==="start"&&<>
        <h1>Try a morning in town</h1>
        <p>Look at a crew for five seconds. Then try three short tasks in a sample guild. Each task starts fresh.</p>
        <p>We time each task and count actions and panel jumps. Your answers stay in this tab until you close or reload it. Nothing is sent. Your own guild is untouched.</p>
        <h2>Have you played this game before?</h2>
        {["New player","Returning player"].map(g=><button key={g} className="btn" onClick={()=>{
          choose(g);size(innerWidth+" × "+innerHeight);go("glance");
        }}>{g} · Begin</button>)}
      </>}
      {phase==="glance"&&<div className="town-panes" inert><div className="living-town"><Crews town={town}/></div></div>}
      {phase==="recall"&&<>
        <h2>What stood out about the crew?</h2>
        <label>Write what you remember, or leave blank. Leave out personal details.
          <textarea maxLength={400} value={recall} onChange={e=>remember(e.target.value)}/>
        </label>
        <button className="btn" onClick={()=>go("identify")}>Continue</button>
      </>}
      {phase==="identify"&&<>
        <h2>Which alignment did {hero.name} have?</h2>
        {[...ix.lib.alignments.map(a=>a.name),"Unsure"].map(a=><button key={a} className="btn"
          onClick={()=>{pick(a);go("task");}}>{a}</button>)}
      </>}
      {phase==="feedback"&&<form onSubmit={e=>{
        e.preventDefault();
        const data=new FormData(e.currentTarget);
        record(rows.map((r,i)=>i===rows.length-1?{...r,mistakes:String(data.get("mistakes")),lost:String(data.get("lost"))}:r));
        go(rows.length===tasks.length?"results":"task");
      }}>
        <h2>{rows.at(-1)?.task} · How did that feel?</h2>
        <label>How many wrong turns did you take?
          <select name="mistakes" required defaultValue=""><option value="" disabled>Choose…</option>
            {["0","1","2","3+","Unsure"].map(n=><option key={n}>{n}</option>)}
          </select>
        </label>
        <label>Did you lose your place?
          <select name="lost" required defaultValue=""><option value="" disabled>Choose…</option>
            <option>No</option><option>Yes</option><option>Unsure</option>
          </select>
        </label>
        <button className="btn">{rows.length===tasks.length?"See results":"Next task"}</button>
      </form>}
      {phase==="results"&&<>
        <h1>Your field notes</h1>
        <p>{hero.name} · {correct}. You chose {answer}.</p>
        {rows.map(r=><p key={r.task}><strong>{r.task}</strong> · {r.skipped?"Skipped":r.seconds+" seconds"} · {r.actions} actions · {r.mistakes} wrong turns{r.interrupted?" · interrupted":""}</p>)}
        <label>Review before sharing. Copy this report or save it to send yourself.
          <textarea readOnly value={report} onFocus={e=>e.target.select()}/>
        </label>
        <a className="btn" download="town-playtest.json" href={"data:application/json;charset=utf-8,"+encodeURIComponent(report)}>Save report</a>
      </>}
      {phase!=="glance"&&<p><a href={location.pathname}>Leave playtest</a></p>}
    </div>
  </main>;
}
