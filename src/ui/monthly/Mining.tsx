import {dateLabel} from "../../sim/town/year";
import {monthClock,shiftMonth} from "../../sim/town/monthClock";
import {duties,terms,type MonthlyGame} from "../../sim/monthly/turn";
import {project,sites,staffSite,setPlan,teams} from "../../sim/monthly/camp";
import {forecast,missions,rewards,roadToll,routes,tickSettlement,unavailable,type Mission,type Route,type Settlement} from "../../sim/monthly/diggings";
import {growth,postNeeded,provisions} from "../../sim/monthly/recovery";
import {adults,posts} from "../../sim/monthly/community";
import {MonsterIcon} from "../art/Icon";
import {BuildingPicture} from "../town/BuildingPicture";
import {ix} from "../game";

type Props={g:MonthlyGame;apply:(change:()=>MonthlyGame)=>void};

// Forecast from stock on hand after departures. A guard works before the
// raid. Gatherers, woodcutters and returning crews settle after it.
export function RaidAdvice({g,rations}:{g:MonthlyGame;rations:number}){
  const s=g.mine?.settlement;
  if(s?.raidIn!==1)return null;
  const left=g.town.folk.food-rations;
  const guard=g.town.roster.find(h=>g.orders[h.id]==="guard");
  if(guard)return <p>{guard.name} will guard the stores before the crews return.
    {s.community.routes.track.holder==="goblins"?" The road toll still applies.":" The cart track is safe this month."}</p>;
  const risk=!s.blocked.track&&s.community.routes.track.holder!=="goblins";
  const canBrace=(g.town.materials.timber??0)>=terms.brace;
  return <p className="trial-danger"><strong>Raid this month.</strong>{" "}
    {left?Math.min(left,terms.loss)+" provisions at risk before the harvest. "+
      (canBrace?"If the raiders get through, you can spend "+terms.brace+" timber to brace the stores.":
      "Too little timber to brace. Post a guard or intercept the raiders now."):
      "The raiders will find empty stores. You won’t get a chance to brace."}
    {risk&&" A breach gives the goblins the cart track and a toll of "+roadToll+" gold per town job next month."}
    {!left&&risk&&" Post a guard or send a patrol now."}
    {risk&&" A successful supply cut on the track also protects it."}
  </p>;
}

const control={goblins:"Goblin control",guild:"Guild control",contested:"Contested",shared:"Shared passage"};

function Approaches({s}:{s:Settlement}){
  return <div className="trial-routes">
    {(["track","tunnel"] as const).map(id=>{
      const {holder,intel}=s.community.routes[id],cut=s.blocked[id];
      return <div key={id} data-route={id} data-holder={holder}>
        <div className="trial-row"><strong>{routes[id]}</strong><b>{control[holder]}</b></div>
        <div>Intelligence {intel}/3{cut>0&&" · Supplies cut for "+cut+(cut===1?" month":" months")}</div>
        {s.status==="hostile"&&(id==="track"?
          holder==="goblins"?<div>Toll of {roadToll} gold per town job. Win a patrol or cut supplies here to lift it next month.</div>:
          <div>{cut?"The supply cut protects the track.":"A breach costs "+roadToll+" gold per town job, even with empty stores."}</div>:
          <div>{cut?"The cut keeps out new arrivals. Residents can still train.":holder==="goblins"?"Patrol or cut supplies here to take the tunnel.":
            "When raiders march, surviving scouts can retake the tunnel. Intercept the raid or cut supplies here."}</div>)}
      </div>;
    })}
  </div>;
}

