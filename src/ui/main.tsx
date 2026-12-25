import { isolatePracticeStorage } from "./stored";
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
const TownStudy=lazy(()=>import("./study/TownStudy"));
const PortraitStudy=lazy(()=>import("./study/PortraitStudy"));
applyPageWidth();
applyScale();

const root = document.getElementById("root");
if (!root) throw new Error("#root element missing from index.html");

createRoot(root).render(
  <StrictMode>
    {study==="portraits"?<Suspense fallback={<p>Opening the portrait book…</p>}><PortraitStudy/></Suspense>:practice?<Suspense fallback={<p>Preparing the sample town…</p>}><TownStudy/></Suspense>:<App/>}
  </StrictMode>,
);
