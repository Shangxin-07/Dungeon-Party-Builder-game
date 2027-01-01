import {FamilyPlans} from "./FamilyPlans";
import {SocialCircle} from "./SocialCircle";
import {AmbitionHistory} from "./AmbitionHistory";
import {planTitle,availableContact} from "../../sim/town/lifePlans";
import type {Hero} from "../../sim/hero";
import type {TownState} from "../../sim/town";
import {veteranGoal,dreams,retireAt,retireBlock,savings,trips,unfinished} from "../../sim/town/settlement";
import {chapterText,needWords,tales,words} from "../../sim/town/stories";
import {opinion} from "../../sim/town/loyalty";
import {involved,pending,waitingFor,deadlineText} from "../../sim/town/companions";
import {household} from "../../sim/town/origins";
import {visits} from "../../sim/town/visitHistory";
import {ix} from "../game";
import {MoraleLog,Personality} from "../Heroes";
import {Badge} from "./Alignment";
import {alignmentForecast,Reflection} from "./Outlook";
import {FamilyHistory} from "./FamilyHistory";
import {Bonds,TrustRecord,Reply} from "./Companions";
import type {Act} from "./shared";

type Props={town:TownState;h:Hero;act?:Act};
const signed=(n:number)=>n>0?"+"+n:String(n);

function Convictions({town,h,act}:Props) {
  const crews=town.parties.filter(p=>p.heroes.includes(h.id));
  if(town.party.includes(h.id)&&!crews.some(p=>p.leader===town.leader &&
    p.heroes.length===town.party.length && p.heroes.every((id,i)=>town.party[i]===id)))
    crews.push({name:"Current selection",heroes:town.party,leader:town.leader,orders:town.orders,porters:[]});
  return <section>
    <h3>Alignment <Badge hero={h}/></h3>
    <p>{ix.alignment(h.alignment).blurb}</p>
    <Reflection town={town} h={h} act={act} sheet/>
    {!!crews.length&&<>
      <h4>Morale over three days</h4>
      {crews.map((crew,i)=>{
        const party=crew.heroes.flatMap(id=>town.roster.find(x=>x.id===id)??[]);
        const {crew:cost,friend,good,evil,mood}=alignmentForecast(party,crew.leader,town)(h);
        return <div className="personal-row" key={i}>
          <strong>{crew.name} · {mood.alignment?.name??"Divided"}</strong>
          <div>Crew effect · <b className={Number(cost)<0?"down":""}>{cost}</b></div>
          <small>One Good deed {good} · one Evil deed {evil}</small>
          {friend&&<p>One day less friction if {friend.name} comes home with {h.name}.</p>}
        </div>;
      })}
      <small>Each estimate includes leadership and willpower. Deeds are shown separately.</small>
    </>}
  </section>;
}

function Ambitions({town,h}:Props) {
  const motive=ix.motivation(h.motivation);
  const plans=visits(town,h.id).filter(v=>v.plan);
  const latest=plans.at(-1);
  const contact=latest?.personId&&town.people?.[latest.personId];
  const need=town.stories?.need;
  const role=!town.camp&&!town.closed&&!h.porter&&!h.untrained?dreams(town)[h.id]:undefined;
  const count=trips(town,h),goal=retireAt(town,h);
  return <section>
    <h3>Ambitions · {motive.name}</h3>
    <p>{motive.blurb}</p>
    <AmbitionHistory town={town} h={h}/>
    {latest?.plan&&contact&&<details className="guild-plan small">
      <summary>{planTitle(latest.plan)} · {contact.name} · {latest.plan.step+1}/3</summary>
      {!availableContact(town,contact.id)&&<p>Last recorded with {contact.name}</p>}
      {plans.map(v=><p key={v.day}>Day {v.day} · {v.returned?"Attended":v.outcome==="granted"?"On leave":v.outcome??"Requested"}
        <br/>{v.report??v.title}{v.letter&&<><br/>Day {v.letterDay} · {v.letter}</>}</p>)}
    </details>}
    {need?.who===h.id&&<p><strong>Asked for</strong> · {needWords(need)} · day {need.day}</p>}
    {unfinished(town,h.id).filter(q=>q.stage!=="done"||q.chapter).map(q=>
      <details key={q.who}><summary>{tales[q.key].title}{q.heir&&" · from "+q.name}</summary>
        {q.stage==="done"?chapterText(q):words(h,q)}
      </details>)}
    {town.investigations?.filter(q=>q.owner===h.id&&q.accepted!==undefined&&q.found===undefined&&!q.outcome)
      .map(q=><p key={q.floor}>Investigate a room on floor {q.floor} and return.</p>)}
    {role&&<>
      <h4>After the pit · {role}</h4>
      {count>=goal&&<p>{veteranGoal(town,h,role)}</p>}
      <p>{count} trips · {savings(town,h)} gold saved</p>
      <small>{count<goal?"Retirement currently possible after "+goal+" trips.":retireBlock(town,h)??"Eligible to retire at home or choose work."}</small>
    </>}
  </section>;
}

