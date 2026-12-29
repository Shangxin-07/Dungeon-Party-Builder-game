import {datedDay} from "../../sim/town/year";
import {madeItBack,rescueLine} from "./casualties";
import {reportedCrew,desertionLine} from "../../sim/town/rollCall";
import {earnedEndings,EndingPanel} from "./Ending";
import {tripKey} from "./shared";
import {useEffect, useRef, useState} from "react";
import type {Hero} from "../../sim/hero";
import type {TownState} from "../../sim/town";
import {RaidReview,notableNight,nightTitle} from "./RaidReview";
import type {RaidReport} from "../../sim/raid";
import {Modal} from "../Controls";
import {showFold} from "../Fold";
import {Portrait} from "../art/Portrait";
import {ix} from "../game";
import {Badge} from "./Alignment";
import type {Act} from "./shared";

export function acknowledge(t:TownState,id:string){
  return {...t,lossReports:t.lossReports?.map(x=>x.id===id?{...x,read:true}:x)};
}

type Person = Pick<Hero,"id"|"name"|"classId"|"alignment"> & Partial<Pick<Hero,"level">>;

export function RollEntry({town,hero,status,day}:{town:TownState;hero:Person;status:string;day:number}){
  const record=town.records[hero.id]??town.memorial.find(m=>m.heroId===hero.id)?.record;
  const close=town.roster.filter(h=>town.companions.bonds[h.id]?.some(b=>
    b.id===hero.id&&(b.connection||b.relationship==="friends"||b.returns>=3)));
  const witness=close.map(h=>({h,line:town.records[h.id]?.diary?.find(e=>
    e.day===day&&e.words.includes(hero.name))})).find(x=>x.line);
  return <article className="roll-entry">
    <Portrait hero={hero} size={80}/>
    <div><strong>{hero.name} · {status}</strong>
      <div>{ix.cls(hero.classId).name} {hero.level&&" · Level "+hero.level} <Badge hero={hero}/></div>
      {record&&<small>Joined day {record.joined} · {record.trips} {record.trips===1?"expedition":"expeditions"}</small>}
      {!!close.length&&<div>Close ties · {close.map(x=>x.name).join(", ")}</div>}
      {witness&&<blockquote>{witness.h.name} · “{witness.line!.words}”</blockquote>}
    </div>
  </article>;
}

// Reports remain reviewable. Only the people on the displayed page are acknowledged.
export function morningQueue(town:TownState){
  const night=town.pit.at(-1);
  const wall=night?.day===town.day-1&&notableNight(night)?night:undefined;
  const losses=town.lossReports?.filter(r=>!r.read)??[];
  const risen=town.roster.filter(h=>h.revival?.day===town.day);
  const returns=town.trips.filter(t=>t.back===town.day);
  const departures=returns.flatMap(t=>{
    const text=t.account?t.account.by+" left on floor "+t.account.floor+". The rest of the crew is unconfirmed.":desertionLine(reportedCrew(t)!);
    return text?[{key:tripKey(t),name:t.name,text}]:[];
  });
  const searches=returns.filter(t=>madeItBack(t)&&rescueLine(t));
  const ending=earnedEndings(town).find(c=>town.endings?.[c.id]&&!town.endings[c.id]!.read);
  const seen=town.morningSeen?.day===town.day?town.morningSeen.keys:[];
  const pages=[
    ...(losses.length?[{id:"loss",key:losses.map(r=>r.id+r.account).join("|"),title:"Casualty report"}]:[]),
    ...(departures.length?[{id:"depart",key:"depart-"+departures.map(d=>d.key).join("|"),title:"Desertion report"}]:[]),
    ...(risen.length||searches.length?[{id:"return",key:"return-"+[...risen.map(h=>h.id),...searches.map(tripKey)].join("|"),
      title:[risen.length&&"Back from the Temple",searches.length&&"Rescue"].filter(Boolean).join(" / ")}]:[]),
    ...(ending?[{id:"ending",key:"ending-"+ending.id,title:ending.title}]:[]),
    ...(wall?[{id:"wall",key:"wall-"+wall.day,title:nightTitle(wall)}]:[])
  ];
  // Old unread losses remain available by hand, without interrupting an unrelated night.
  const pending=pages.filter(p=>p.id==="loss"?losses.some(r=>r.day===town.day):
    p.id==="ending"||!seen.includes(p.key));
  return {pages,pending,wall,losses,risen,departures,searches,ending};
}

