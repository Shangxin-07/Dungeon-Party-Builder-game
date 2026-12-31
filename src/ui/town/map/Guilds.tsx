import type {ExitCard} from "../../../sim/town/loyalty";
import {openInbox} from "../../tutorial/Inbox";
import {useMemo,useState} from "react";
import {guildActivity,type RegionalGuild} from "../../../sim/town/regionalGuilds";
import type {Landmark} from "../../../sim/town/region";
import type {Road} from "../../../sim/town/roads";

const badges={
  rescue:{colour:"#932f30",mark:"M9 4h4v5h5v4h-5v5H9v-5H4V9h5z"},
  profit:{colour:"#754812",mark:"M3 11l8-9 8 9-8 9zm4 0 4 5 4-5-4-5z"},
  research:{colour:"#225871",mark:"M2 5l8 2v12l-8-2zm18 0-8 2v12l8-2z"}
};

export function Badge({guild}:{guild:RegionalGuild}){
  const b=badges[guild.id];
  return <g strokeWidth="1.5" strokeLinejoin="round">
    <path d="M0 0h22v15l-11 9-11-9Z" fill={b.colour} stroke="#fff1c4"/>
    <path d={b.mark} fill="#fff1c4" stroke="none" fillRule="evenodd"/>
  </g>;
}

function terms(o:{net:number;people:number;evidence:number}){
  const money=o.net<0?(-o.net)+" gold cost":o.net===0?"break even":o.net+" gold profit";
  return (o.people?o.people+" in danger · ":o.evidence?o.evidence+" records sought · ":"")+money;
}

export function Guilds({guilds,day,roads,sites,selected,pick,exits=[]}:{
  exits?:ExitCard[];
  guilds:RegionalGuild[];day:number;roads:Road[];sites:Landmark[];selected:string;pick:(id:string)=>void;
}){
  const [open,show]=useState<string>();
  const rows=useMemo(()=>guilds.map(g=>({g,a:guildActivity(g,roads,sites,day)})),[guilds,roads,sites,day]);
  return <section className="other-guilds" aria-label="Neighbouring guilds">
    <strong>Neighbouring guilds · Day {day}</strong>
    {rows.map(({g,a})=>{
      const expanded=g.id===open;
      const members=exits.filter(c=>c.banner?.id===g.id&&c.letter!=="rejoined");
      const local=g.home.id===selected?"Guild hall here":a.target.id===selected?"Latest job here":"";
      return <article key={g.id}>
        <button className="guild-banner" aria-expanded={expanded} onClick={()=>show(expanded?undefined:g.id)}>
          <svg viewBox="-1 -1 24 26" aria-hidden="true"><Badge guild={g}/></svg>
          <span><b>{g.name} · {g.title}</b>{local&&" · "+local}<br/>
            {a.task} · {a.target.name} · {a.status}
            {members.length>0&&<><br/>Former members · {members.map(c=>c.hero.name).join(", ")}</>}</span>
          <span aria-hidden="true">{expanded?"−":"+"}</span>
        </button>
        {expanded&&<div className="guild-record">
          <strong>Led by {g.leader}</strong>
          {members.map(c=>{
            const b=c.banner!;
            return <div key={c.hero.id+"-"+c.day}>
              <b>{c.hero.name} · Joined day {b.joined}</b>
              <div>{b.report?"Day "+b.back+" · "+b.report:
                day<b.left?"First orders on day "+b.left:"First job · Back day "+b.back}</div>
              {c.letter==="return"||c.letter==="rival"?
                <button className="btn small" onClick={()=>openInbox("Decisions")}>Letters in Decisions</button>:
                c.letter==="closed"?"Stayed with "+g.name+".":null}
            </div>;
          })}
          <div>{g.history}</div>
          <div>{g.rule}</div>
          <div className="guild-links">
            <button className="btn small" onClick={()=>pick(g.home.id)}>Hall · {g.home.name}</button>
            <button className="btn small" onClick={()=>pick(a.target.id)}>Job · {a.target.name}</button>
          </div>
          <div>Day {a.left} · {a.task} · {terms(a)}</div>
          <div>Passed up · {a.declined.task} at {a.declined.target.name} · {terms(a.declined)}</div>
          <div>Arrive day {a.arrival} · Home day {a.back} · Next orders day {a.next}</div>
          {a.reports.length>0&&<><strong>Recent returns</strong>
            <ul>{a.reports.map(r=><li key={r.day}><b>Day {r.day} · {r.target.name} · {r.task}</b><br/>{r.text}</li>)}</ul>
          </>}
        </div>}
      </article>;
    })}
    <small>Each guild supplies its own crew. These jobs leave your stores and orders untouched.</small>
  </section>;
}
