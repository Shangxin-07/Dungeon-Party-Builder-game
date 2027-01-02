import {askConfirm} from "../Confirm";
import {beneficiary} from "../../sim/town/wills";
import {office} from "../../sim/town/guildMaster";
import {appoint,buyVeteranHome,careerBlock,careers,housing,incumbent,payVeteran,pension,
  prestige,teacher,weeklyWage,type Career as Job} from "../../sim/town/retirement";
import {WillEditor,WillLine} from "./Generations";
import {ageing} from "../../sim/town/ageing";
import {RelationshipHistory} from "./RelationshipHistory";
import {AmbitionHistory} from "./AmbitionHistory";
import {awaySet,readyAtHome} from "../../sim/town/read";
import {retirementPlan,retirementLimits,veteranGoal} from "../../sim/town/settlement";
import {pupils,takePupil,priorLessons,lessonSkill,writeFormer,hearAccount} from "../../sim/town/succession";
import {Moment} from "../art/Moment";
import {useState} from "react";
import type {Hero} from "../../sim/hero";
import {standing,type TownState} from "../../sim/town";
import {deferService,dreams,obligations,passOn,retire,retireAt,retireBlock,roles,savings,serviceNotice,
  successors,trips,unfinished,visitors,visitRetiree,weeklyBenefit,workplace,type Retiree} from "../../sim/town/settlement";
import {tales,nextFloor} from "../../sim/town/stories";
import {Portrait,SheetAccess} from "../art/Portrait";
import {Modal} from "../Controls";
import {showFold} from "../Fold";
import {ix} from "../game";
import {Badge} from "./Alignment";
import type {Act} from "./shared";

type Props={town:TownState;act:Act};

function benefit(t:TownState,h:Hero,role:Job){
  if(role==="At home")return "No post required. Keep savings, family ties and visits. Choose work later.";
  if(!prestige(role))return weeklyWage(role)+" gold a week in personal savings from outside employers."+
    (role==="School instructor"?" Teach successive pupils, with one lesson on enrolment. Coach across classes.":
      role==="Mentor"?" Teach one pupil and coach lower-level adventurers.":"");

  const n=weeklyBenefit(t,h,role);
  return role==="Blacksmith"?n+" iron "+(n===1?"band":"bands")+" per week":
    "+"+n+" morale per week for "+(role==="Advisor"?"heroes at home with fewer than five trips":"everyone at home");
}

function Career({town:t,h}:{town:TownState;h:Hero}){
  const rec=t.records[h.id],life=ageing(t,h);
  return <div className="service-career">
    <Portrait hero={h} size={66}/>
    <div><strong>{h.name} · {ix.cls(h.classId).name} {h.level}</strong> <Badge hero={h}/>
      <div>{life&&"Age "+life.age+" · "}{rec&&"Joined day "+rec.joined+" · "}{trips(t,h)} trips · {rec?.kills??0} kills</div>
      <div>Deepest floor {rec?.deepest??0} · {savings(t,h)} gold saved</div>
    </div>
  </div>;
}

function Toast({town:t,r}:{town:TownState;r:Retiree}){
  return <>
    <Career town={t} h={r.hero}/>
    <p>Retired day {r.day} · {housing(t,r.hero.id).description}</p>
    {r.changes?.map((c,i)=><div key={i}>Day {c.day} · {c.from} → {c.to}</div>)}
    {r.farewell&&<blockquote>{r.hero.name} · “{r.farewell}”</blockquote>}
    {r.reply&&r.guest&&<blockquote>{r.guest.name} · “{r.reply}”</blockquote>}
    {r.gift&&<p>{r.guest?.name??"The guild"} presented {r.hero.name} with {r.gift}.</p>}
    {t.masters?.at(-1)?.id===r.hero.id?<p>Holds the guild seal. The master takes no civilian wage.</p>:
      <p>{r.role} · {benefit(t,r.hero,r.role)}{r.role!=="At home"&&" · "+ix.building(workplace(r.role)).name+" must be open"}</p>}
  </>;
}

