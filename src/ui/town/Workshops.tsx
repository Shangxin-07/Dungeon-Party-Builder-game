import {useEffect,useState} from "react";
import {askConfirm} from "../Confirm";
import {onShowTarget} from "../Fold";
import {coverPlan,coverOnce,coverWords} from "../../sim/town/benchCover";
import {orderPlan} from "../../sim/town/delegation";
import "./management.css";
import {MaterialPreview} from "./MaterialPreview";
import {canStaffWithSettler,folkAt,setFolkJob} from "../../sim/town/folk";
import {stoneOrderFor,orderForecast} from "../../sim/town/workshops";
import {SiteArt} from "./BuildingPicture";
import { benchActivity } from "./map/activity";
import {EQUIP_SLOTS} from "../../sim/hero";
import {describeItem} from "./shared";
import {queueChain,chainQuote,waitingOnParts,componentPlan,queueComponents,batchLimit,queueBatch,installTools,toolRate,toolCost,toolBlock} from "../../sim/town/workshops";
import { Forge } from "./Forge";
import { Enchant } from "./Enchant";
import { manualFirst,reliefWorker, staffPausedBench, availableBenches } from "../../sim/town/workshops";
import { benchFolk } from "../../sim/town";
/**
 * Workshops (M7.14, DESIGN.md §18.1): who works each bench, what's queued and
 * how long it'll take, and what can be made. Worked out in
 * src/sim/town/workshops.ts; recipes are content (content/recipes/).
 */
import { Fold,showFold } from "../Fold";
import {
  assignBench,
  awaySet,
  benchOf,
  benches,
  cancelJob,
  cantQueue,
  canWork,
  openWorkshops,
  queueDays,
  queueJob,
  recipesAt,
  recipeWords,
  workRate,
  workshopIds,
  type TownState,
} from "../../sim/town";
import { ix } from "../game";
import type { Act } from "./shared";
import type { RecipeDef } from "../../content/types";
import { ItemIcon } from "../art/Icon";
import { MaterialChips } from "./MaterialChips";

const days = (n: number) =>
  n === Infinity ? "waiting for a worker" : n <= 1 ? "done tonight" : `${Math.ceil(n)} days`;

