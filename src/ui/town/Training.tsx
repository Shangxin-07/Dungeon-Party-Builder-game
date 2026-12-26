/**
 * Picking a first class and placing training points (M9.10, DESIGN.md §11
 * "M9.10"): shared by recruit cards, porters ready to train and miners once
 * the camp is held. Rules live in src/sim/training.ts.
 */
import {readStored,writeStored} from "../stored";
import { useState, useSyncExternalStore } from "react";
import { STATS, type Stat, type StatBlock } from "../../content/types";
import {
  autoSpend,
  baseClasses,
  checkSpend,
  gatesWaived,
  openClasses,
  spent,
  type Spend,
} from "../../sim/training";
import { bestClass } from "../../sim/hero";
import { Icon } from "../art/Icon";
import { ix } from "../game";

const KEY="dpb-advanced-training";
let advanced=readStored(KEY)==="on";
const listeners=new Set<()=>void>();
function subscribe(fn:()=>void){
  listeners.add(fn);
  return ()=>{listeners.delete(fn);};
}
export const useAdvancedTraining=()=>useSyncExternalStore(subscribe,()=>advanced,()=>false);
export function setAdvancedTraining(value:boolean){
  advanced=value;
  writeStored(KEY,value?"on":"off");
  listeners.forEach(fn=>fn());
}

/** The class picked and where the points go; the points reset when the class changes. */
export function useTraining(stats: StatBlock) {
  const fit = bestClass(ix, stats);
  const [classId, setClass] = useState(fit);
  const [spend, setSpend] = useState<Spend>(() => autoSpend(ix, stats, fit));
  const pick = (id: string) => {
    setClass(id);
    setSpend(autoSpend(ix, stats, id));
  };
  const reset = () => setSpend(autoSpend(ix, stats, classId));
  const defaultManual=useAdvancedTraining();
  const [adjusting,setAdjusting]=useState(false);
  const advanced=defaultManual || adjusting;
  const effective=advanced?spend:autoSpend(ix,stats,classId);
  const wrong = checkSpend(ix, stats, classId, effective);
  return { advanced, setAdjusting, fit, classId, pick, spend:effective, setSpend, reset, wrong };
}

export type Training = ReturnType<typeof useTraining>;

const gateWords = (classId: string) =>
  Object.entries(ix.cls(classId).gates ?? {})
    .map(([s, n]) => `${s} ${n}`)
    .join(" + ");

/** The four base classes as buttons; ones whose gates are out of reach are shut. */
export function ClassPicker({ stats, training: tr }: { stats: StatBlock; training: Training }) {
  const open = openClasses(ix, stats);
  return (
    <div className="recruit-classes" role="group" aria-label="Train as">
      <span className="small muted">Train as</span>
      {baseClasses(ix).map((c) => {
        const ok = open.includes(c.id);
        const waived = ok && gatesWaived(ix, stats, c.id);
        return (
          <button
            key={c.id}
            type="button"
            className={`btn small${c.id === tr.classId ? " btn-on" : ""}`}
            aria-pressed={c.id === tr.classId}
            disabled={!ok}
            title={`${c.blurb} Needs ${gateWords(c.id)} after training.${
              !ok ? " Out of reach with their stats." : ""
            }${waived ? " Out of reach, but nothing else is either, so they can try." : ""}${
              c.id === tr.fit ? " Their best fit." : ""
            }`}
            onClick={() => tr.pick(c.id)}
          >
            <Icon icon={c.icon} name={c.name} size={18} /> {c.name}
            {c.id === tr.fit ? " ★" : ""}
          </button>
        );
      })}
    </div>
  );
}

/** The quick hire path uses the same automatic allocation as trainRecruit. */
export function TrainingPreview({stats,classId,training:tr}:{
  stats:StatBlock;
  classId:string;
  training?:Training;
}) {
  const spend = tr?.spend ?? autoSpend(ix,stats,classId);
  const manual = tr?.advanced;
  const { points, maxPerStat } = ix.lib.town.training;
  const left = points - spent(spend);
  const cls = ix.cls(classId);
  const gates = cls.gates ?? {};
  const waived = gatesWaived(ix, stats, classId);
  const bump = (s: Stat, d: number) => {
    const n = (spend[s] ?? 0) + d;
    const next = { ...spend };
    if (n) next[s] = n;
    else delete next[s];
    tr?.setSpend(next);
  };
  return (
    <div className="training">
      <div className="small training-head">
        <span aria-live="polite">
          <strong>{cls.name} training</strong> · {STATS.filter(s=>spend[s]).map(s=>s+" +"+spend[s]).join(", ") || "No points assigned"}
        </span>
        {tr && (manual
          ? <button type="button" className="link" onClick={tr.reset}>Reset</button>
          : <button type="button" className="link" onClick={()=>tr.setAdjusting(true)}>Adjust points</button>)}
      </div>
      {manual && <p className="small quiet">Training points · <strong>{left}</strong> of {points} left · up to +{maxPerStat} per stat</p>}
      <dl className={"stat-grid training-grid"+(manual?" manual":"")} aria-label="Stats before and after training">
        {STATS.map(s=>{
          const add=spend[s] ?? 0;
          const now=stats[s]+add;
          const gate=gates[s];
          const met=gate===undefined || now>=gate || waived;
          return <div key={s} className={met?"":"gate short"}>
            <dt>{s}{gate!==undefined && !waived && <span className="gate-mark"> ≥{gate}</span>}</dt>
            <dd>{add ? <><span className="muted">{stats[s]} → </span><strong className="up">{now}</strong></> : now}</dd>
            {manual && <dd className="steppers">
              <button type="button" aria-label={`Take a point off ${s}`} disabled={!add} onClick={()=>bump(s,-1)}>−</button>
              <button type="button" aria-label={`Put a point on ${s}`} disabled={!left || add>=maxPerStat || now>=20} onClick={()=>bump(s,1)}>+</button>
            </dd>}
          </div>;
        })}
      </dl>
      {tr?.wrong && <p className="small warn quiet" role="alert">{tr.wrong}</p>}
    </div>
  );
}