export function PersonalityPanel({town,h,act}:Props) {
  const last=h.moraleLog.at(-1);
  return <div className="sheet-groups personal-panels">
    <Convictions town={town} h={h} act={act}/>
    <section>
      <h3>Morale · {h.morale}/100</h3>
      {h.morale<ix.lib.morale.low&&<p className="warn">Low morale · at zero, {h.name} will leave the guild.</p>}
      {last?<p>Day {last.since&&last.since!==last.day?last.since+"–":""}{last.day} · <b className={last.amount<0?"down":"up"}>{signed(last.amount)}</b> {last.reason}</p>
        :<p>No changes recorded yet.</p>}
      <MoraleLog hero={h}/>
      <details><summary>What matters to {h.name}</summary>
        <small>Base morale from {ix.motivation(h.motivation).name.toLowerCase()}, before adjustments.</small>
        {ix.motivation(h.motivation).rules.map((r,i)=><div className="personal-row" key={i}>
          {r.reason} · {signed(r.amount)}{r.per?" per "+r.per+" "+(r.fact==="goldShare"?"gold":"kills"):""}
          {r.cap?" (up to "+r.cap+")":""}
        </div>)}
      </details>
    </section>
    <Ambitions town={town} h={h}/>
    <Personality town={town} hero={h}/>
  </div>;
}

export function requestsFor(town:TownState,id:string) {
  return town.companions.requests.filter(q=>!q.answered&&involved(q,id));
}

export function RelationshipsPanel({town,h,act,visit}:Props & {visit?:(id:string)=>void}) {
  const requests=requestsFor(town,h.id);
  const m=opinion(town,h.id);
  const recent=town.stories?.memories?.filter(item=>item.who===h.id);
  const history=visits(town,h.id);
  return <div className="sheet-groups personal-panels">
    <section>
      <h3>Companions</h3>
      <Bonds town={town} h={h} act={act} visit={visit}/>
      {!!recent?.length&&<details><summary>Recent stories · {recent.length}</summary>
        {recent.map((item,i)=><p key={i}><strong>Day {item.day} · {item.title}</strong><br/>{item.text}</p>)}
      </details>}
    </section>
    <SocialCircle town={town} h={h} act={act}/>
    <section>
      <h3>Trust in you · {signed(m.score)}</h3>
      {m.score>=3&&<p className="good">+2 morale when leaving on a delve to floor 3 or deeper.</p>}
      {m.score<=-3&&<p className="warn">{m.advance?"Advance paid for one deep delve.":"Needs an advance to delve to floor 3 or deeper."}</p>}
      <TrustRecord town={town} h={h} act={act}/>
    </section>
    {!!requests.length&&<section>
      <h3>Requests & promises</h3>
      {requests.map(q=>{
        const who=town.roster.find(x=>x.id===q.who)?.name??town.memorial.find(x=>x.heroId===q.who)?.name??"Missing hero";
        const pause=waitingFor(town,q);
        return <div key={q.id} className="personal-row">
          <strong>{who} asked for {q.name}{q.target?" · floor "+q.target+"+":""}</strong>
          <p>Day {q.day} · {q.outing?"Trip underway":q.state==="apart"?"Broken promise":q.state==="accepted"?"Promised":q.state==="later"?"Deferred":"Requested"}</p>
          {q.reason&&<p>“{q.reason}”</p>}
          {q.who!==h.id&&<small>This decision affects {who}’s trust in you.</small>}
          {!q.outing&&town.parties.filter(p=>p.heroes.includes(q.who)).map(p=>{
            const missing=!p.heroes.includes(q.friend);
            const shallow=p.orders.targetFloor<(q.target??1);
            return <p key={p.name} className={missing||shallow?"warn":""}>{p.name} · {missing?q.name+" is missing":shallow?"Raise the target floor":q.target?"Both assigned · floor "+p.orders.targetFloor:"Both assigned"}</p>;
          })}
          {pending(q)&&(pause?<p>On hold · {pause}</p>:<>
            {q.state==="apart"&&q.deadline&&<p className="warn">{deadlineText(q,town.day)}</p>}
            {act&&<Reply key={q.state} q={q} act={act} gold={town.gold}/>}
          </>)}
        </div>;
      })}
    </section>}
    <section>
      <h3>Life at home</h3>
      {!household(town,h.id)&&!history.length&&<p>No family or leave records yet.</p>}
      <FamilyHistory town={town} h={h}/>
      <FamilyPlans town={town} id={h.id} act={act}/>
    </section>
  </div>;
}
