import { prepareCampaigns, SLOTS, slotKey, campaignRaw } from "./campaignDB";
import { downloadRaw } from "./saves";
import { importSave } from "../sim/save";
import { ix } from "./game";
import { readStored, isolatePracticeStorage } from "./stored";
import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import "./responsive.css";
import "./town/visual.css";
import "./town/destinations.css";
import { applyPageWidth, applyScale } from "./settings";

const study=new URLSearchParams(location.search).get("playtest");
const practice=study==="town";
if(practice)isolatePracticeStorage();
const MonthlyTrial=lazy(()=>import("./monthly/MonthlyTrial"));
const TownStudy=lazy(()=>import("./study/TownStudy"));
const PortraitStudy=lazy(()=>import("./study/PortraitStudy"));
applyPageWidth();
applyScale();

const root = document.getElementById("root");
if (!root) throw new Error("#root element missing from index.html");

const app=createRoot(root);
async function start(){
  if(!practice&&study!=="monthly"){
    app.render(<p role="status">Opening saved guilds…</p>);
    try{
      await prepareCampaigns(raw=>{
        // Wrap the original M3 town without baking migrations into its backup.
        const town=JSON.parse(raw);
        const wrapped=JSON.stringify({game:"dungeon-party-builder",version:town.version,savedAt:new Date(0),town});
        importSave(ix,wrapped);
        return wrapped;
      },study==="portraits");
    }catch{
      app.render(<main className="panel">
        <h1>Could not open saved guilds</h1>
        <p role="alert">No new game has been started. Close other game tabs, check browser storage permissions and free space, then retry.</p>
        <button className="btn" onClick={()=>location.reload()}>Retry</button>
        {SLOTS.map(n=>{
          const raw=campaignRaw(n)??readStored(slotKey(n));
          return raw!==null?<button key={n} className="btn" onClick={()=>downloadRaw(n,raw)}>Download slot {n}</button>:null;
        })}
      </main>);
      return;
    }
  }
  app.render(
    <StrictMode>
      {study==="monthly"
        ? <Suspense fallback={<p>Opening the monthly trial…</p>}><MonthlyTrial/></Suspense>
        : study==="portraits"
          ? <Suspense fallback={<p>Opening the portrait book…</p>}><PortraitStudy/></Suspense>
          : practice
            ? <Suspense fallback={<p>Preparing the sample town…</p>}><TownStudy/></Suspense>
            : <App/>}
    </StrictMode>,
  );
}
void start();