export function WorkshopsPanel({ town, act }: { town: TownState; act: Act }) {
  const open = openWorkshops(ix, town);
  const below = awaySet(town);
  const activity=open.map(id=>({name:ix.building(id).name,...benchActivity(ix,town,id,below)!}));
  const working=activity.reduce((n,a)=>n+a.count,0);
  const queued = open.reduce((n, id) => n + (town.workshops[id]?.queue.length ?? 0), 0);
  const stalled=activity.filter(a=>a.needsWorker).map(a=>a.name);
  const blocked=town.delegation?.production&&!town.delegation.paused
    ? orderPlan(ix,town,town.delegation).production.filter(p=>p.stalled) : [];
  const parts=activity.filter(a=>a.waiting).map(a=>a.name);
  const idle=open.filter(id=>town.workshops[id]?.workers.length&&!town.workshops[id]?.queue.length);
  const rules = ix.lib.workshops;
  const [state,filter]=useState("");
  const [search,find]=useState("");
  const [site,chooseSite]=useState("");
  const [queues,toggle]=useState(false);
  function reset(){chooseSite("");filter("");find("");toggle(false);}
  useEffect(()=>onShowTarget(target=>{
    if(/^(bench-|order-|stones-|reforge|enchantments|workshops-heading)/.test(target))reset();
  }),[]);
  const query=search.trim().toLowerCase();
  const visible=open.filter((id,i)=>{
    if(site && site!==id)return false;
    if(state && state!==activity[i]?.state)return false;
    if(!query || ix.building(id).name.toLowerCase().includes(query))return true;
    if(queues)return town.workshops[id]?.queue.some(job=>recipeWords(ix,ix.recipe(job.recipe)).toLowerCase().includes(query));
    return recipesAt(ix,town,id).some(({recipe})=>recipeWords(ix,recipe).toLowerCase().includes(query));
  });
  const cover=coverPlan(ix,town,visible);
  return (
    <Fold
      id="workshops"
      title="Workshops"
      summary={
        open.length
          ? `${stalled.length?"Needs a worker · "+stalled.join(", ")+" · ":""}${parts.length?"Awaiting parts · "+parts.join(", ")+" · ":""}${working} working, ${queued} ${queued === 1 ? "job" : "jobs"} queued${idle.length?" · idle workers at "+idle.map(id=>ix.building(id).name).join(", "):""}`
          : "build a Sawmill, Blacksmith or Apothecary"
      }
    >
      {blocked.map(p=><p className="warn" key={p.id}>
        {ix.building(p.id).name} standing order · {ix.item(p.r.makes).name} · {p.reason}
        {" "}<button className="link" onClick={()=>showFold("delegation","delegation-heading")}>Review standing order →</button>
      </p>)}
      <p className="small muted">
        Heroes and porters at home can work a bench instead of resting: a day at the bench is{" "}
        {Math.round(rules.rest * 100)}% of a day's rest. The materials are paid when you queue a
        job, and come back if you call it off. A strong arm speeds up the forge and the saw, a sharp
        mind the still; porters work at half pace.
      </p>
      {!!open.length&&<section className="management-tools" aria-label="Workshop filters">
        <input type="search" aria-label="Search workshops" placeholder="Workshop or recipe" value={search} onChange={e=>find(e.target.value)}/>
        {open.length>1&&<select aria-label="Workshop building" value={site} onChange={e=>chooseSite(e.target.value)}>
          <option value="">All buildings</option>
          {open.map(id=><option key={id} value={id}>{ix.building(id).name} · {town.workshops[id]?.queue.length??0} queued</option>)}
        </select>}
        <select aria-label="Workshop status" value={state} onChange={e=>filter(e.target.value)}>
          <option value="">All workshops</option>
          {["Needs a worker","Awaiting parts","Working","Idle"].map(s=><option key={s}>{s}</option>)}
        </select>
        <span role="status">{visible.length} of {open.length} workshops</span>
        <button className="btn" onClick={reset}>Reset workshops</button>
        <button className="btn" aria-pressed={queues} onClick={()=>toggle(!queues)}>{queues?"Show recipes":"Queues only"}</button>
        <button className="btn" disabled={!cover.length} onClick={async()=>{
          if(await askConfirm({message:"Staff matching queues with idle settlers? Cover ends when the queue empties or waits for parts.",notes:cover.map(c=>coverWords(ix,c)),ok:"Assign settlers"}))
            act(t=>coverOnce(ix,t,visible,cover));
        }}>Cover queues · {cover.length}</button>
        {!cover.length&&visible.some(id=>stalled.includes(ix.building(id).name))&&<span>No idle settlers available.</span>}
      </section>}
      {open.length>1&&!query&&!state&&!site&&<nav className="draft-nav" aria-label="Jump to workshop">
        {open.map((id,i)=><button key={id} onClick={()=>showFold("workshops","bench-"+id)}>
          {ix.building(id).name} · {town.workshops[id]?.queue.length??0} queued
          {activity[i]?.needsWorker?" · Needs worker":activity[i]?.waiting?" · Awaiting parts":""}
        </button>)}
      </nav>}
      <button className="btn" onClick={()=>showFold("delegation","delegation-heading")}>Manage standing orders →</button>
      {open.length ? (
        !visible.length?<p>No matching workshops. Reset workshops to see all queues.</p>:
        visible.map((id) => <Shop key={id} queues={queues} query={ix.building(id).name.toLowerCase().includes(query)?"":query} id={id} town={town} act={act} below={below} />)
      ) : (
        <p className="small">
          Build a{" "}
          {workshopIds(ix)
            .map((id) => ix.building(id).name)
            .join(", a ")}{" "}
          (Buildings) to start making things.
        </p>
      )}
    </Fold>
  );
}

