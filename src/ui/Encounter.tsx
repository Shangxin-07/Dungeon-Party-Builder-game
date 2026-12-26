import {Conditions,MoveEffects,conditionText,type ActiveCondition} from "./CombatEffects";
import type {CombatEvent} from "../sim/combat";
import type {Hero} from "../sim/hero";
import type {Bar} from "./Watch";
import {FightTokens} from "./FightTokens";
import {Portrait} from "./art/Portrait";
import {MonsterIcon} from "./art/Icon";
import {Badge} from "./town/Alignment";
import "./encounter.css";

type Props={
  heroes:readonly Hero[];
  party:readonly Bar[];
  monsters:readonly Bar[];
  blows:readonly CombatEvent[];
  latest?:CombatEvent;
  effects:ActiveCondition[];
  beforeHp?:number;
  paused:boolean;
  done:boolean;
  sharedPlayback?:boolean;
  toggle:()=>void;
  step:(delta:number)=>void;
};

export function Encounter({heroes,party,monsters,blows,latest,effects,beforeHp,paused,done,sharedPlayback,toggle,step}:Props){
  const names=new Map([...party,...monsters].map(b=>[b.uid,b.name]));
  const team=new Map(heroes.map(h=>[h.id,h]));
  const row=(b:Bar)=>b.row??team.get(b.uid)?.row??b.sheet?.row??"front";
  const standing=(bars:readonly Bar[])=>bars.filter(b=>b.state==="up");
  const ready=standing(party),foes=standing(monsters);
  const exposed=ready.length>0&&foes.length>0&&ready.every(b=>row(b)==="back")&&latest?.kind!=="end";
  const actor=latest?.periodic?undefined:blows[0]?.actor??latest?.actor;
  const targets=new Set(blows.map(b=>b.target));
  if(!blows.length&&latest?.target)targets.add(latest.target);
  const recipients=[...targets].flatMap(id=>id&&names.has(id)?[names.get(id)!]:[]);
  const side=(label:string,bars:readonly Bar[])=><section>
    <h4>{label} · {standing(bars).length}/{bars.length} up</h4>
    {(["front","back"] as const).map(rank=>{
      const members=bars.filter(b=>row(b)===rank);
      return <div key={rank}>
        <div className="rank-name">{rank}</div>
        {!members.length&&<small>Empty</small>}
        {members.map(b=>{
          const hero=team.get(b.uid),acting=b.uid===actor,target=targets.has(b.uid);
          return <div key={b.uid} className={"rank-member"+(acting?" acting":target?" targeted":"")}>
            {hero?<Portrait hero={hero} size={32}/>:<MonsterIcon id={b.sheet?.monsterId} name={b.name} size={32}/>}
            <div>
              <strong>{b.name}</strong>
              {hero&&<Badge mini hero={hero}/>}
              <small>{b.state==="up"?b.hp+"/"+b.max+" HP":b.state}</small>
              {(acting||target)&&<b>{acting?(target?"Self":"Acting"):"Target"}</b>}
            </div>
          </div>;
        })}
      </div>;
    })}
  </section>;
  return <section className="encounter" aria-label="Encounter">
    <div className="move-card">
      <div className="move-tools">
        <strong>{latest?.round?"Round "+latest.round:"Opening"}</strong>
        <button type="button" onClick={()=>step(-1)} aria-label="Previous event">‹</button>
        {!sharedPlayback&&<button type="button" disabled={done} onClick={toggle} aria-label={paused?"Resume fight":"Pause fight"}>{paused?"Resume":"Pause"}</button>}
        <button type="button" disabled={done} onClick={()=>step(1)} aria-label="Next event">›</button>
      </div>
      {actor&&names.has(actor)&&<div className="move-path">
        <strong>{names.get(actor)}</strong>
        {!!recipients.length&&<> → <span>{recipients.join(" · ")}</span></>}
      </div>}
      {latest?.periodic&&<strong>{conditionText(latest.periodic).name} · Start of turn</strong>}
      <div className={latest?.tone==="bad"?"warn":latest?.tone}>{latest?.text??"The two sides face each other."}</div>
      {latest&&<MoveEffects event={latest} onInspect={()=>{if(!paused&&!done)toggle()}} beforeHp={beforeHp}/>}
      {exposed&&latest?.kind!=="exposed"&&<strong className="warn">Back row exposed · Melee attacks can reach it.</strong>}
    </div>
    <Conditions effects={effects} names={names}/>
    <div className="rank-board">{side("Party",party)}{side("Opposition",monsters)}</div>
    <div className="battle-map">
      <div><strong>Party · {ready.length}/{party.length} up</strong><strong>Opposition · {foes.length}/{monsters.length} up</strong></div>
      <FightTokens heroes={heroes} party={party} monsters={monsters} blows={blows}/>
    </div>
  </section>;
}