export function TownVeteran({town:t,act,building}:Props & {building:string}){
  const r=t.settlement?.retired.find(x=>prestige(x.role)&&workplace(x.role)===building);
  if(!r)return null;
  const open=standing(t,building);
  return <details className="town-veteran">
    <summary>{r.hero.name} · {r.role} · {open?"At work":"Awaiting repairs"}</summary>
    <Toast town={t} r={r}/>
    <Training town={t} act={act} r={r}/>
    <p>Coaches lower-level heroes in classes they share. Up to three trips with +10% base expedition XP per pupil.</p>
    <Reunion town={t} act={act} r={r}/>
  </details>;
}

function Reunion({town:t,act,r}:Props & {r:Retiree}){
  const open=r.role==="At home"||standing(t,workplace(r.role));
  const guests=visitors(t,r.hero.id);
  const next=(r.reunion?.day??r.day)+7;
  return <>
    {r.reunion&&<blockquote>Day {r.reunion.day} · {r.reunion.name} · “{r.reunion.text}”</blockquote>}
    {open&&!t.closed&&(next>t.day?<p>Next visit from day {next}.</p>:guests.length?
      <><p>Catch up with an old companion. One visit a week, recorded in their diaries.</p>
      {guests.map(h=><button key={h.id} className="btn" onClick={()=>act(u=>visitRetiree(u,r.hero.id,h.id))}>Visit with {h.name}</button>)}</>:
      <p>No former companions available at home.</p>)}
  </>;
}

function Employment({town:t,act,r}:Props & {r:Retiree}){
  const [role,setRole]=useState<Job>(r.role);
  const {hero:h}=r;
  const prior=incumbent(t,role);
  const need=careerBlock(t,h.id,role);
  const {cost}=housing(t,h.id);
  const paid=r.pensionDay||t.afterStone?.pensions.includes(h.id);
  return <section>
    {t.masters?.at(-1)?.id===h.id?
      <button className="btn" onClick={()=>showFold("memorial","guild-master")}>Review succession →</button>:<>
    <h4>Work after retirement</h4>
    <label>Choose work for {h.name} <select value={role} onChange={e=>setRole(e.target.value as Job)}>
      {careers.map(job=><option key={job} value={job}>{job}{prestige(job)?" · unique":""}</option>)}
    </select></label>
    {role!==r.role&&<>
      <p>{benefit(t,h,role)}</p>
      {prior&&<p className="warn">{prior.hero.name} will step down and stay in town. Current pupils can finish their lessons.</p>}
      {need?<p>{need==="Needs "+workplace(role)?"Needs "+ix.building(workplace(role)).name:need}</p>:
        <button className="btn" onClick={async()=>{
          if(await askConfirm({message:role==="At home"?"Have "+h.name+" step down?":"Appoint "+h.name+" as "+role+"?",
            detail:(prior?prior.hero.name+" steps down. ":"")+(r.role!=="At home"?h.name+" leaves the "+r.role+" post. ":"")+benefit(t,h,role),
            ok:prior?"Confirm handover":"Confirm change"}))act(u=>appoint(u,h.id,role,prior?.hero.id));
        }}>{prior?"Review handover":role==="At home"?"Step down":"Change work"}</button>}
    </>}
    </>}
    <h4>Savings and housing</h4>
    <p>{savings(t,h)} gold saved · {housing(t,h.id).description}</p>
    {!!cost&&t.land&&<button className="btn" disabled={savings(t,h)<cost+20} onClick={async()=>{
      if(await askConfirm({message:"Buy a home for "+h.name+"?",detail:cost+" gold from personal savings. Keep at least 20 gold.",ok:"Buy home"}))
        act(u=>buyVeteranHome(u,h.id));
    }}>Buy a home · {cost} from personal savings · keep 20</button>}
    {paid?<p>Guild pension paid · {pension} gold</p>:t.afterStone?.finish?
      <button className="btn" disabled={t.gold<pension} onClick={async()=>{
        if(await askConfirm({message:"Pay "+h.name+" a pension?",detail:pension+" gold from the treasury into personal savings. Once per veteran.",ok:"Pay pension"}))
          act(u=>payVeteran(u,h.id));
      }}>Pay pension · {pension} guild gold once</button>:<p>Pensions open in the Long Peace or after the Kiln watch.</p>}
  </section>;
}

