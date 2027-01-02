import {datedDay} from "../../sim/town/year";
import {openings,type Opening} from "../../sim/town/openings";
/**
 * The save slots, shown in the menu's Save and Load sections (M9.23; before
 * that a panel under Books). Save: copy this guild into another slot or to a
 * file. Load: play another slot, load a file, or clear a slot.
 */
import { SaveRecovery } from "./SaveRecovery";
import { indexed, leftovers, missingPrimary, type Replacement } from "../campaignDB";
import { useEffect, useMemo, useState } from "react";
import { askConfirm } from "../Confirm";
import type { TownState } from "../../sim/town";
import { importSave } from "../../sim/save";
import { ix } from "../game";
import {
  clearSlot,
  downloadSave,
  downloadRaw,
  inspectSlot,
  type SlotState,
  SLOTS,
  saveSlot, storageReport, storageMessage, rawSlot, LOCAL_BUDGET,
} from "../saves";
import { freshTown } from "./TownGame";

const about = (t: TownState) =>
  (t.closed === "defeat" ? "Defeated · " : t.closed ? "Retired · " : "") +
  (t.opening ? openings[t.opening].title+" · " : "") +
  `${datedDay(t.day)}, ${t.gold} gold, ${t.roster.length} heroes` +
  (t.memorial.length ? `, ${t.memorial.length} fallen` : "");

