import {influence,localTie,type LocalMemory} from "../../../sim/town/localTies";
import type {RegionalGuild} from "../../../sim/town/regionalGuilds";
import {villageVoices} from "../../../sim/town/villageStories";
import {localInterval,reliefPerProject,worksReport,workTotal,type VillageWorks} from "../../../sim/town/villageWorks";
import {livelihoods,villageReport,type GuildStock,type Village,type VillageKind} from "../../../sim/town/villages";
import {datedDay} from "../../../sim/town/year";
import {ix} from "../../game";

function goods(id:string,n:number){
  return n+" "+(id==="food"?"food":ix.item(id).name.toLowerCase());
}

const signed=(n:number)=>n>0?"+"+n:String(n);

export function VillageList({places,day,stock,pick}:{
  places:Village[];day:number;stock:GuildStock;pick:(id:string)=>void;
}){
  return <section className="village-list" aria-label="Compare villages">
    <strong>Village reports today · {datedDay(day)}</strong>
    {places.map(v=>{
      const r=villageReport(v,day,stock);
      const tie=localTie(stock,v.site.id);
      return <button key={v.site.id} className="btn" onClick={()=>pick(v.site.id)}>
        <b>{v.site.name} · {livelihoods[v.kind].title}</b>
        <span>{r.level}/3 projects</span>
        <span>Surplus · {goods(r.goods,r.surplus)}</span>
        <span>Needs · {goods(r.need,r.amount)}</span>
        <span className="local-summary">{v.contact}’s trust {signed(tie.trust)} · Reputation {signed(tie.reputation)} · Bid influence {signed(influence(tie))}</span>
      </button>;
    })}
  </section>;
}

function Memory({entry}:{entry:LocalMemory}){
  return <>
    <b>{datedDay(entry.day)}</b>
    <div>{entry.text}</div>
    <small>Trust {signed(entry.beforeTrust)} → {signed(entry.trust)} · Reputation {signed(entry.beforeReputation)} → {signed(entry.reputation)}</small>
  </>;
}

function LocalRelationships({v,stock}:{v:Village;stock:GuildStock}){
  const tie=localTie(stock,v.site.id);
  const {keeper,neighbour,role}=villageVoices(v);
  const {lastChoice,history}=tie;
  // The last decision outlives the rolling list, including after a reload.
  const other=history.filter(h=>!h.choice||h.index!==lastChoice?.index);
  return <details className="local-ties">
    <summary>Local relationships · Bid influence {signed(influence(tie))}</summary>
    <div className="local-scores">
      <strong>{keeper} · {livelihoods[v.kind].keeper} · Trust {signed(tie.trust)}</strong>
      <strong>{v.site.name} · Guild reputation {signed(tie.reputation)}</strong>
      <div>{neighbour} · {role} · Speaks for the village</div>
    </div>
    <p>Both scores range from −3 to +3. Bids nearest {v.site.name} use three times the lower score, capped at ±6 points. Your guild master’s reputation and rivalries count separately.</p>
    {!history.length&&<strong>No local memories yet.</strong>}
    {lastChoice&&<div className="local-choice">
      <strong>Last extra assignment</strong>
      <Memory entry={lastChoice}/>
    </div>}
    <p>Deliveries and medicine build trust. Escorts build reputation. Under Guild → Prepare expedition → Overland, choose ordinary orders to {v.site.name}. Stay one extra day to help {keeper} or {neighbour}, or two to help both. Check provisions and fatigue before leaving.</p>
    {other.length>0&&<>
      <strong>{lastChoice?"Other local memories":"Recent local memories"}</strong>
      <ul>{other.map((entry,i)=><li key={i}><Memory entry={entry}/></li>)}</ul>
    </>}
  </details>;
}

function Projects({v,w,guilds}:{v:Village;w?:VillageWorks;guilds:RegionalGuild[]}){
  const projects=worksReport(v,w);
  const level=w?.built.length??0;
  const next=projects[level];
  const total=w?workTotal(w):0;
  return <div className="village-projects">
    <strong>Village projects · {level} of {projects.length} built</strong>
    {next&&<label>{next.title} · {total}/{next.goal} work
      <progress value={total} max={next.goal}/>
    </label>}
    {level>0&&<div>Included in surplus · +{level}. Crews departing for {v.site.name} take {level*reliefPerProject} less fatigue each.</div>}
    <details>
      <summary>Projects and contributors</summary>
      <div>Village crew · {w?.local??0} work · Your guild · {w?.player??0} work</div>
      {guilds.map(g=>w?.guilds[g.id]?<div key={g.id}>{g.name} · {w.guilds[g.id]} work</div>:null)}
      <ol>{projects.map(p=>{
        const by=p.by==="player"?"Your guild":p.by==="local"?"Village crew":guilds.find(g=>g.id===p.by)?.name;
        return <li key={p.title}>
          <b>{p.title}</b> · {p.day?<>Day {p.day} · Finished by {by}
            <div>{p.detail}</div><div>{p.description}</div></>:p.goal+" work needed"}
        </li>;
      })}</ol>
      <small>Residents add one work every {localInterval} days. Returning crews help the village closest to their destination. Relief adds work when the village reports back. Each project adds one to seasonal surplus and saves {reliefPerProject} fatigue per traveller.</small>
    </details>
  </div>;
}

