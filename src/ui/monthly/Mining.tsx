import {dateLabel} from "../../sim/town/year";
import {monthClock,shiftMonth} from "../../sim/town/monthClock";
import {duties,terms,type MonthlyGame} from "../../sim/monthly/turn";
import {project,sites,staffSite,setPlan,teams} from "../../sim/monthly/camp";
import {forecast,missions,rewards,routes,unavailable,type Mission,type Route} from "../../sim/monthly/diggings";
import {MonsterIcon} from "../art/Icon";
import {BuildingPicture} from "../town/BuildingPicture";
import {ix} from "../game";

type Props={g:MonthlyGame;apply:(change:()=>MonthlyGame)=>void};

// Forecast from stock on hand after departures. A guard works before the
// raid. Gatherers, woodcutters and returning crews settle after it.
export function RaidAdvice({g,rations}:{g:MonthlyGame;rations:number}){
  if(g.mine?.settlement?.raidIn!==1)return null;
  const left=g.town.folk.food-rations;
  const guard=g.town.roster.find(h=>g.orders[h.id]==="guard");
  if(guard)return <p>{guard.name} will guard the stores before the crews return.</p>;
  if(!left)return <p>If raiders get through, they’ll find empty stores. Gatherers bring food later.</p>;
  return <p>Raid this month. {Math.min(left,terms.loss)} provisions at risk before the harvest.
    {" "}{(g.town.materials.timber??0)>=terms.brace?
      "If the raiders get through, you can spend "+terms.brace+" timber to brace the stores.":
      "Too little timber to brace. Post a guard or intercept the raiders now."}</p>;
}

export function MiningOrders({g,apply}:Props){
  const m=g.mine!,town=g.town;
  const s=m.settlement;
  const clock=monthClock(town.day);
  if(!s){
    const site=project(g),b=sites[site];
    const workers=Object.values(g.orders).filter(job=>job==="build").length;
    const end=workers>0?shiftMonth(clock,Math.ceil((4-m.progress)/workers)-1).through:undefined;
    return <section className="trial-site">
      <BuildingPicture building={ix.building(site)} level={0} going={m.progress?1:undefined}/>
      <div>
        <div className="eyebrow">Mining camp · {site==="palisade"?"1 of 2":"2 of 2"}</div>
        <h2>{b.name} · {m.progress}/4 shifts</h2>
        <div>{site==="palisade"?"Fence the pit before raising the Hall.":"Open the Hall to train the miners and welcome two volunteers."}
          {" "}{m.progress?"Materials paid.":(b.gold?b.gold+" gold and ":"")+b.timber+" timber up front."} Each builder works one shift a month.</div>
        <div className="trial-row">
          <button className="btn" disabled={workers>=2} onClick={()=>apply(()=>staffSite(g))}>Staff {b.name}</button>
          <span>{end&&workers<=2?"Due "+dateLabel(end):"Assign up to two builders"}</span>
        </div>
        <p className="trial-guide"><strong>First shift</strong> · {!workers?
          "Choose Staff "+b.name+" to put two miners on the job. You can change their orders below.":
          site==="palisade"?"Leave two miners cutting timber for the Hall. Choose Next month to work a shift.":
          "Check your orders, then choose Next month. The miners train when the last shift ends."}</p>
      </div>
    </section>;
  }
  const hostile=s.status==="hostile";
  const raid=shiftMonth(clock,Math.max(0,s.raidIn-1));
  return <>
    <section className="trial-site">
      <MonsterIcon id="goblin-boss" name="Goblin leader" size={64}/>
      <div>
        <div className="eyebrow">The Diggings · Goblin settlement</div>
        <h2>{s.leader} · {s.population} goblins</h2>
        {hostile?<div className={s.raidIn===1?"trial-danger":""}>
          <strong>{s.raidIn===1?"Raid this month":s.raidIn===2?"Raid next month":"Raid expected in "+raid.name+" · Year "+raid.year}</strong>
          {" "}· {s.guards} guards · {s.scouts} scouts · {s.raiders} raiders
          {s.raidIn<=2&&<div>Send a patrol or keep a guard at home. A breach can feed the settlement.</div>}
        </div>:<strong>{s.status==="passage"?"Passage agreed":"Stockade taken"} · The raids have ended.</strong>}
        <div>Food {s.food}/6 · Morale {s.morale}/6 · Stockade {s.defences}/3 · Intelligence {s.intelligence}/3</div>
        {hostile&&<div>{Object.entries(routes).map(([id,label])=>{
          const n=s.blocked[id as Route];
          return label+(n?" cut for "+n+(n===1?" month":" months"):" open");
        }).join(" · ")}</div>}
        {hostile&&!m.launched&&<p className="trial-guide"><strong>First descent</strong> · Choose a mission and route. Give two heroes the First crew order below. If you send them, they’ll still be away next month.</p>}
      </div>
    </section>
    {(hostile||m.trips.length>0)&&<div className="trial-grid trial-crews">
      {teams.map(team=>{
        const plan=m.plans[team];
        const trip=m.trips.find(x=>x.job===team);
        const crew=town.roster.filter(h=>g.orders[h.id]===team);
        const label=duties[team];
        return <section key={team}>
          <h2>{label} · {crew.length?crew.map(h=>h.name).join(" & "):"Unassigned"}</h2>
          {trip?<div>{missions[trip.mission]} · {routes[trip.route]}<p>Returning {dateLabel(trip.back)}. The guild expects {trip.reward} gold before shares. Injuries are assessed on return.</p></div>:
            !hostile?<div>The way is clear.</div>:
            team==="second"&&!m.launched?<div>The second crew can follow next month once the first crew has gone below.</div>:<>
              <div className="trial-pickers">
                <label>Mission<select aria-label={label+" mission"} value={plan.mission}
                  onChange={e=>apply(()=>setPlan(g,team,{mission:e.target.value as Mission}))}>
                  {Object.entries(missions).map(([id,text])=><option key={id} value={id}>{text}</option>)}
                </select></label>
                <label>Route<select aria-label={label+" route"} value={plan.route}
                  onChange={e=>apply(()=>setPlan(g,team,{route:e.target.value as Route}))}>
                  {Object.entries(routes).map(([id,text])=><option key={id} value={id}>{text}</option>)}
                </select></label>
              </div>
              <div>{forecast(s,plan.mission,plan.route)}</div>
              {!unavailable(s,plan.mission,plan.route)&&<div>Success brings {rewards[plan.mission]} gold before shares.</div>}
              {!m.launched&&<div className="first-descent">Loose steps on the climb back. Allow for one hero on light duties after this first trip.</div>}
              {plan.mission==="negotiate"&&!!crew.length&&<div>Best CHA {Math.max(...crew.map(h=>h.stats.CHA))}</div>}
              <p>{crew.length===2?"Return due "+dateLabel(shiftMonth(clock).through):"Assign two heroes under Standing orders to depart."}</p>
            </>}
        </section>;
      })}
    </div>}
  </>;
}
