import {Inscription,StoredHistory} from "./ItemHistory";
import {MaterialPreview} from "./MaterialPreview";
import {plural} from "../Heroes";
import {useRef,useState} from "react";
import {EQUIP_SLOTS,type EquipSlot,type Hero} from "../../sim/hero";
import {forgeable,stateFor} from "../../sim/equipment";
import {gearCheck} from "../../sim/report";
import type {TownState} from "../../sim/town";
import {owedTotal,retainerBill} from "../../sim/town/read";
import {ix} from "../game";
import {ItemIcon} from "../art/Icon";
import {DERIVED_LABELS} from "../Watch";
import {describeItem,SLOT_NAMES,type Act} from "./shared";
import {weaponChoices,abilityChanges,attackLine,gearOptions,gearChanges,previewGear,suggested} from "./gearComparison";

function Piece({id}:{id?:string}){
  if(!id)return <span>Empty</span>;
  const item=ix.item(id);
  const g=stateFor(item);
  return <><strong><ItemIcon id={id}/> {item.name}</strong>
    <span>{[describeItem(item).replace(/^\d+\/12 wear,? */, ""),...item.abilities?.map(a=>ix.ability(a).name)??[]].filter(Boolean).join(" · ")}</span>
    {forgeable(item)&&<small>{12-g.wear}/12 condition{g.rune!=="none"?" · "+g.rune:""}</small>}</>;
}