// Run only the settlement turn on a copy. Orders, losses, plunder and
// the guild's random stream play no part in this "leave them alone" view.
function Recovery({s}:{s:Settlement}){
  const next=structuredClone(s);
  const {raid}=tickSettlement(next);
  const r=s.recovery,young=r.children.length;
  const {local,delivery,mouths}=provisions(s);
  const post=postNeeded(s);
  const first=r.children[0];
  const watch=s.status==="hostile";
  const stalled=next.recovery.drill===r.drill&&next.recovery.reinforcements===r.reinforcements;
  return <details className="trial-recovery">
    <summary>Food and recovery · {s.population}/{r.beds} beds · {young} {young===1?"child":"children"}</summary>
    <div className="trial-outlook">
      <div>
        <strong>If left alone this month</strong>
        <div>Food {s.food} → {next.food} of 6 · Morale {s.morale} → {next.morale} of 6</div>
        <div>Harvest +{local} · Carts +{delivery} · Meals −{mouths}{raid&&" · Raid −1 before plunder"}</div>
        {next.recovery.departed>r.departed?<div className="trial-danger">Three hungry months. A civilian will leave.</div>:
          next.food<=1&&<div className="trial-danger">Food is running out. Training and building will stop.</div>}
        {watch&&post&&<div>{s.community.groups[post].name} · {next[post]>s[post]?"Expect a new "+post.slice(0,-1)+".":
          stalled?"Training paused.":"Training "+r.drill+"/"+growth.drill+" months."}
          {" "}{s.blocked.tunnel?"The tunnel is closed.":s.population>=r.beds?"No bed for reinforcements.":
            "Tunnel relief "+r.relief+"/"+growth.relief+" months."}</div>}
        {watch&&s.defences<3?<div>Stockade repairs · {r.repair}/{growth.repair} months for the next section.
          {" "}{s.community.alert?"On hold during the alarm.":s.blocked.track?"Waiting for repair timber.":"Repairs need two adult civilians and food and morale of 4 or more."}</div>:
          r.beds<ix.floor(1).capacity&&<div>New lodgings · {r.building}/{growth.building} months. Work starts with two beds or fewer free.</div>}
      </div>
      <div>
        <strong>Households</strong>
        <div>{adults(s)} adult civilians · {young} under {growth.maturity/12}</div>
        <div>{r.births} born · {r.migrants} settled · {r.reinforcements} {r.reinforcements===1?"reinforcement":"reinforcements"} · {r.departed} left</div>
        {first&&<div>Next coming of age in {first.grown-r.month} {first.grown-r.month===1?"month":"months"}.</div>}
        {s.population===r.beds?<div>Every bed is taken.</div>:<>
          <div>Family growth {r.family}/{growth.birth} · Newcomers {r.welcome}/{growth.migration} months</div>
          <div>Both need space, food and morale of 4 or more. Newcomers also need the tunnel.</div>
        </>}
        {watch?<div>Only adults can join the watch. Two stay home.</div>:<div>Households grow in peace. Raids have ended.</div>}
      </div>
    </div>
  </details>;
}

function Groups({s}:{s:Settlement}){
  const {residents,groups}=s.community;
  return <div>
    <div>1 leader · {residents.length} {residents.length===1?"civilian":"civilians"} · {s.guards+s.scouts+s.raiders} deployed</div>
    <ul className="trial-groups">
      {posts.map(role=>{
        const group=groups[role];
        return <li key={role}>
          <strong>{group.name}</strong>
          <span>{group.members.length} {group.members.length===1?role.slice(0,-1):role} · {group.lost} lost</span>
        </li>;
      })}
    </ul>
    <div>Food {s.food}/6 · Morale {s.morale}/6 · Stockade {s.defences}/3</div>
    <div>Settlement intelligence {s.intelligence}/3</div>
  </div>;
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
    <section className="trial-site trial-settlement">
      <div className="trial-banner">
        <MonsterIcon id="goblin-boss" name="Goblin leader" size={64}/>
        <div>
          <div className="eyebrow">The Diggings · Goblin settlement</div>
          <h2>{s.community.name}</h2>
          <div>{s.leader} · {s.population} {s.population===1?"goblin":"goblins"} of {ix.floor(1).capacity}</div>
        </div>
        {hostile?<div className={s.raidIn===1?"trial-danger":"trial-watch"}>
          <strong>{s.raidIn===1?"Raid this month":s.raidIn===2?"Raid next month":"Raid expected in "+raid.name+" · Year "+raid.year}</strong>
          {s.raidIn<=2&&<div>Send a patrol or keep a guard at home.</div>}
          {s.community.alert>0&&<div>On alert for {s.community.alert} more {s.community.alert===1?"month":"months"}. Scouts reinforce the gate unless your crew uses a route you hold.</div>}
        </div>:<strong>{s.status==="passage"?"Passage agreed":"Stockade taken"} · The raids have ended.</strong>}
      </div>
      <div className="trial-territory">
        <Groups s={s}/>
        <Approaches s={s}/>
      </div>
      <Recovery s={s}/>
      {hostile&&!m.launched&&<p className="trial-guide"><strong>First descent</strong> · Choose a mission and route. Give two heroes the First crew order below. If you send them, they’ll still be away next month.</p>}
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