function Training({town:t,act,r}:Props & {r:Retiree}){
  const [id,select]=useState("");
  const choices=pupils(t,r);
  const selected=choices.find(x=>x.id===id);
  const p=r.pupil,skill=lessonSkill(r.hero);
  if(!teacher(r.role)&&!p)return null;
  const open=standing(t,workplace(r.role));
  return <section>
    <h4>Passing on {skill}</h4>
    {r.alumni?.map(a=><p key={a.id}>{a.name} · finished day {a.finished} · {a.keepsake}</p>)}
    {p&&<p>{p.name} · {p.lessons}/3 lessons · {p.finished!==undefined?"Finished day "+p.finished+" · "+p.result:
      !t.roster.some(h=>h.id===p.id)?"No longer on the roster":!open?"Paused for repairs":"Next lesson after a safe dungeon return"}</p>}
    {p?.keepsake&&<p>{p.name} gave {r.hero.name} {p.keepsake}.</p>}
    {(choices.length>0||p&&p.finished===undefined)&&<p>Each further lesson requires the pupil’s whole crew to return from the dungeon without retreat or desertion while the workplace is open. Overland journeys give no lesson credit.</p>}
    {choices.length?<><p>{r.role==="School instructor"?"One pupil at a time. First lesson at enrolment, then up to two dungeon returns.":"One pupil per veteran. Up to three dungeon returns."} Crew and story assignments stay as they are.</p>
      <label>Choose a pupil <select style={{maxWidth:"100%"}} value={selected?.id??""} onChange={e=>select(e.target.value)}>
        <option value="">Decide later</option>
        {choices.map(h=>{
          const n=priorLessons(t,r,h.id);
          return <option key={h.id} value={h.id}>{h.name} · {trips(t,h)} trips{n?" · "+n+(n===1?" lesson":" lessons")+" credited":""}</option>;
        })}
      </select></label>
      {selected&&<><p>{priorLessons(t,r,id)}/3 lessons · {selected.lessons?.includes(skill)?"Refresher · +3 morale":"Permanent +1 "+skill}</p>
        <button className="btn" onClick={()=>{act(u=>takePupil(u,r.hero.id,id));select("");}}>Have {r.hero.name} teach {selected.name}</button></>}
    </>:!p&&<small>{open?"Needs a less experienced adventurer at home.":"Repair the workplace to start lessons."}</small>}
  </section>;
}

function OldHands({town:t,act}:Props){
  const away=awaySet(t);
  const letters=Object.entries(t.records).flatMap(([id,rec])=>{
    const d=rec.dismissedHero;
    if(!d||t.roster.some(h=>h.id===id))return [];
    return <div key={id}><p>{d.name} · dismissed {d.day!==undefined&&"on day "+d.day}</p>
      {d.reply?<blockquote>Day {d.reply.day} · “{d.reply.words}”</blockquote>:d.sent!==undefined?
        <p>Letter sent · expect a reply on day {d.sent+3}</p>:
        <button className="btn" disabled={!!t.closed} onClick={()=>act(u=>writeFormer(u,id))}>Write to {d.name}</button>}</div>;
  });
  const accounts=t.roster.flatMap(h=>{
    const a=t.records[h.id]?.walkedHome;
    if(!a)return [];
    return <div key={h.id}><p>{h.name} · came back alone on day {a.day}</p>
      {a.words?<blockquote>Day {a.heard} · “{a.words}”</blockquote>:readyAtHome(h,away)&&!t.closed?
        <button className="btn" onClick={()=>act(u=>hearAccount(u,h.id))}>Hear {h.name}’s account</button>:<small>Wait until fit and home.</small>}</div>;
  });
  return <>
    {!!accounts.length&&<details><summary>After desertion · {accounts.length}</summary><p>Listening leaves existing grudges intact.</p>{accounts}</details>}
    {!!letters.length&&<details><summary>Letters to former members · {letters.length}</summary><p>Ask how they’re getting on. This won’t invite them back.</p>{letters}</details>}
  </>;
}

