import {Moment} from "../art/Moment";
import {useState} from "react";
import type {Hero} from "../../sim/hero";
import {standing,type TownState} from "../../sim/town";
import {deferService,dreams,obligations,passOn,retire,retireAt,retireBlock,roles,savings,serviceNotice,
  successors,trips,unfinished,visitors,visitRetiree,weeklyBenefit,workplace,type Retiree,type Role} from "../../sim/town/settlement";
import {tales,nextFloor} from "../../sim/town/stories";
import {Portrait,SheetAccess} from "../art/Portrait";
import {Modal} from "../Controls";
import {showFold} from "../Fold";
import {ix} from "../game";
import {Badge} from "./Alignment";
import type {Act} from "./shared";

type Props={town:TownState;act:Act};

function benefit(t:TownState,h:Hero,role:Role){
  const n=weeklyBenefit(t,h,role);
  return role==="Blacksmith"?n+" iron "+(n===1?"band":"bands")+" per week":
    "+"+n+" morale per week for "+(role==="Advisor"?"heroes at home with fewer than five trips":"everyone at home");
}

function Career({town:t,h}:{town:TownState;h:Hero}){
  const rec=t.records[h.id];
  return <div className="service-career">
    <Portrait hero={h} size={66}/>
    <div><strong>{h.name} · {ix.cls(h.classId).name} {h.level}</strong> <Badge hero={h}/>
      <div>{rec&&"Joined day "+rec.joined+" · "}{trips(t,h)} trips · {rec?.kills??0} kills</div>
      <div>Deepest floor {rec?.deepest??0} · {savings(t,h)} gold saved</div>
    </div>
  </div>;
}

function Toast({town:t,r}:{town:TownState;r:Retiree}){
  return <>
    <Career town={t} h={r.hero}/>
    <p>Day {r.day} · {r.role} at the {ix.building(workplace(r.role)).name}</p>
    {r.farewell&&<blockquote>{r.hero.name} · “{r.farewell}”</blockquote>}
    {r.reply&&r.guest&&<blockquote>{r.guest.name} · “{r.reply}”</blockquote>}
    {r.gift&&<p>{r.guest?.name??"The guild"} presented {r.hero.name} with {r.gift}.</p>}
    <p>{benefit(t,r.hero,r.role)} while the building is open.</p>
  </>;
}

export function TownVeteran({town:t,act,building}:Props & {building:string}){
  const r=t.settlement?.retired.find(x=>workplace(x.role)===building);
  if(!r)return null;
  const open=standing(t,building);
  const guests=visitors(t,r.hero.id);
  const next=(r.reunion?.day??r.day)+7;
  return <details className="town-veteran">
    <summary>{r.hero.name} · {r.role} · {open?"At work":"Awaiting repairs"}</summary>
    <Toast town={t} r={r}/>
    <p>Coaches lower-level heroes in classes they share. Up to three trips with +10% base expedition XP per pupil.</p>
    {r.reunion&&<blockquote>Day {r.reunion.day} · {r.reunion.name} · “{r.reunion.text}”</blockquote>}
    {open&&!t.closed&&(next>t.day?<p>Next visit from day {next}.</p>:guests.length?
      <><p>Catch up with an old companion. One visit a week, recorded in their diaries.</p>
      {guests.map(h=><button key={h.id} className="btn" onClick={()=>act(u=>visitRetiree(u,r.hero.id,h.id))}>Visit with {h.name}</button>)}</>:
      <p>No former companions available at home.</p>)}
  </details>;
}

