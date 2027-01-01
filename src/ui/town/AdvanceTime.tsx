import {useLayoutEffect,useState} from "react";
import {createPortal} from "react-dom";
import {TownError,type TownState} from "../../sim/town";
import {datedDay} from "../../sim/town/year";
import {quietMonths,policyDefaults,stopDefaults,type Administration} from "../../sim/town/administration";
import {Modal} from "../Controls";
import {showFold} from "../Fold";
import type {Act} from "./shared";
import {options,pause,recordDay,step,summary,type Week} from "./advance";
import "./advance.css";

type Props={town:TownState;act:Act;saveStatus:string;finish:(end:TownState,report:string)=>void};
type Run={current:TownState;until:number;untilReturn:boolean;weeks:Week[];reason?:string};

const labels:Record<keyof Administration,string>={
  pay:"Pay requests",leave:"Routine leave",personal:"Evening invitations and personal requests",
  offers:"Expiring town offers",training:"Level choices",birthdays:"Birthdays",
  council:"Council term ends",workshops:"Workshop orders completed",returns:"Routine crew returns",
  grantLeave:"Grant requested leave when home and safe",
  raisePay:"Grant affordable daily raises",raiseShares:"Grant requests for larger shares of future hauls",
  train:"Apply saved training plans · up to one level per hero per day"
};

function Instructions({town,act,close}:Pick<Props,"town"|"act">&{close:()=>void}){
  const rules={...stopDefaults,...policyDefaults,...town.administration};
  function choices(defaults:Administration){
    return (Object.keys(defaults) as (keyof Administration)[]).map(key=>
      <label key={key}><input type="checkbox" checked={rules[key]} onChange={e=>{
        const checked=e.target.checked;
        act(t=>({...t,administration:{...t.administration,[key]:checked}}));
      }}/>{labels[key]}</label>);
  }
  return <>
    <details>
      <summary>When to stop</summary>
      <p>Pause once when a selected request arrives. Resuming leaves it in Decisions until it expires. Next return always waits for a crew unless another stop comes first.</p>
      {choices(stopDefaults)}
      <p>Quiet months turns off routine leave, return and level alerts. It also lets the advisor grant safe routine leave, which can change the selected crew. Other settings stay as they are.</p>
      <button className="btn" onClick={()=>act(t=>({...t,administration:{...t.administration,...quietMonths}}))}>Use quiet months</button>{" "}
      <button className="btn" onClick={()=>act(t=>({...t,administration:{...t.administration,training:true,leave:true,returns:true,grantLeave:false}}))}>Reset these four settings</button>
    </details>
    <details>
      <summary>Advisor instructions · {Object.keys(policyDefaults).filter(key=>rules[key as keyof Administration]).length} enabled</summary>
      <p>Changes apply immediately to this guild. Before each night, including Next day, the advisor handles the requests below. Anything the advisor cannot approve stops the clock.</p>
      {choices(policyDefaults)}
      <p>Raises and training choices are permanent. Raises require enough gold for a week of wages, arrears and upkeep, or your higher reserve. Leave removes the hero from the selected crew. Set individual training plans in Roster.</p>
      <button className="btn" onClick={()=>{close();showFold("delegation","delegation-heading");}}>Gear servicing and building repairs →</button>
    </details>
    {(!rules.pay&&(!rules.raisePay||!rules.raiseShares)||!rules.leave&&!rules.grantLeave)&&
      <p className="warn">Unanswered pay and leave requests can expire while you advance, costing morale or trust.</p>}
  </>;
}

function WeeklyReport({weeks}:{weeks:Week[]}){
  const sign=(n:number)=>(n>0?"+":"")+n;
  const missed=weeks.reduce((count,w)=>count+w.missed,0);
  return <>
    {!!missed&&<p className="warn">{missed} unanswered pay or leave requests expired.</p>}
    <details open={weeks.length===1}>
      <summary>Weekly activity · {weeks.length} {weeks.length===1?"entry":"entries"}</summary>
      {weeks.map(w=><p key={w.from}>
        <strong>{w.through===w.from+1?"Night "+w.from:"Nights "+w.from+"–"+(w.through-1)}</strong> · {sign(w.gold)} gold · {sign(w.food)} food · {sign(w.people)} townsfolk
        {!!w.work&&" · Workshop jobs completed "+w.work}
        {!!w.returns&&" · Crews returned "+w.returns}
        {!!w.repairs&&" · Repairs ordered "+w.repairs}
        {!!w.missed&&" · Missed requests "+w.missed}
        {w.notes.length>0&&<><br/>Advisor · {w.notes.join(" · ")}</>}
      </p>)}
    </details>
  </>;
}

export function AdvanceTime({town,act,finish,saveStatus}:Props){
  const [open,setOpen]=useState(false);
  const [run,setRun]=useState<Run>();
  const choices=options(town);
  const blocked=open&&!run?pause(town):undefined;
  function stop(end:Run,reason:string){
    const report=end.weeks.length?reason+" · "+summary(town,end.current):reason;
    setRun({...end,reason:report});
    if(end.weeks.length)finish(end.current,report);
  }
  useLayoutEffect(()=>{
    if(!run||run.reason)return;
    const {current,until}=run;
    const timer=setTimeout(()=>{
      try{
        const next=step(current,run.untilReturn);
        const updated={...run,current:next.town,weeks:recordDay(run.weeks,current,next.town,next.notes)};
        if(next.reason||next.town.day>=until)stop(updated,next.reason??"Reached day "+until+".");
        else setRun(updated);
      }catch(e){
        if(!(e instanceof TownError))throw e;
        stop(run,e.message);
      }
    },60);
    return ()=>clearTimeout(timer);
  },[run]);
  const running=!!run&&!run.reason;
  useLayoutEffect(()=>{
    if(!running)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true;};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[running]);
  function close(){
    if(run&&!run.reason)stop(run,"Stopped by you.");
    else {setRun(undefined);setOpen(false);}
  }
  return <>
    <button className="btn small" onClick={()=>setOpen(true)}>Advance time</button>
    {open&&createPortal(<Modal kind="confirm" name="Advance time" close={close}>
      <div className="confirm-box advance-time">
        <div className="confirm-copy">
          <h2>Advance time</h2>
          {run?<p role="status">{datedDay(run.current.day)} · {run.reason??"Advancing to day "+run.until}</p>:<>
            {blocked?<p className="warn">{blocked}</p>:<>
              <p>Always stop for danger, family emergencies, payroll trouble and commitments. Progress saves when you stop. One month runs each day through the same date next month, or its last day. Next decision waits up to one year for a selected stop.</p>
              <div className="row-buttons">{choices.map(({label,days})=>
                <button key={label} className="btn" disabled={!days}
                  onClick={()=>setRun({current:town,until:town.day+days,untilReturn:label==="Next return",weeks:[]})}>{label}</button>)}</div>
              {!town.outings.length&&!town.overland?.active.length&&<p>No crews away.</p>}
              {choices.length===4&&<p>Season and year unlock after the Long Peace and a legacy choice.</p>}
            </>}
            <Instructions town={town} act={act} close={close}/>
          </>}
          {running&&<p>Stop before leaving to save completed days.</p>}
          {run?.reason&&run.weeks.length>0&&<>
            <p role="status">{saveStatus}</p>
            <WeeklyReport weeks={run.weeks}/>
          </>}
        </div>
        <div className="row-buttons">
          <button key={run?"progress":"cancel"} autoFocus={!!run} className="btn" onClick={close}>{running?"Stop":"Close"}</button>
        </div>
      </div>
    </Modal>,document.body)}
  </>;
}
