import {stationPlan} from "../../sim/town/stationRaid";
import {stalledDays,waitingDays} from "../../sim/town/freightPlan";
import {useEffect,useState} from "react";
import {Fold,onShowTarget} from "../Fold";
import {spendingNote} from "../../sim/town/services";
import {FieldBook} from "./Archaeology";
import {StationDefence} from "./StationDefence";
import {DelveMap} from "./DelveMap";
import {StationLinks} from "./StationLinks";
import {availableSupply} from "../../sim/town/stationDuties";
import {facilities,projects} from "../../sim/town/stationServices";
import {Freight} from "./Freight";
import { materialWords, type TownState } from "../../sim/town";
import { changeFoothold, footholdRules, restLimit, footholdStatus } from "../../sim/town/foothold";
import { askConfirm } from "../Confirm";
import { showFold } from "../Fold";
import { ix } from "../game";
import type { Act } from "./shared";

export function Foothold({town,act}:{town:TownState;act:Act}) {
  const [page,select]=useState("Overview");
  useEffect(()=>onShowTarget(id=>{
    if(id==="station-freight")select("Logistics");
    if(id==="station-defence")select("Defence");
    if(id==="station-overview")select("Overview");
  }),[]);
  const s = footholdStatus(ix,town);
  if (!s.visible) return null;
  const station = town.foothold;
  const {gold,materials,relief} = footholdRules;
  const price = gold+" gold, "+materialWords(ix,materials);
  const status = !station ? "Optional" : station.cut ? "Supply line cut" : station.evacuated ? "Evacuated" : station.paused ? "Closed by guild" : s.active ? "Open" : "Suspended";
  const action = !station ? "found" : station.paused ? "resume" : "pause";
  const last = station?.last;
  const blocked = action !== "pause" && s.blocked;
  async function change() {
    if (action==="found" && !await askConfirm({
      message:"Open a foothold in the Old Delve?",
      notes:[price+" · "+(town.gold-gold)+" gold left.",
        spendingNote(ix,town,gold),
        "The charter is permanent. You can close and reopen the station for free. The forward camp keeps working independently."],
      ok:"Open foothold",
    })) return;
    act(t=>t===town ? changeFoothold(ix,t,action) : t);
  }
  const tabs=station?["Overview","Construction","Logistics","Residents","Services","Defence","Discoveries"]:["Overview","Discoveries"];
  return <Fold id="station" title="Old Delve · Floor 5" summary={status}>
    <section id="foothold" className="station-page">
    <nav aria-label="Foothold sections">{tabs.map(tab=><button key={tab} className="btn" aria-pressed={page===tab} onClick={()=>select(tab)}>{tab}</button>)}</nav>
    <h3 id={page==="Defence"?"station-defence":page==="Overview"?"station-overview":undefined}>Floor 5 foothold · <strong className={s.active?"good":station?"warn":""}>{status}</strong></h3>
    {station&&(page==="Defence"||station.raid||station.cut||station.evacuated)&&<StationDefence town={town} act={act}/>}
    <div className="station-layout">
    {station&&<DelveMap town={town} open={s.active}/>}
    <div>
    {page==="Discoveries"&&<FieldBook town={town} act={act}/>}
    {page==="Overview"&&<>

    <p>A lamp and a place to put your pack down on the way home. Crews and porters returning from floor 6 or deeper normally shed up to {relief} travel and exploration fatigue. Combat fatigue stays.</p>
    <p className="small">The station must be open when they return. Everyone still leaves from town and comes home for pay, healing and supplies. All depths remain accessible without it.</p>
    <ul>
      <li>Gateway 5 · {s.gate ? s.gate.damaged?"breached":s.gate.setting : "not sealed"}{" "}
        <button className="link" onClick={()=>showFold("hearthstone","seal-5")}>Review seal</button></li>
      <li>Old Delve · {s.population} monsters · safe at {s.limit} or fewer</li>
      <li>Forward camp · {s.camp?.level ? "level "+s.camp.level : s.camp?.work ? "building" : "needed"}{" "}
        {s.gate&&<button className="link" onClick={()=>showFold("dig-sites","dig-floor-5")}>Floor 5 dig sites</button>}</li>
    </ul>
    {station ? <>
      <p>Opened day {station.founded} · {station.visits} {station.visits===1?"stop":"stops"}</p>
      {last&&<p>Day {last.day} · {last.crew} came up from floor {last.depth} · −{last.relief} fatigue each</p>}
    </> : <p>One-time charter · {price}</p>}
    </>}
    {s.warning&&<p className="warn">{s.warning}</p>}
    {s.blocked&&<p className="warn">{s.blocked}</p>}
    {page==="Overview"&&<button className="btn" disabled={!!blocked || !!town.closed} onClick={change}>
      {action==="found"?"Open foothold":action==="pause"?"Close foothold":"Reopen foothold"}
    </button>}
    {station&&(page==="Overview"||page==="Logistics"||(page==="Construction"&&station.lowerCage&&!station.lowerCage.enabled))&&<StationLinks town={town} act={act}/>}
    {station&&<Freight town={town} act={act} page={page}/>}
    </div></div></section></Fold>;
}

export function FootholdPreview({town}:{town:TownState}) {
  if (!town.foothold || town.orders.targetFloor <= footholdRules.floor) return null;
  const s = footholdStatus(ix,town);
  const enabled=facilities.filter(id=>town.foothold?.facilities?.[id]?.enabled);
  return <p className="small">Floor 5 foothold · {town.foothold.paused ? "closed by guild" :
    s.active ? s.warning??"Up to "+restLimit(town)+" less fatigue if open on return from floor 6 or deeper." : s.blocked}{" "}
    {s.active&&enabled.map(id=><span key={id}>{projects[id].name} · {availableSupply(town,projects[id].supply)?"on":"no spare supplies"}. </span>)}
    <button className="link" onClick={()=>showFold("station","foothold")}>Review foothold</button></p>;
}

export function StationNotices({town}:{town:TownState}){
  const f=town.foothold;
  if(!f||town.closed)return null;
  const status=footholdStatus(ix,town);
  const wait=waitingDays(town);
  const {raid,attack,defence}=stationPlan(ix,town);
  return <>
    {raid&&<button className={"btn "+(attack>defence?"warn":"")} onClick={()=>showFold("station","station-defence")}>
      Landing raid · night {raid.due} · {attack} attack against {defence} defence · {attack>defence?(attack-defence)+" short":"covered"} · Review defence
    </button>}
    {status.warning&&<button className="btn warn" onClick={()=>showFold("party","party-heading")}>
      {status.warning} Prepare a crew →
    </button>}
    {!f.paused&&!status.active&&<button className="btn warn" onClick={()=>showFold("station",f.cut||f.evacuated?"station-defence":"station-overview")}>
      Old Delve · {f.stranded?.length?"Rescue needed":f.cut?"Supply line cut":f.evacuated?"Evacuated":"Suspended"} · {f.cut||f.evacuated?"Review landing":status.blocked}
    </button>}
    {wait>=stalledDays&&!f.paused&&<button className="btn warn" onClick={()=>showFold("station","station-freight")}>
      Foothold freight · {wait} days without dispatch · Review delivery
    </button>}
  </>;
}