export function Loadout({town,h,act,preview=false}:{town:TownState;h:Hero;act?:Act;preview?:boolean}){
  const compare=useRef<HTMLDivElement>(null);
  const reveal=()=>requestAnimationFrame(()=>compare.current?.scrollIntoView({block:"start"}));
  const [slot,setSlot]=useState<EquipSlot>("weapon");
  const [selection,choose]=useState("");
  const [notice,say]=useState("");
  const old=h.equipment[slot];
  const options=act||preview?gearOptions(ix,town,h,slot):[];
  const deal=options.find(d=>d.label===selection);
  const after=deal?previewGear(town,h,slot,deal):undefined;
  const changes=after?gearChanges(ix,h,after,slot):[];
  const fixed=changes.some(c=>c.from!==c.repair);
  const floor=town.orders.targetFloor;
  const left=town.gold-(deal?.gold??0);
  const due=retainerBill(ix,town)+owedTotal(town);
  const blade=after?.equipment.offhand;
  const proposed=after?.equipment[slot];
  const oldRune=old?stateFor(ix.item(old)).rune:"none";
  const losesRune=oldRune!=="none"&&(!proposed||stateFor(ix.item(proposed)).rune!==oldRune);
  const {lost,gained}=after?abilityChanges(ix,h,after):{lost:[],gained:[]};
  const weapons=act||preview?weaponChoices(ix,town,h):[];
  return <div className="loadout">
    <div className="loadout-slots">{EQUIP_SLOTS.map(key=>{
      const id=h.equipment[key];
      const hint=act&&(key==="weapon"?weapons[0]?.id:suggested(ix,town,h,key));
      const wear=id && ix.item(id).gear?.wear;
      return <button key={key} aria-pressed={key===slot} onClick={()=>{setSlot(key);choose("");say("");reveal()}}>
        {SLOT_NAMES[key]}<strong>{id?<><ItemIcon id={id}/> {ix.item(id).name}</>:"Empty"}</strong>
        {hint&&<small>Compare · {ix.item(hint).name}</small>}
        {!!wear&&<small className={wear>=6?"warn":""}>{12-wear}/12 condition</small>}
      </button>;
    })}</div>
    <div ref={compare} className="compare-work">
      {slot==="weapon"&&!deal&&!!weapons.length&&<div className="crew-actions">{weapons.map(w=>
        <button className="btn" key={w.id} onClick={()=>{choose(options.find(o=>o.itemId===w.id)!.label);say("");reveal()}}>
          Compare {ix.item(w.id).name} · {w.gold?w.gold+" gold":"stores"}{w.trade?" · Trade-off":""}
        </button>)}</div>}
      {(act||preview)&& (options.length?<label>Compare {SLOT_NAMES[slot].toLowerCase()}
        <select value={deal?.label??""} onChange={e=>{choose(e.target.value);say("");reveal()}}>
          <option value="">Choose equipment or work…</option>
          {options.map(d=><option key={d.label} value={d.label}>{d.label}{d.gold?" · "+d.gold+" gold":""}</option>)}
        </select></label>:<p>No replacements available.</p>)}
      {notice&&<p role="status">{notice}</p>}
      {!after&&<div className="gear-pair"><div><small>Equipped</small><Piece id={old}/></div></div>}
      {!deal&&old&&<>
        <StoredHistory town={town} id={old}/>
        {act&&<Inscription key={h.id+slot+old} town={town} h={h} slot={slot} id={old} act={act}/>}
      </>}
      {after&&deal&&<section aria-live="polite">
        {h.row!==after.row&&<p className="warn">Moves to the {after.row} row.</p>}
        {slot==="weapon"&&h.equipment.offhand&&!blade&&<p className="warn">Both hands needed. {ix.item(h.equipment.offhand).name} returns to stores.</p>}
        {slot==="weapon"&&blade&&after.equipment.weapon&&ix.item(after.equipment.weapon).ranged&&<p>{ix.item(blade).name} stays equipped.</p>}
        {blade&&ix.item(blade).slot==="weapon"&&<p>Second weapon contributes attack and on-hit effects only.</p>}
        {changes.length?<table><caption>{h.name} · changes to totals</caption>
          <thead><tr><th>Stat</th><th>Now</th>{fixed&&<th>Fixed</th>}<th>After</th><th>Change</th></tr></thead>
          <tbody>{changes.map(c=><tr key={c.key}>
            <th>{DERIVED_LABELS[c.key as keyof typeof DERIVED_LABELS]??c.key}</th>
            <td>{c.from}</td>{fixed&&<td>{c.repair}</td>}<td>{c.to}</td>
            <td className={c.delta>0?"good":c.delta<0?"warn":""}>{c.delta>0?"+":""}{c.delta}</td>
          </tr>)}</tbody></table>:<p>No change to the listed stats. Check item effects above.</p>}
        {slot==="weapon"&&<div className="attack-maths">
          <div><strong>Now</strong> · {attackLine(ix,h)}</div>
          <div><strong>After</strong> · {attackLine(ix,after)}</div>
        </div>}
        {losesRune&&<p className="warn">The {ix.item(old!).enchantment?.name??oldRune} rune stays on the item returned to stores.</p>}
        {!!lost.length&&<div className="warn">Lose · {lost.join(", ")}</div>}
        {!!gained.length&&<div className="good">Gain · {gained.join(", ")}</div>}
        <div className="gear-pair"><div><small>Equipped</small><Piece id={old}/></div>
          <div><small>Proposed</small><Piece id={proposed}/></div></div>
        {proposed&&<StoredHistory town={town} id={proposed}/>}
        {fixed&&<small>Fixed shows your current item after repair. Change compares against today.</small>}
        <p>{h.likes&&"Likes "+plural(h.likes)+". "}{h.dislikes&&"Dislikes "+plural(h.dislikes)+". "}
          {changes.some(c=>c.key==="Gear morale¹")&&"¹ Estimated gear contribution on return, before leadership effects."}</p>
        <details><summary>Floor {floor} · {ix.floor(floor).name}</summary>
          {ix.floor(floor).identity?.advice}
          {[h,after].map((hero,i)=><p key={i}>{i?"After":"Now"} · {gearCheck(ix,floor,[hero],true).map(x=>x.text).join(" ")||"No gear warnings"}</p>)}
        </details>
        {deal.cost&&<MaterialPreview town={town} cost={deal.cost} replaces={deal.replaces} result={deal.result}/>}
        {deal.blocked?<p className="warn">{deal.blocked}</p>:deal.gold>0&&<p className={left<due?"warn":""}>{left} gold left · {due} for wages and arrears</p>}
        {act&&<button className="commit-gear" disabled={!!deal.blocked} onClick={()=>{
          act(deal.apply);say("Completed · "+deal.label);choose("");reveal();
        }}>{deal.label}{deal.gold?" · "+deal.gold+" gold":""}</button>}
      </section>}
    </div>
  </div>;
}
