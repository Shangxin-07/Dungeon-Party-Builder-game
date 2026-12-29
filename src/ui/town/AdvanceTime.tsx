import {useLayoutEffect,useState} from "react";
import {createPortal} from "react-dom";
import {TownError,type TownState} from "../../sim/town";
import {datedDay} from "../../sim/town/year";
import {Modal} from "../Controls";
import {options,pause,step,summary} from "./advance";

type Props={town:TownState;finish:(end:TownState,report:string)=>void};
type Run={current:TownState;until:number;reason?:string};

export function AdvanceTime({town,finish}:Props){
  const [open,setOpen]=useState(false);
  const [run,setRun]=useState<Run>();
  const choices=options(town);
  const blocked=open&&!run?pause(town):undefined;
  function stop(current:TownState,until:number,reason:string){
    const report=current===town?reason:reason+" · "+summary(town,current);
    setRun({current,until,reason:report});
    if(current!==town)finish(current,report);
  }
  useLayoutEffect(()=>{
    if(!run||run.reason)return;
    const {current,until}=run;
    const timer=setTimeout(()=>{
      try{
        const next=step(current);
        if(next.reason||next.town.day>=until)stop(next.town,until,next.reason??"Reached day "+until+".");
        else setRun({current:next.town,until});
      }catch(e){
        if(!(e instanceof TownError))throw e;
        stop(current,until,e.message);
      }
    },60);
    return ()=>clearTimeout(timer);
  },[run]);
  function close(){
    if(run&&!run.reason)stop(run.current,run.until,"Stopped by you.");
    else {setRun(undefined);setOpen(false);}
  }
  return <>
    <button className="btn small" onClick={()=>setOpen(true)}>Advance time</button>
    {open&&createPortal(<Modal kind="confirm" name="Advance time" close={close}>
      <div className="confirm-box">
        <h2>Advance time</h2>
        {run?<p role="status">{datedDay(run.current.day)} · {run.reason??"Advancing to day "+run.until}</p>:
          blocked?<p>{blocked}</p>:<>
            <p>Stop at the first return, new decision, danger or deadline. Wait up to one year. Progress saves when you stop.</p>
            <div className="row-buttons">{choices.map(({label,days})=>
              <button key={label} className="btn" disabled={!days}
                onClick={()=>setRun({current:town,until:town.day+days})}>{label}</button>)}</div>
            {!town.outings.length&&<p>No crews away.</p>}
            {choices.length===3&&<p>Season and year unlock after the Long Peace and a legacy choice.</p>}
          </>}
        <button key={run?"progress":"cancel"} autoFocus={!!run} className="btn" onClick={close}>{run&&!run.reason?"Stop":"Close"}</button>
      </div>
    </Modal>,document.body)}
  </>;
}