export function VillageReport({v,day,arrival,stock,guilds}:{v:Village;day:number;arrival:number;stock:GuildStock;guilds:RegionalGuild[]}){
  const work=livelihoods[v.kind];
  const now=villageReport(v,day,stock),r=villageReport(v,arrival,stock);
  return <section className="village-report" aria-label="Village report" aria-live="polite">
    <strong>{work.title} · {v.near?"Local landmark · "+v.near:"Grain fields and mill"}</strong>
    <div>On arrival · {r.season} · {datedDay(arrival)}</div>
    {now.season!==r.season&&<div>Today · {now.season} · Surplus {goods(now.goods,now.surplus)} · Needs {goods(now.need,now.amount)}</div>}
    <div className="village-goods">
      <b>Surplus · {goods(r.goods,r.surplus)}</b>
      <b>Needs · {goods(r.need,r.amount)}</b>
    </div>
    <div>“{r.reason}” — {v.contact}, {work.keeper.toLowerCase()}</div>
    <div>Guild stores today · {goods(r.need,r.held)} · {r.short?<span className="warn">Short by {r.short}</span>:"Enough in store"}</div>
    <small>Uses today’s buildings. No goods are reserved or exchanged.</small>
    <LocalRelationships key={"ties-"+v.site.id} v={v} stock={stock}/>
    <Projects key={v.site.id} v={v} w={stock.regionLife?.villages[v.site.id]} guilds={guilds}/>
  </section>;
}

// A small cluster at the foot of the landmark leaves the hall shield and
// sector reference clear. The text report also works with the drawing hidden.
export function WorkshopRoofs({count}:{count:number}){
  return <g strokeWidth="1.25" data-projects={count}>
    {Array.from({length:count},(_,i)=><g key={i} transform={`translate(${-43+i*12} ${i===1?10:14})`}>
      <path fill="#f2d49a" d="M-5 0H5V8H-5Z"/>
      <path fill="#ac402d" d="M-7 1L0-6 7 1Z"/>
      <path fill="#503622" d="M-1 8V4H1V8"/>
    </g>)}
  </g>;
}

export function VillageArt({kind}:{kind:VillageKind}){
  if(kind==="fishing")return <g>
    <path fill="#4e899a" d="M-33 10Q-20 4-5 10T32 9L25 18H-25Z"/>
    <path fill="#ad693f" d="M-28 5H24L16 13H-19Z"/>
    <path strokeWidth="2.5" d="M-5 6V-28"/>
    <path fill="#fff0bd" d="M-2-25L21 1H-2ZM-9-18V1H-24Z"/>
    <path fill="#ba422b" d="M-5-29L9-26L-5-22Z"/>
  </g>;
  if(kind==="stronghold")return <g fill="#887b70">
    <path fill="#64564b" d="M-31 18L-13-9L0-25L31 18Z"/>
    <path d="M-24 15V-17H-19V-12H-14V-17H-9V-5H9V-17H14V-12H19V-17H24V15Z"/>
    <path fill="#332d29" d="M-6 15V7A6 6 0 0 1 6 7V15ZM-19-7H-15V2H-19ZM15-7H19V2H15Z"/>
    <path stroke="#d3c5a3" d="M-22 7H-12M12 7H22"/>
  </g>;
  if(kind==="logging")return <g>
    {[-14,4,18].map(x=><path key={x} transform={`translate(${x} 0)`} fill="#39644c" d="M0-24L-10-6H-6L-14 6H14L6-6H10Z"/>)}
    {[0,10].map(y=><g key={y} transform={`translate(${y-6} ${y+2})`}>
      <rect x="-17" y="-5" width="34" height="10" fill="#90522e"/>
      <circle cx="17" r="5" fill="#ffd19a"/>
    </g>)}
  </g>;
  if(kind==="hospice")return <g>
    <path fill="#f4dfb3" d="M-23-2H23V16H-23Z"/>
    <path fill="#477575" d="M-28-1L-16-14H16L28-1Z"/>
    <path fill="#f4dfb3" d="M-10 16V-12L0-24L10-12V16Z"/>
    <path fill="#764732" d="M-4 16V9Q0 1 4 9V16Z"/>
    <path stroke="#497054" strokeWidth="4" d="M0-13V0M-6-7H6"/>
  </g>;
  return <g>
    <path fill="#dba449" d="M-34 9L-10-2H25L35 10L7 20Z"/>
    <path d="M-20 12L2 1M-6 16L14 4M8 18L27 7"/>
    <path fill="#fae3b0" d="M-15 12L-10-12H10L15 12Z"/>
    <path fill="#9d4228" d="M-15-10L0-23L15-10Z"/>
    {[0,90,180,270].map(a=><path key={a} transform={`translate(0 -7) rotate(${a+30})`} fill="#fff0c4" d="M0 0V-21H6V-7Z"/>)}
  </g>;
}