function Shop({queues,query,
  id,
  town,
  act,
  below,
}: {
  queues:boolean; query:string;
  id: string;
  town: TownState;
  act: Act;
  below: ReadonlySet<string>;
}) {
  const def = ix.building(id);
  const shop = town.workshops[id] ?? { workers: [], queue: [] };
  const tools=toolBlock(ix,town,id);
  const seats = benches(ix, town, id);
  const settlers = benchFolk(ix, town, id);
  const front = shop.queue[0] ? ix.recipe(shop.queue[0].recipe) : undefined;
  const eta = queueDays(ix, town, id, below);
  const activity=benchActivity(ix,town,id,below)!;
  const duty="workshop:"+id;
  const canSettle=activity.needsWorker && canStaffWithSettler(ix,town,id);
  const cover=activity.needsWorker&&!canSettle?reliefWorker(ix,town,id):undefined;
  const filed=(hid:string)=>town.parties.filter(p=>p.heroes.includes(hid)||p.porters.includes(hid)).map(p=>p.name).join(", ");
  const free = town.roster
    .filter((h) => !benchOf(town, h.id) && canWork(h, below))
    .sort((a, b) => (front ? workRate(ix, b, front) - workRate(ix, a, front) : 0));
  let total = 0;
  const firstBlocked=shop.queue.findIndex(job=>waitingOnParts(ix,job));
  const all = recipesAt(ix, town, id).filter(({recipe})=>!query||recipeWords(ix,recipe).toLowerCase().includes(query));
  const isStone = (r: RecipeDef) => ix.item(r.makes).tags.includes("seal-stone");
  const plain = all.filter((x) => !isStone(x.recipe));
  // Seal stones by floor, whatever order the shard sets were written in.
  // A floor's stone shows only once one of its shards has been found (M9.02).
  const found = (r: RecipeDef) =>
    ix.lib.shards.some(
      (set) =>
        r.materials[set.item] !== undefined && set.shards.some((x) => town.shards[x.id]?.found),
    );
  const stones = all
    .filter((x) => isStone(x.recipe) && found(x.recipe))
    .sort((a, b) => stoneFloor(a.recipe) - stoneFloor(b.recipe));
  return (
    <section className="workshop" id={"bench-"+id}>
      <h3 className="site-heading">
        <SiteArt building={def} level={town.buildings[id]??0}/>
        <span>{def.name} · Level {town.buildings[id]}<br/>
        <span className="muted small">
          {seats - availableBenches(ix, town, id) + settlers}/{seats} {seats === 1 ? "bench" : "benches"}
        </span>
        </span>
      </h3>
      <div className="bench-state" data-paused={activity.needsWorker||activity.waiting}>
        {front&&<ItemIcon id={front.makes} size={24}/>}
        <strong>{activity.state}{front&&" · "+activity.percent+"%"}</strong>
        {front&&<progress value={activity.percent} max={100} aria-label={recipeWords(ix,front)}/>}
      </div>
      {town.delegation?.production?.[id]&&<p className="small">Standing order · Keep {town.delegation.production[id]!.target} × {ix.item(ix.recipe(town.delegation.production[id]!.recipe).makes).name} in store{town.delegation.paused?" · Paused":""}</p>}
      {front && <p className="small">
        {recipeWords(ix,front)}{activity.day && " · Expected day "+activity.day}
        {canSettle && <button className="btn" onClick={()=>act(t=>setFolkJob(ix,t,duty,folkAt(t,duty)+1))}>Assign idle settler</button>}
        {cover && filed(cover.spare.id) && <span className="warn"> · {filed(cover.spare.id)} needs {cover.spare.name}. Work may pause when they leave.</span>}
        {cover && <button className="btn small" onClick={()=>act(t=>staffPausedBench(ix,t,id,cover.job,cover.spare.id))}>
          {cover.release?"Replace "+town.roster.find(h=>h.id===cover.release)?.name+" with ":"Assign "}{cover.spare.name} until reassigned
        </button>}
      </p>}
      {tools==="Installed"?<p>Precision tools · +50% output per worker</p>:
        (town.buildings[id]??0)>=2&&<details className="small"><summary>Precision tools · +50% work per day{tools?" · "+tools:""}</summary>
          <MaterialChips cost={toolCost.materials} gold={toolCost.gold}/>
          <button disabled={!!tools} onClick={()=>act(t=>installTools(ix,t,id))}>Install permanently{tools?" · "+tools:""}</button>
        </details>}
      {!queues&&!query&&id === "blacksmith" && <Forge town={town} act={act} />}
      {!queues&&!query&&id === "blacksmith" && <Enchant town={town} act={act} />}
      <p className="small">
        {shop.workers.length ? (
          shop.workers.map((hid, i) => {
            const h = town.roster.find((x) => x.id === hid);
            if (!h) return null;
            return (
              <span key={hid}>
                {i ? ", " : ""}
                <strong>{h.name}</strong>
                {front && canWork(h, below) ? ` (${Number((workRate(ix,h,front)*toolRate(town,id)).toFixed(2))} a day)` : ""}
                {below.has(h.id) ? (
                  <span className="muted"> away</span>
                ) : canWork(h, below) ? null : (
                  <span className="muted"> laid up</span>
                )}{" "}
                <button
                  type="button"
                  className="link small"
                  onClick={() => act((t) => assignBench(ix, t, h.id, undefined))}
                >
                  Remove {h.name} from bench
                </button>
              </span>
            );
          })
        ) : (
          !settlers && <span className="muted">Nobody at the benches.</span>
        )}
        {settlers > 0 && <span> · Settlers assigned {settlers} {town.folk.residents?.filter(r=>r.job===duty&&r.queueCover).map(r=>" · "+r.hero.name+" covering")} </span>}{" "}
        {shop.workers.length < seats && free.length ? (
          <select
            aria-label={`Put someone to work at the ${def.name}`}
            value=""
            onChange={(e) => {
              const hid = e.target.value;
              if (hid) act((t) => assignBench(ix, t, hid, id));
            }}
          >
            <option value="">Put someone to work…</option>
            {free.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
                {front ? `: ${Number((workRate(ix,h,front)*toolRate(town,id)).toFixed(2))} a day` : ""}
                {h.porter ? " (porter)" : ""}{filed(h.id) && " · "+filed(h.id)}
              </option>
            ))}
          </select>
        ) : null}
      </p>
      {activity.needsWorker&&<p className="small">Work stopped. Assign a worker above or a settler in Townsfolk. Remove an unavailable worker to free a bench.</p>}
      {shop.queue.length ? (
        <ol className="small queue">
          {shop.queue.map((job, i) => {
            const r = ix.recipe(job.recipe);
            total += eta[i] ?? 0;
            const blocked=firstBlocked>=0 && i>firstBlocked;
            return (
              <li key={job.id} id={"order-"+job.id} tabIndex={-1}>
                {job.standingOrder&&<strong>Standing order · </strong>}
                {job.standingOrder&&i===0&&shop.queue.length>1&&<button className="btn" onClick={()=>act(t=>manualFirst(t,id))}>Do manual jobs first</button>}
                <ItemIcon id={r.makes} size={18} /> {recipeWords(ix, r)}:{" "}
                {Math.min(99,Math.round((job.done / r.work) * 100))}%,{" "}
                <span className="muted">{waitingOnParts(ix,job)?"waiting for reserved parts":blocked?"behind a blocked order":days(total)}{job.forJob?" · reserved for final job":""}</span>{" "}
                <button
                  type="button"
                  className="link small"
                  onClick={() => act((t) => cancelJob(ix, t, id, job.id))}
                >
                  {job.standingOrder&&town.delegation?.production?.[id]?.recipe===job.recipe?"Cancel batch and clear target":job.forJob||job.held?"Cancel linked order":"call off"}
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="small muted">Nothing queued.</p>
      )}
      {!queues&&<RecipeList town={town} act={act} id={id} recipes={plain} />}
      {!queues&&stones.length ? (
        <Fold
          id={`stones-${id}`}
          level={3}
          title="Seal stones"
          summary={`${stones.filter((x) => x.ready && !cantQueue(ix, town, id, x.recipe.id)).length} of ${stones.length} can be made now`}
        >
          <RecipeList town={town} act={act} id={id} recipes={stones} stones />
        </Fold>
      ) : null}
    </section>
  );
}

const stoneFloor = (r: RecipeDef) => Number(/floor (\d+)/.exec(ix.item(r.makes).name)?.[1] ?? 0);

/**
 * What a workshop can make (M9.02): the thing's icon, the button, and the cost
 * as material icons with the days and the stat that speeds it. Seal stones
 * show both the forging path and the floor.
 */
function RecipeList({
  town,
  act,
  id,
  recipes,
  stones = false,
}: {
  town: TownState;
  act: Act;
  id: string;
  recipes: { recipe: RecipeDef; ready: boolean }[];
  stones?: boolean;
}) {
  const def = ix.building(id);
  return (
    <ul className="small recipes">
      {recipes.map(({ recipe: r, ready }) => {
        const order=stones && stoneOrderFor(ix,town,r);
        if(order){
          const actual=ix.recipe(order.recipe);
          return <li className="recipe" key={r.id}>
            <ItemIcon id={actual.makes} size={28}/>
            <strong>{ix.item(actual.makes).name} · Parts reserved</strong>
            <div className="recipe-cost">
              {Object.entries(actual.materials).map(([item,need])=>
                <div key={item}>{ix.item(item).name} · {order.held?.[item]??need}/{need} held</div>)}
              <strong>{orderForecast(ix,town,order)}</strong>
              <button className="btn" onClick={()=>showFold("workshops","order-"+order.id)}>
                Review order · {ix.building(actual.workshop).name}
              </button>
            </div>
          </li>;
        }
        const why = ready ? cantQueue(ix, town, id, r.id) : undefined;
        const name = recipeWords(ix, r);
        const plan=ready?componentPlan(ix,town,r.id):undefined;
        const chain=plan?.jobs.length?chainQuote(ix,town,r.id):undefined;
        const item=ix.item(r.makes),slot=EQUIP_SLOTS.find(s=>s===item.slot);
        const batch=stones?0:Math.min(3,batchLimit(ix,town,id,r.id));
        return (
          <li key={r.id} className={`recipe${ready && !why ? "" : " recipe-off"}`}>
            <ItemIcon id={r.makes} size={28} />
            <button
              type="button"
              className="btn small"
              disabled={!ready || !!why}
              title={[`Make ${name}`, why ?? (ready ? "" : `Needs ${def.name} level ${r.level}`)]
                .filter(Boolean)
                .join(". ")}
              onClick={() => act((t) => queueJob(ix, t, id, r.id))}
            >
              {stones ? ix.item(r.makes).name : `Make ${name}`}
            </button>
            <span className="recipe-cost">
              {item.blurb && (item.slot==="accessory" || ix.lib.enchantments.some(e=>e.component===item.id))&&<div>{item.blurb}</div>}
              {slot&&<details><summary>Compare {item.name} with current gear</summary>
                <p>{item.name} · {describeItem(item)}</p>
                {town.roster.filter(h=>!h.porter&&!h.untrained).map(h=>{
                  const worn=h.equipment[slot];
                  return <div key={h.id}>{h.name} · {worn?ix.item(worn).name+" · "+describeItem(ix.item(worn)):"Empty slot"}</div>;
                })}
              </details>}
              {batch>1&&<button type="button" onClick={()=>act(t=>queueBatch(ix,t,id,r.id,batch))}>
                Queue {batch} jobs · {batch*(r.count??1)} out · {batch*(r.gold??0)} gold
              </button>}
              {plan&&plan.rows.some(row=>row.source)&&<details>
                <summary>Component plan · {plan.total} gold remaining including final job</summary>
                {plan.rows.map(row=><div key={row.id}><ItemIcon id={row.id}/>{ix.item(row.id).name} · {row.have}/{row.need} in store
                  {row.queued>0&&" · "+row.queued+" queued"}
                  {row.source&&" · "+ix.building(row.source.workshop).name}
                  {row.batches>0&&" × "+row.batches}
                </div>)}
                {plan.jobs.length>0&&<>
                  <MaterialChips cost={plan.inputs} gold={plan.cost}/>
                  <button type="button" disabled={!!plan.blocked} onClick={()=>act(t=>queueComponents(ix,t,r.id))}>
                    Queue missing components · {plan.cost} gold{plan.blocked?" · "+plan.blocked:""}
                  </button>
                </>}
                <div>Components alone go into stores. Order the final job separately.</div>
                {chain&&<>
                  <MaterialChips cost={chain.inputs} gold={chain.total}/>
                  <button type="button" disabled={!!chain.blocked} onClick={()=>act(t=>queueChain(ix,t,r.id))}>
                    Reserve parts and finish automatically · {chain.total} gold{chain.blocked?" · "+chain.blocked:""}
                  </button>
                  <p>Pay now. Keep each workshop staffed. Cancelling any linked job refunds unfinished jobs and returns held parts. Finished work stays paid.</p>
                </>}
              </details>}
              {slot==="accessory" ? <>
                <strong>{r.gold} gold</strong>
                <MaterialPreview town={town} cost={r.materials}/>
              </> : <MaterialChips cost={r.materials} gold={r.gold} short={stones} />}
              <span className="muted">
                {ready&&why?why+" · ":""}{r.work} {r.work === 1 ? "day" : "days"} ({r.stat})
                {ready ? "" : `, needs level ${r.level}`}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