export function Service({town:t,act}:Props){
  const [choice,choose]=useState<{id:string;role:Job}>();
  const [limit,more]=useState(4);
  const [retiredLimit,expand]=useState(4);
  const [retiredFilter,find]=useState("");
  const [heir,setHeir]=useState("");
  const [celebrate,setCelebrate]=useState("");
  const goals=dreams(t);
  const crew=t.roster.filter(h=>!h.porter&&!h.untrained);
  const left=(h:Hero)=>retireAt(t,h)-trips(t,h);
  const [filter,setFilter]=useState("");
  const longService=crew.filter(h=>-left(h)>=retireAt(t,h)).sort((a,b)=>left(a)-left(b));
  const notice=serviceNotice(t);
  const veterans=t.settlement?.retired??[];
  const shown=veterans.map(r=>({r,post:office(t,r)})).filter(({r,post})=>
    (r.hero.name+" "+post.role).toLowerCase().includes(retiredFilter.trim().toLowerCase())).reverse();
  const guest=veterans.find(r=>r.hero.id===celebrate);
  const hero=crew.find(h=>h.id===choice?.id);
  const matches=crew.filter(h=>(h.name+" "+goals[h.id]).toLowerCase().includes(filter.trim().toLowerCase())).sort((a,b)=>left(a)-left(b));
  const brooch=hero&&beneficiary(t,hero.id,true);
  const gear=hero&&beneficiary(t,hero.id);
  const files=t.parties.filter(p=>hero&&p.heroes.includes(hero.id));
  const leads=hero?unfinished(t,hero.id):[];
  return <>
    <details id="retirement" className="service-board">
      <summary>Retirement &amp; service · {crew.filter(h=>left(h)<=0).length} reached their target · {veterans.length} retired</summary>
      {!!longService.length&&<details><summary>At least twice their trip target · {longService.length} {longService.length===1?"veteran":"veterans"}</summary>
        {longService.map(h=><p key={h.id}>{h.name} · {trips(t,h)} trips · wanted {retireAt(t,h)} · {goals[h.id]}</p>)}
      </details>}
      <p>Retirement is optional. Retire at home even when every guild post is filled. Choose civilian work or arrange a handover in a retired hero’s entry. A preferred guild post doubles its weekly benefit.</p>
      {notice&&<div>
        <p>Remind me about {notice.h.name} · Morning orders show each reminder for up to three days.</p>
        {([7,30] as const).map(days=><button key={days} className="btn" onClick={()=>act(u=>deferService(u,notice.h.id,days))}>In {days} days</button>)}
        <button className="btn" onClick={()=>act(u=>deferService(u,notice.h.id,"stop"))}>Keep {notice.h.name} adventuring · stop reminders</button>
      </div>}
      <OldHands town={t} act={act}/>
      {veterans.length>4&&<label>Find a retiree <input type="search" value={retiredFilter} onChange={e=>{find(e.target.value);expand(4);}} placeholder="Name or current job"/></label>}
      {shown.slice(0,retiredLimit).map(({r,post})=><details key={r.hero.id}>
        <summary>{r.hero.name} · {post.role} since day {post.day}</summary>
        <Toast town={t} r={r}/>
        {!t.closed&&<Employment key={r.role} town={t} act={act} r={r}/>}
        {!prestige(r.role)&&<Reunion town={t} act={act} r={r}/>}
        <WillLine will={t.records[r.hero.id]?.will}/>
        {[t.records[r.hero.id]?.bequest,t.records[r.hero.id]?.received].map((gift,i)=>gift&&
          <p key={i}>{gift.relic.name} · {gift.heir?"passed to "+gift.heirName+" on day "+gift.day:"awaiting an heir"}</p>)}
        <AmbitionHistory town={t} h={r.hero}/>
        <RelationshipHistory town={t} id={r.hero.id}/>
        <Training town={t} act={act} r={r}/>
        {t.stories?.threads.filter(q=>q.who===r.hero.id&&(q.ending||q.finale)).map(q=><p key={q.who}>{tales[q.key].title} · {q.ending} {q.finale}</p>)}
        {unfinished(t,r.hero.id).map(q=><div key={q.who}>{tales[q.key].title}
          {successors(t,r.hero.id).map(x=><button className="btn" key={x.id} onClick={()=>act(u=>passOn(u,q.who,x.id))}>Pass to {x.name}</button>)}</div>)}
        {t.stories?.threads.filter(q=>q.who===r.hero.id&&q.heirName).map(q=><p key={q.who}>{tales[q.key].title} · Passed to {q.heirName}</p>)}
        {prestige(r.role)&&<button className="btn" onClick={()=>showFold("buildings","building-"+workplace(r.role))}>Visit {r.hero.name} at work →</button>}
        <button className="btn" onClick={()=>showFold("parties-on-file","parties-on-file-heading")}>Review succession →</button>
      </details>)}
      {shown.length>retiredLimit&&<button className="btn" onClick={()=>expand(retiredLimit+4)}>Show more retirees · {shown.length-retiredLimit} left</button>}
      <label>Find a career <input type="search" value={filter} onChange={e=>{setFilter(e.target.value);more(4);}} placeholder="Name or preferred job"/></label>
      <p>{Math.min(limit,matches.length)} of {matches.length} careers · longest overdue first</p>
      <div className="service-cards">{matches.slice(0,limit).map(h=>{
        const plan=retirementPlan(t,h),goal=veteranGoal(t,h,goals[h.id]!);
        const tasks=left(h)<=0?obligations(t,h):[];
        return <article key={h.id}>
          <Career town={t} h={h}/>
          <p>Wants to be {goals[h.id]} · {left(h)>0?left(h)+(left(h)===1?" trip":" trips")+" to go":"Trip target reached"}</p>
          {goal&&<p className="small">{goal}</p>}
          {plan.earned?<small>Retirement target met at {plan.earned} trips. Further service is optional.</small>:<details><summary>Why {plan.target} trips?</summary>
            <p>Personal target · {plan.base} trips</p>
            {plan.factors.map(f=><div key={f.reason}>{f.reason} · {f.change>0?"+":""}{f.change}</div>)}
            <small>Minimum {retirementLimits.min} · maximum {retirementLimits.max} trips</small>
          </details>}
          {left(h)<=2&&notice?.h.id!==h.id&&<button className="btn" onClick={()=>act(u=>deferService(u,h.id,7))}>
            {(t.records[h.id]?.retirementPrompt?.day??0)>t.day?"Reminder on day "+t.records[h.id]!.retirementPrompt!.day+" · reset to 7 days":"Remind me in 7 days"}
          </button>}
          {tasks.map((v,i)=><button className="btn" key={i} onClick={()=>v.fold==="event"?window.dispatchEvent(new Event("dpb-review-evening")):showFold(v.fold,v.target??v.fold+"-heading")}>{v.text} →</button>)}
          {left(h)<=0&&!tasks.length&&!t.closed&&<button className="btn btn-main" onClick={()=>{setHeir("");choose({id:h.id,role:"At home"});}}>
            Discuss retirement<small>Stay at home · no post needed</small>
          </button>}
          {left(h)<=0&&!tasks.length&&!t.closed&&roles.map(role=>{
            const block=retireBlock(t,h,role);
            if(block)return null;
            return <button className="btn" key={role} onClick={()=>{setHeir("");choose({id:h.id,role});}}>
              Discuss {role}{role===goals[h.id]?" ★":""}
              <small>{benefit(t,h,role)}</small>
            </button>;
          })}
        </article>;
      })}</div>
      {limit<matches.length&&<button className="btn" onClick={()=>more(limit+4)}>Show more careers · {matches.length-limit} left</button>}
    </details>
    {hero&&choice&&<Modal name="Discuss retirement" kind="inbox" close={()=>choose(undefined)}>
      <section className="mailbox service-dialog">
        <header><h2><Moment kind="decision"/>Retire {hero.name}?</h2><button className="btn" onClick={()=>choose(undefined)}>Cancel</button></header>
        <div className="mail-list">
          <SheetAccess.Provider value={null}><Career h={hero} town={t}/></SheetAccess.Provider>
          <label>Optional work after retirement<select value={choice.role} onChange={e=>choose({...choice,role:e.target.value as Job})}>
            {careers.map(job=>{
              const need=careerBlock(t,hero.id,job);
              const reason=incumbent(t,job)?"Post filled":need==="Needs "+workplace(job)?"Needs "+ix.building(workplace(job)).name:need;
              return <option key={job} value={job} disabled={!!reason}>{job}{reason?" · "+reason:""}</option>;
            })}
          </select></label>
          <p>Preferred post · {goals[hero.id]}. {benefit(t,hero,choice.role)}</p>
          <p className="warn">Permanent. {hero.name} leaves the roster, returns all kit and pack items to stores and gives up town duties. Work can change later.</p>
          <p>{housing(t,hero.id).description} · personal savings stay with {hero.name}.</p>
          <WillEditor town={t} h={hero} act={act}/>
          <p>Named gear · {gear?"first claim for "+gear.name:"available to the guild"}. Brooches · {brooch?"first claim for "+brooch.name:"children and godchildren can claim"}. Claims are separate from story succession.</p>
          {!!files.length&&<p>Vacancies · {files.map(p=>p.name).join(", ")}</p>}
          {!!leads.length&&<><p>Unfinished · {leads.map(q=>tales[q.key].title+" · floor "+(q.stage==="done"?nextFloor(q):tales[q.key].floor)).join(", ")}</p>
            <label>Story successor<select value={heir} onChange={e=>setHeir(e.target.value)}>
              <option value="">Decide later</option>{successors(t,hero.id).map(x=><option key={x.id} value={x.id}>{x.name} · {ix.cls(x.classId).name}</option>)}</select></label></>}
          <button className="btn btn-main" onClick={()=>{act(u=>retire(u,hero.id,choice.role,heir||undefined));choose(undefined);find("");setCelebrate(hero.id);}}>Confirm retirement</button>
        </div>
      </section>
    </Modal>}
    {guest&&<Modal name="Retirement farewell" kind="inbox" close={()=>setCelebrate("")}>
      <section className="mailbox service-dialog">
        <header><h2><Moment kind="honour"/>A toast to {guest.hero.name}</h2><button className="btn" onClick={()=>setCelebrate("")}>Close</button></header>
        <div className="mail-list">
          <Toast town={t} r={guest}/>
          {prestige(guest.role)?<button className="btn btn-main" onClick={()=>{setCelebrate("");showFold("buildings","building-"+workplace(guest.role));}}>Visit {guest.hero.name} at work →</button>:
            <button className="btn btn-main" onClick={()=>setCelebrate("")}>Return to retirement &amp; service</button>}
        </div>
      </section>
    </Modal>}
  </>;
}