export function Service({town:t,act}:Props){
  const [choice,choose]=useState<{id:string;role:Role}>();
  const [heir,setHeir]=useState("");
  const [celebrate,setCelebrate]=useState("");
  const goals=dreams(t);
  const crew=t.roster.filter(h=>!h.porter&&!h.untrained);
  const left=(h:Hero)=>retireAt(t,h)-trips(t,h);
  const notice=serviceNotice(t);
  const veterans=t.settlement?.retired??[];
  const guest=veterans.find(r=>r.hero.id===celebrate);
  const hero=crew.find(h=>h.id===choice?.id);
  const files=t.parties.filter(p=>hero&&p.heroes.includes(hero.id));
  const leads=hero?unfinished(t,hero.id):[];
  return <>
    <details id="retirement" className="service-board">
      <summary>Retirement &amp; service · {crew.filter(h=>left(h)<=0).length} reached their target · {veterans.length} serving in town</summary>
      <p>Retirement is optional. Trip targets can change with injuries, morale and personal goals. A preferred job doubles its weekly benefit.</p>
      {notice&&<div>
        <p>Remind me about {notice.h.name} · Morning orders show each reminder for up to three days.</p>
        {([7,30] as const).map(days=><button key={days} className="btn" onClick={()=>act(u=>deferService(u,notice.h.id,days))}>In {days} days</button>)}
        <button className="btn" onClick={()=>act(u=>deferService(u,notice.h.id,"stop"))}>Keep {notice.h.name} adventuring · stop reminders</button>
      </div>}
      {veterans.map(r=><details key={r.hero.id}>
        <summary>{r.hero.name} · {r.role} since day {r.day}</summary>
        <Toast town={t} r={r}/>
        {t.stories?.threads.filter(q=>q.who===r.hero.id&&(q.ending||q.finale)).map(q=><p key={q.who}>{tales[q.key].title} · {q.ending} {q.finale}</p>)}
        {unfinished(t,r.hero.id).map(q=><div key={q.who}>{tales[q.key].title}
          {successors(t,r.hero.id).map(x=><button className="btn" key={x.id} onClick={()=>act(u=>passOn(u,q.who,x.id))}>Pass to {x.name}</button>)}</div>)}
        {t.stories?.threads.filter(q=>q.who===r.hero.id&&q.heirName).map(q=><p key={q.who}>{tales[q.key].title} · Passed to {q.heirName}</p>)}
        <button className="btn" onClick={()=>showFold("buildings","building-"+workplace(r.role))}>Visit {r.hero.name} at work →</button>
        <button className="btn" onClick={()=>showFold("parties-on-file","parties-on-file-heading")}>Review succession →</button>
      </details>)}
      <div className="service-cards">{crew.sort((a,b)=>left(a)-left(b)).map(h=>{
        const tasks=left(h)<=0?obligations(t,h):[];
        return <article key={h.id}>
          <Career town={t} h={h}/>
          <p>Wants to be {goals[h.id]} · {left(h)>0?left(h)+(left(h)===1?" trip":" trips")+" to go":"Trip target reached"}</p>
          {left(h)<=2&&notice?.h.id!==h.id&&<button className="btn" onClick={()=>act(u=>deferService(u,h.id,7))}>
            {(t.records[h.id]?.retirementPrompt?.day??0)>t.day?"Reminder on day "+t.records[h.id]!.retirementPrompt!.day+" · reset to 7 days":"Remind me in 7 days"}
          </button>}
          {tasks.map((v,i)=><button className="btn" key={i} onClick={()=>v.fold==="event"?window.dispatchEvent(new Event("dpb-review-evening")):showFold(v.fold,v.target??v.fold+"-heading")}>{v.text} →</button>)}
          {left(h)<=0&&!tasks.length&&roles.map(role=>{
            const block=retireBlock(t,h,role);
            return <button className="btn" key={role} disabled={!!block} onClick={()=>{setHeir("");choose({id:h.id,role});}}>
              Discuss {role}{role===goals[h.id]?" ★":""}
              <small>{block?.startsWith("Needs ")? "Needs "+ix.building(workplace(role)).name:block??benefit(t,h,role)}</small>
            </button>;
          })}
        </article>;
      })}</div>
    </details>
    {hero&&choice&&<Modal name="Discuss retirement" kind="inbox" close={()=>choose(undefined)}>
      <section className="mailbox service-dialog">
        <header><h2><Moment kind="decision"/>Retire as {choice.role}?</h2><button className="btn" onClick={()=>choose(undefined)}>Cancel</button></header>
        <div className="mail-list">
          <SheetAccess.Provider value={null}><Career h={hero} town={t}/></SheetAccess.Provider>
          <p>Preferred post · {goals[hero.id]}. At the {ix.building(workplace(choice.role)).name}, {hero.name} provides {benefit(t,hero,choice.role)} while open.</p>
          <p className="warn">Permanent. {hero.name} leaves the roster, returns all kit and pack items to stores and gives up town duties. This post will be filled.</p>
          {!!files.length&&<p>Vacancies · {files.map(p=>p.name).join(", ")}</p>}
          {!!leads.length&&<><p>Unfinished · {leads.map(q=>tales[q.key].title+" · floor "+(q.stage==="done"?nextFloor(q):tales[q.key].floor)).join(", ")}</p>
            <label>Story successor<select value={heir} onChange={e=>setHeir(e.target.value)}>
              <option value="">Decide later</option>{successors(t,hero.id).map(x=><option key={x.id} value={x.id}>{x.name} · {ix.cls(x.classId).name}</option>)}</select></label></>}
          <button className="btn btn-main" onClick={()=>{act(u=>retire(u,hero.id,choice.role,heir||undefined));choose(undefined);setCelebrate(hero.id);}}>Confirm retirement</button>
        </div>
      </section>
    </Modal>}
    {guest&&<Modal name="Retirement farewell" kind="inbox" close={()=>setCelebrate("")}>
      <section className="mailbox service-dialog">
        <header><h2><Moment kind="honour"/>A toast to {guest.hero.name}</h2><button className="btn" onClick={()=>setCelebrate("")}>Close</button></header>
        <div className="mail-list">
          <Toast town={t} r={guest}/>
          <button className="btn btn-main" onClick={()=>{setCelebrate("");showFold("buildings","building-"+workplace(guest.role));}}>Visit {guest.hero.name} at work →</button>
        </div>
      </section>
    </Modal>}
  </>;
}