export function Saves({
  mode,
  slot,
  town,
  onSwitch,
  onReplace,
  unsaved,
  onError,
}: {
  mode: "save" | "load";
  unsaved:boolean;
  slot: number;
  town: TownState;
  onReplace: (slot:number)=>void;
  onSwitch: (slot: number, town: TownState, reason?:Replacement) => Promise<void>;
  onError: (message: string) => void;
}) {
  // Bumped after writing or clearing a slot, so the list reads them again.
  const [tick, setTick] = useState(0);
  const [opening,selectOpening] = useState<Opening>("camp");
  const [capacity,setCapacity]=useState<StorageEstimate>();
  useEffect(()=>{
    if(indexed())navigator.storage?.estimate?.().then(setCapacity).catch(()=>{});
  },[tick]);
  const [notice,say]=useState("");
  const reread = () => setTick((n) => n + 1);
  const {used,size,slots,liveBytes}=useMemo(()=>{
    const report=storageReport(town);
    return {...report,slots:report.slots.map(row=>{
      const s:SlotState|undefined=row.n===slot?undefined:inspectSlot(row.n,row.raw);
      return {...row,s,info:s?.state==="ok"?s:undefined};
    })};
  },[slot,town,tick]);
  const percent=(n:number)=>Math.ceil(n/LOCAL_BUDGET*100);
  const unchanged=(n:number)=>{
    if(rawSlot(n)===slots.find(s=>s.n===n)?.raw)return true;
    onError("That slot changed. Review the updated list and try again.");
    reread();
    return false;
  };

  const recovery=(n:number)=><SaveRecovery key={n+"-"+tick} slot={n} restore={async t=>{
    if(!unchanged(n))return;
    if(n===slot)return onSwitch(n,t,"Before restore");
    const issue=await saveSlot(n,t,"Before restore");
    if(issue){onError(storageMessage(issue)+" Slot "+n+" was unchanged.");return;}
    onReplace(n);
    onError("");
    say("Restored slot "+n+" to day "+t.day+".");
    reread();
  }}/>;

  const deleteSlot = async (n: number, message: string) => {
    if (!(await askConfirm({ message:message+(indexed()?" Its recovery points will also be deleted.":""), ok: "Delete", danger: true }))) return;
    if(!unchanged(n))return;
    if(!await clearSlot(n)){
      onError("Could not delete slot "+n+". Check browser permissions and try again.");
      return;
    }
    say("Deleted slot "+n+".");
    onReplace(n);
    onError("");
    reread();
  };

  return (
    <>
      <p className="muted small">
        {mode === "save"
          ? `Autosave uses slot ${slot}. All slots share browser storage. For a long campaign, save a copy to a file before switching guilds or clearing browser data.`
          : `Keep up to ${SLOTS.length} guilds going, one in each slot, or load one from a file.`}
      </p>
      <section className="save-capacity" aria-label="Campaign storage">
        <strong>Current guild · {size} file</strong>
        {indexed()?<>
          <div>Campaigns saved in browser storage</div>
          {capacity?.quota && capacity.usage!==undefined?<div>Site storage estimate · {Math.ceil(capacity.usage/1048576)} MiB of {capacity.quota>=1073741824?(capacity.quota/1073741824).toFixed(1)+" GB":Math.ceil(capacity.quota/1048576)+" MiB"} used</div>:<div>Site storage estimate unavailable</div>}
          {capacity?.quota && (capacity.usage??0)>=capacity.quota*.8?<strong className="warn">Low on space · export before continuing.</strong>:null}
          {leftovers.map(({slot:n,raw})=><p key={n}>A separate local copy of slot {n} was kept.
            <button className="btn" onClick={()=>downloadRaw(n,raw)}>Download local copy</button></p>)}
        </>:used===undefined?<p>Storage unavailable. Keep a file backup.</p>:<>
          <div>Local fallback · no automatic recovery points · storage estimate · {percent(used)}% used · {Math.max(0,100-percent(used))}% left</div>
          <meter aria-label="Estimated local storage used" min={0} max={LOCAL_BUDGET} value={Math.min(used,LOCAL_BUDGET)}/>
          {used>=LOCAL_BUDGET*.8&&<strong className="warn">Low on space · export before continuing.</strong>}
          <details><summary>How space is estimated</summary>
            All slots and other data on this site share space. The estimate counts keys and text against a reference budget of about 5.2 million characters.
            The browser may allow more or less. Download sizes measure the JSON file separately.
          </details>
        </>}
        {unsaved&&<p className="warn">Unsaved progress · slot {slot} may be behind the current guild.</p>}
        <button type="button" className="btn btn-main" onClick={()=>downloadSave(town)}>Save to a file</button>
        {notice&&<div role="status">{notice}</div>}
      </section>
      {mode==="load"&&<div className="menu-row opening-picker">
        <label>Campaign opening{" "}
          <select className="btn" value={opening} onChange={e=>selectOpening(e.target.value as Opening)} aria-describedby="opening-detail opening-help">
            {Object.entries(openings).map(([key,o])=><option key={key} value={key}>{o.title}</option>)}
          </select>
        </label>
        <p id="opening-detail" className="small" aria-live="polite">{openings[opening].text}</p>
        <small id="opening-help" className="muted">Applies to empty slots and Start over. Loading a saved guild keeps its original opening.</small>
      </div>}
      <ul className="slots">
        {slots.map(({ n, s, info, size:storedSize, projected, raw }) => {
          // The old slot becomes a recovery point. Budget for the whole copy.
          const fraction=capacity?.quota && capacity.usage!==undefined
            ? (capacity.usage+liveBytes)/capacity.quota
            : projected===undefined?undefined:projected/LOCAL_BUDGET;
          const tight=fraction!==undefined && fraction>=.8;
          const forecast=fraction===undefined?"Storage capacity unknown":
            (fraction>1?"Copy may not fit · ":"After copy · about ")+Math.ceil(fraction*100)+"% of estimated space";
          const t = n === slot ? town : info?.town;
          if (s?.state === "unreadable")
            return (
              <li key={n} className="slot">
                <strong>Slot {n}{storedSize?" · "+storedSize:""}</strong>{" "}
                <span className="muted small">Can't be loaded: {s.reason}</span>
                <span className="slot-actions">
                  {!missingPrimary.has(n)&&<button type="button" className="btn" onClick={() => downloadRaw(n, s.raw)}>
                    Download it
                  </button>}
                  <button
                    type="button"
                    className="link danger"
                    onClick={() =>
                      deleteSlot(n, `Delete the save in slot ${n}? It will be gone for good.`)
                    }
                  >
                    Delete
                  </button>
                </span>
                {recovery(n)}
              </li>
            );
          return (
            <li key={n} className={`slot${n === slot ? " playing" : ""}`}>
              <strong>Slot {n}{storedSize?" · "+storedSize:""}</strong>{" "}
              {t ? (
                <span className="muted small">
                  {about(t)}
                  {info ? `. Saved ${info.savedAt.toLocaleString()}` : ""}
                </span>
              ) : (
                <span className="muted small">Empty</span>
              )}
              <span className="slot-actions">
                {n === slot ? <span className="small">Playing{unsaved?" · unsaved":""}</span> : null}
                {n===slot&&unsaved&&raw!==null&&<button className="btn" onClick={()=>downloadRaw(n,raw)}>Download previous save</button>}
                {n!==slot&&mode==="save"&&<span className={tight?"small warn":"small"}>{forecast}</span>}
                {n !== slot && mode === "save" ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={async () => {
                      say("");
                      if((t||tight) && !await askConfirm({
                        message:[
                          t?"Replace slot "+n+" ("+about(t)+") with this guild?":"Copy this guild to slot "+n+"?",
                          tight?forecast+". Leave space for autosaves. You can save to a file instead.":"",
                        ].join(" "),
                        ok:t?"Save over it":"Try copy",danger:!!t,
                      }))return;
                      if(!unchanged(n))return;
                      const issue=await saveSlot(n,town,"Before overwrite");
                      if(issue)onError(storageMessage(issue)+" Slot "+n+" was unchanged. Save to a file instead.");
                      else {
                        onError("");
                        onReplace(n);
                        say("Copied day "+town.day+" to slot "+n+".");
                      }
                      reread();
                    }}
                  >
                    Save a copy here
                  </button>
                ) : null}
                {n !== slot && mode === "load" ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {if(unchanged(n))onSwitch(n, info?.town ?? freshTown(opening));}}
                  >
                    {info ? info.town.closed ? "View record" : "Play" : opening==="camp" ? "Start a guild here" : "Start "+openings[opening].title}
                  </button>
                ) : null}
                {t && mode === "load" ? (
                  <button
                    type="button"
                    className="link danger"
                    onClick={async () => {
                      if (n !== slot)
                        return deleteSlot(
                          n,
                          `Delete the guild in slot ${n}? It will be gone for good.`,
                        );
                      if (
                        await askConfirm({
                          message: `Start over in slot ${n} with ${openings[opening].title}? This replaces the current guild.`,
                          ok: "Start over",
                          danger: true,
                        })
                      ) {
                        if(unchanged(n))onSwitch(n, freshTown(opening),"Before restart");
                      }
                    }}
                  >
                    {n === slot ? "Start over" : "Delete"}
                  </button>
                ) : null}
              </span>
              {t&&recovery(n)}
            </li>
          );
        })}
      </ul>
      <p className="small">
        {mode === "load" && (
          <label className="btn file-btn">
            Load from a file…
            <input
              type="file"
              accept="application/json,.json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  const loaded = importSave(ix, await file.text());
                  if (
                    await askConfirm({
                      message: `Load this guild (${datedDay(loaded.day)}) into slot ${slot}? The one there now will be replaced.`,
                      ok: "Load it",
                    })
                  )
                    if(unchanged(slot))onSwitch(slot, loaded,"Before import");
                } catch (err) {
                  onError((err as Error).message);
                }
              }}
            />
          </label>
        )}
      </p>
    </>
  );
}