export function Morning({town,act,onWatch}:{town:TownState;act:Act;onWatch:(raid:RaidReport)=>void}){
  const {pages,pending,wall,losses,risen,departures,searches,ending}=morningQueue(town);
  // A loaded town normally waits for Review. A pending ending also brings up losses from the same day.
  const [open,setOpen]=useState(!!ending);
  const [review,setReview]=useState<string>();
  const keys=pending.map(p=>town.day+"/"+p.key);
  const previous=useRef(keys);
  useEffect(()=>{
    if(keys.some(k=>!previous.current.includes(k)))setOpen(true);
    if(!keys.length)setOpen(false);
    previous.current=keys;
  },[keys]);
  const page=review?pages.find(p=>p.key===review):(open||ending)?pending[0]:undefined;
  if(page?.id==="ending")return <EndingPanel town={town} act={act}/>;
  const raid=wall&&town.raids.find(r=>r.day===wall.day);
  const fallen=raid?.after.filter(h=>h.condition==="dead")??[];
  const close=()=>{
    setReview(undefined);
    if(!page||(page.id!=="loss"&&!pending.includes(page)))return;
    act(t=>page.id==="loss"?{...t,lossReports:t.lossReports?.map(r=>losses.includes(r)?{...r,read:true}:r)}:
      {...t,morningSeen:{day:t.day,keys:[...(t.morningSeen?.day===t.day?t.morningSeen.keys:[]),page.key]}});
  };
  const go=(fold:string,target=fold+"-heading")=>{close();showFold(fold,target)};
  const bodies=town.bodies.some(b=>losses.some(r=>r.people.some(h=>!h.resolved&&h.id===b.hero.id)));
  return <>
    {pages.filter(p=>p.id!=="ending").map(p=><button key={p.key} className="btn morning-link" onClick={()=>{
      setReview(p.key);
    }}>{p.title} · Review →</button>)}
    {page&&<Modal key={page.key} name="Morning audience" close={close} kind="inbox">
      <section className="audience">
        <header><strong>{datedDay(town.day)} · Guild Hall</strong><button className="btn" onClick={close}>Close</button></header>
        {page.id==="loss"&&<p>Closing marks these reports as read. The Memorial keeps the record.</p>}
        {!review&&pending[1]&&<p>Next · {pending[1].title}</p>}
        {page.id==="depart"&&departures.map(d=><section key={d.key}><h2>{d.name} · Desertion</h2><p>{d.text}</p></section>)}
        {page.id==="return"&&risen.map(h=><section key={h.id}>
          <h2>Back from the Temple</h2>
          <RollEntry hero={h} town={town} day={town.day} status="Resurrected"/>
          <p>{town.records[h.id]?.diary?.find(e=>e.day===town.day&&e.words.includes("Temple"))?.words}</p>
        </section>)}
        {page.id==="return"&&searches.map(t=><section key={tripKey(t)}>
          <h2>{t.name} · Rescue</h2><p>{rescueLine(t)}</p>
          {t.result.rescued?.map(h=><RollEntry key={h.id} hero={h} town={town} day={town.day} status="Rescued"/>)}
        </section>)}
        {page.id==="loss"&&losses.map(r=><section key={r.id} aria-label="Casualty report">
          <h2>{r.party} · Day {r.day}</h2>
          {r.people.map(h=><RollEntry key={h.id} town={town} day={r.day} status={h.resolved??(h.state==="dead"?"Fallen":h.state==="trapped"?"Trapped":"Missing")}
            hero={town.bodies.find(b=>b.hero.id===h.id)?.hero??town.roster.find(x=>x.id===h.id)??h}/>)}
          <p>{r.account}</p>
          {r.people.some(p=>!p.resolved&&p.state!=="dead")&&town.sites.some(s=>!s.outing)&&
            <button className="btn" onClick={()=>go("lost")}>Plan a search</button>}
          <button className="btn" onClick={()=>{setReview(undefined);act(t=>acknowledge(t,r.id));}}>Acknowledge</button>
        </section>)}
        {page.id==="wall"&&wall&&<RaidReview town={town} night={wall} go={go} onWatch={r=>{close();onWatch(r)}}/>}
        {page.id==="wall"&&fallen.map(h=><RollEntry key={h.id} hero={h} town={town} day={wall!.day} status="Fell at the wall"/>)}
        {page.id==="loss"&&bodies&&<button className="btn" onClick={()=>go("fallen")}>The fallen · Review resurrection and burial</button>}
      </section>
    </Modal>}
  </>;
}
