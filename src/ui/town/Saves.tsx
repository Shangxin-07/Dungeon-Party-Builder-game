/**
 * The save slots, shown in the menu's Save and Load sections (M9.23; before
 * that a panel under Books). Save: copy this guild into another slot or to a
 * file. Load: play another slot, load a file, or clear a slot.
 */
import { useMemo, useState } from "react";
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
  `Day ${t.day}, ${t.gold} gold, ${t.roster.length} heroes` +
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
  onSwitch: (slot: number, town: TownState) => void;
  onError: (message: string) => void;
}) {
  // Bumped after writing or clearing a slot, so the list reads them again.
  const [tick, setTick] = useState(0);
  const [notice,say]=useState("");
  const reread = () => setTick((n) => n + 1);
  const {used,size,slots}=useMemo(()=>{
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

  const deleteSlot = async (n: number, message: string) => {
    if (!(await askConfirm({ message, ok: "Delete", danger: true }))) return;
    if(!unchanged(n))return;
    if(!clearSlot(n)){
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
        {used===undefined?<p>Storage unavailable. Keep a file backup.</p>:<>
          <div>Local storage estimate · {percent(used)}% used · {Math.max(0,100-percent(used))}% left</div>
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
      <ul className="slots">
        {slots.map(({ n, s, info, size:storedSize, projected, raw }) => {
          const tight=projected!==undefined&&projected>=LOCAL_BUDGET*.8;
          const forecast=projected===undefined?"Storage capacity unknown":
            projected>LOCAL_BUDGET?"Copy may not fit · "+percent(projected)+"% of estimated space":"After copy · about "+percent(projected)+"% used";
          const t = n === slot ? town : info?.town;
          if (s?.state === "unreadable")
            return (
              <li key={n} className="slot">
                <strong>Slot {n}{storedSize?" · "+storedSize:""}</strong>{" "}
                <span className="muted small">Can't be loaded: {s.reason}</span>
                <span className="slot-actions">
                  <button type="button" className="btn" onClick={() => downloadRaw(n, s.raw)}>
                    Download it
                  </button>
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
                      const issue=saveSlot(n,town);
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
                    onClick={() => {if(unchanged(n))onSwitch(n, info?.town ?? freshTown());}}
                  >
                    {info ? info.town.closed ? "View record" : "Play" : "Start a guild here"}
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
                          message: `Start over in slot ${n}? Your current guild will be gone.`,
                          ok: "Start over",
                          danger: true,
                        })
                      ) {
                        if(unchanged(n))onSwitch(n, freshTown());
                      }
                    }}
                  >
                    {n === slot ? "Start over" : "Delete"}
                  </button>
                ) : null}
              </span>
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
                      message: `Load this guild (day ${loaded.day}) into slot ${slot}? The one there now will be replaced.`,
                      ok: "Load it",
                    })
                  )
                    if(unchanged(slot))onSwitch(slot, loaded);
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
