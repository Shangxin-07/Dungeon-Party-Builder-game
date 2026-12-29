import {campaignMilestones} from "../town/earnedEndings";
import { sealHistory } from "../../sim/town/story";
import { floorWay } from "../../sim/town/renown";
import type { TownState } from "../../sim/town";
import { visits } from "../../sim/town/visitHistory";
import { shiftBoard } from "../../sim/town/story";
import { storyStep } from "../../sim/town/progression";
import { ix } from "../game";
import { showFold } from "../Fold";

/** Use recorded words, including earlier generations, rather than rolling new scenes on read. */
export function StoryLedger({town,close}:{town:TownState;close:()=>void}) {
  const step=storyStep(ix,town);
  const milestones=campaignMilestones(town);
  const final=town.dungeon.hearts.emberstone;
  const board=shiftBoard(town);
  const readers=Object.values(town.evenings?.readings??{}).sort((a,b)=>b.day-a.day);
  const owners=new Set([...Object.keys(town.personal?.requests??{}),...Object.keys(town.visitArchive?.byHero??{})]);
  return <>
    <section>
      <strong>{step.goal}</strong><p>{step.text}</p>
      <button onClick={()=>{
        close();
        const fold=town.camp?"camp":"hearthstone";
        showFold(fold,final?.way?"after-stone":final?.shut?"final-way":fold+"-heading");
      }}>
        {town.camp?"See the camp":final?.way?"Review the epilogue":final?.shut?"Compare endings":"Review the Hearthstone"}
      </button>
    </section>
    {milestones.length>0 && <details>
      <summary>Hearts and legacies · {milestones.length}</summary>
      {milestones.map((e,i)=><p key={i}>Day {e.day} · {e.text}</p>)}
    </details>}
    {!town.camp && <button className="btn" onClick={()=>{
      close();
      showFold("memorial","memorial-heading");
    }}>Memorial and town history →</button>}
    {board.length>0 && <details><summary>The first shift</summary>
      {board.map(line=><p key={line}>{line}</p>)}</details>}
    {sealHistory(town).map(({floor,seal})=><section key={floor}>
      <strong>Day {seal.day} · {ix.item(seal.stone).name} set by {seal.by??"the guild"}</strong>
      {seal.crew && <p>{seal.crew.join(", ")}</p>}
      <p>{floorWay(ix,seal.stone,floor)?.blessing.name} · Level {seal.level} · {seal.damaged?"Breached":seal.setting}</p>
      {seal.raised?.map(day=><div key={day}>Raised on day {day}</div>)}
      {seal.mended?.map(day=><div key={day}>Mended on day {day}</div>)}
    </section>)}
    {town.lossReports?.map(r=><details key={r.id}>
      <summary>Day {r.day} · {r.party} · {r.people.map(p=>p.name).join(", ")}</summary>
      <p>{r.account}</p>
      {r.people.map(p=><p key={p.id}>{p.name} · {p.state}{p.resolved?" → "+p.resolved:""}</p>)}
    </details>)}
    <h4>People back home</h4>
    {!owners.size && <p>When someone asks for time away, their story will appear here.</p>}
    {[...owners].map(id=>{
      const name=town.roster.find(h=>h.id===id)?.name ?? town.memorial.find(m=>m.heroId===id)?.name
        ?? town.settlement?.retired.find(r=>r.hero.id===id)?.hero.name
        ?? town.companions.exits?.find(e=>e.hero.id===id)?.hero.name
        ?? town.firstShift?.find(h=>h.id===id)?.name ?? "Former member";
      const history=visits(town,id);
      const people=new Map<string,typeof history[number][]>();
      for(const visit of history) {
        const key=visit.personId??"";
        const rows=people.get(key)??[];
        rows.push(visit);
        people.set(key,rows);
      }
      return <details key={id}><summary>{name} · {history.length} request{history.length===1?"":"s"}</summary>
        {[...people].map(([key,rows])=>{
          const p=town.people?.[key];
          return <section key={key}>
            <strong>{p?p.name+" · "+p.role+(p.absence?" · "+p.absence.state:""):key?"Earlier connection":"Personal time"}</strong>
            {rows.map((v,i)=><div key={i}>
              <p>Day {v.day} · {v.outcome??"waiting"} · {v.title}</p>
              {v.report && <p>{v.returned && "Day "+v.returned+" · "}{v.report}</p>}
              {v.letter && <p>Letter{v.letterDay && " · Day "+v.letterDay} · {v.letter}</p>}
            </div>)}
          </section>;
        })}
      </details>;
    })}
    <h4>Library decisions</h4>
    {!readers.length && <p>Library choices will be recorded here as the shelves fill.</p>}
    {readers.map(r=><details key={r.title}><summary>Day {r.day} · {r.name} · {r.title}</summary>
      <p>{r.choice}</p><p>{r.words}</p></details>)}
  </>;
}
