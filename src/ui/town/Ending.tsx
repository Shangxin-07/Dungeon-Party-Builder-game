import {beyondStone} from "../../sim/town/progression";
import {useState} from "react";
import type {CoreRules,HeartWay} from "../../content/types";
import {desertionLine,reportedCrew,returnCount} from "../../sim/town/rollCall";
import {endingPage,shiftBoard} from "../../sim/town/story";
import {heartWay,renownRank,type TownState} from "../../sim/town";
import {ix} from "../game";
import {Modal} from "../Controls";
import {showFold} from "../Fold";
import {Badge} from "./Alignment";
import {Portrait} from "../art/Portrait";
import type {Act} from "./shared";
import "./ending.css";

type Chapter={id:string;heart:CoreRules;way?:HeartWay;title:string;day:number;by:string};

export function earnedEndings(t:TownState){
  const chapters:Chapter[]=[];
  for(const heart of ix.lib.hearts){
    const state=t.dungeon.hearts[heart.id];
    if(!state?.shut)continue;
    const {day,by}=state.shut;
    const title=heart.id==="hearthstone"?"The heart is still":heart.ways?"The Tender falls":"The Coalstone sleeps";
    chapters.push({id:heart.id,heart,title,day,by});
    const way=heartWay(t,heart);
    if(way&&state.way)chapters.push({id:heart.id+"/"+way.id,heart,way,title:way.ending.title,day:state.way.day,by});
  }
  return chapters;
}

// Only new reports prompt the player. Older saves can reread earned pages
// without resurrecting browser-specific dismissals or guessing past speakers.
export function EndingPanel({town,act}:{town:TownState;act:Act}){
  const chapter=earnedEndings(town).find(c=>town.endings?.[c.id]&&!town.endings[c.id]!.read);
  if(!chapter)return null;
  const id=chapter.id;
  return <FinalPage key={id} town={town} chapter={chapter} fresh close={()=>act(t=>({
    ...t,endings:{...t.endings,[id]:{...t.endings![id]!,read:true}},
  }))}/>;
}

export function EndingArchive({town}:{town:TownState}){
  const [pick,setPick]=useState("");
  const chapters=earnedEndings(town).reverse();
  if(!chapters.length)return null;
  const chapter=chapters.find(c=>c.id===pick);
  return <section className="ending-archive" id="ending-archive">
    <h3>Endings · The guild’s watch</h3>
    {chapters.map(c=><button className="btn" key={c.id} onClick={()=>setPick(c.id)}>
      Day {c.day} · {c.title} →
    </button>)}
    {chapter&&<FinalPage town={town} chapter={chapter} close={()=>setPick("")}/>}
  </section>;
}

function FinalPage({town:t,chapter,close,fresh=false}:{
  town:TownState;chapter:Chapter;close:()=>void;fresh?:boolean;
}){
  const {heart,way,id,title,day,by}=chapter;
  const page=endingPage(ix,t,heart.id,way?.id);
  const route=!way&&beyondStone(ix,heart.id);
  const entry=t.endings?.[id];
  const board=shiftBoard(t);
  const pending=heart.ways&&!heartWay(t,heart);
  // An older save might still have the original report. Never use a
  // partial account or substitute today's party for a missing one.
  const legacy=t.trips.find(r=>!r.account&&r.result.core?.heart===heart.id&&r.result.core.shut);
  const attendance=t.endings?.[heart.id]?.attendance??(legacy&&reportedCrew(legacy));
  const crew=t.endings?.[heart.id]?.roll??legacy?.result.party.map(h=>({
    ...h,fell:h.condition==="dead",
  }));
  const boardEnd=way&&page&&board.length>1?board.pop():undefined;
  return <Modal kind="inbox" name={title} close={close}>
    <article className="final-page" data-stone={way?.id??heart.id}>
      <header>Day {day} · {heart.stone} · Floor {heart.floor}</header>
      <div className="final-scroll">
        <div className="final-emblem" aria-hidden="true"><i/></div>
        <h2>{title}</h2>
        {attendance && <p className={attendance.departures.length?"warn":""}>
          {desertionLine(attendance)||returnCount(attendance)}
        </p>}
        <p>{way?.ending.text??page?.news??heart.text.shut}</p>
        {route&&<p className="final-blessing">{route}</p>}
        {way&&<div className="final-blessing"><strong>{way.blessing.name}</strong><p>{way.blessing.text}</p></div>}
        {way&&entry?.roll.map(h=><div className="final-voice" key={h.id}>
          <Portrait hero={h} size={48}/>
          <div><strong>{h.name} {h.surname}</strong> <Badge hero={h} mini/>
            <p>“{h.words}”</p></div>
        </div>)}
        <h3>{by} · The descent</h3>
        {!!crew?.length&&<div className="final-roll">{crew.map(h=><div key={h.id}>
          <Portrait hero={h} size={48}/><strong>{h.name}</strong>
          <Badge hero={h} mini/>{h.fell&&<span className="bad">Fell on this trip</span>}
        </div>)}</div>}
        {entry&&<p>{entry.sealed} {entry.sealed===1?"seal":"seals"} · {renownRank(ix,entry.renown).rank.name} · {entry.renown} renown</p>}
        {page&&<section className="last-letter">
          <h3>{page.title}</h3>
          {page.page.split(/\n\s*\n/).map((line,i)=><p key={i}>{line}</p>)}
        </section>}
        {boardEnd&&<p>{boardEnd}</p>}
        {!!board.length&&<details><summary>The first shift · Watch board today</summary>
          {board.map((line,i)=><p key={i}>{line}</p>)}
        </details>}
        {!t.closed&&<p>{way?"The guild stays open. You can retire separately in the Guild record.":"You can reread this page in Journal → Endings."}</p>}
      </div>
      <footer>
        <button className="btn btn-main" onClick={close}>{fresh?"Keep playing":"Close"}</button>
        {!t.closed&&<button className="btn" onClick={()=>{
          close();
          if(pending)showFold("hearthstone","final-way");
          else showFold("memorial","memorial-heading");
        }}>{pending?"Compare endings":"Visit Memorial"}</button>}
      </footer>
    </article>
  </Modal>;
}
