import {Gallery} from "./Gallery";
import {useState} from "react";
import {heroTitle, type Hero} from "../../sim/hero";
import {BorrowedHair, Portrait} from "../art/Portrait";
import {HeroIcon, ItemIcon} from "../art/Icon";
import {ix} from "../game";
import {SLOTS, activeSlot, inspectSlot} from "../saves";
import {Badge} from "../town/Alignment";
import {GAME_VERSION} from "../../version";
import {sampleTown} from "./session";
import "./portraits.css";

// Read the three slots once. No campaign, autosave or slot switch is mounted here.
function sources(){
  const saved=SLOTS.flatMap(slot=>{
    const snapshot=inspectSlot(slot);
    if(snapshot.state!=="ok"||!snapshot.town.roster.length)return [];
    return [{slot,roster:snapshot.town.roster,donors:snapshot.town.evenings?.wigs?.donors,label:"Slot "+slot+" · Day "+snapshot.town.day}];
  });
  // Fixed sitters so testers on different devices can compare the same artwork.
  const sitters=[["study7","Esme"],["study15","Ronan"],["study14","Sela"],["study11","Garth"]] as const;
  const roster=sampleTown().roster.slice(0,sitters.length).map((h,i)=>{
    const [id,name]=sitters[i]!;
    return {...h,id,name,identity:undefined};
  });
  return [...saved,{slot:0,roster,donors:undefined,label:"Sample · Dawn patrol"}];
}

const slots=[["weapon","Weapon"],["offhand","Off hand"],["armor","Armour"],["accessory","Accessory"]] as const;
const contexts=[["crew","Crew"],["roster","Roster"],["dialogue","Dialogue"]] as const;

function Equipment({hero}:{hero:Hero}){
  return <dl className="portrait-kit">{slots.map(([slot,label])=>{
    const id=hero.equipment[slot];
    return <div key={slot}><dt>{label}</dt>
      <dd>{id?<><ItemIcon id={id} size={30}/>{ix.item(id).name}</>:"Empty"}</dd>
    </div>;
  })}</dl>;
}

// Keep the insignia outside the cropped artwork, with a text fallback at every size.
function Insignia({hero}:{hero:Hero}){
  const alignment=ix.alignment(hero.alignment);
  return <span className={"creed insignia "+alignment.name.toLowerCase()}>
    <svg aria-hidden="true" width="23" height="26" viewBox="0 0 24 28" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M2 3L12 1L22 3V14Q22 21 12 27Q2 21 2 14Z"/>
      {alignment.position===0?<path d="M12 6V20M8 20H16M5 9H19M8 9L5 15Q8 18 11 15ZM16 9L13 15Q16 18 19 15Z"/>:
        alignment.position>0?<><circle cx="12" cy="13" r="3" fill="currentColor"/>
          <path d="M12 5V9M12 17V21M4 13H8M16 13H20M7 8L9 10M15 16L17 18M7 18L9 16M15 10L17 8"/></>:
          <path fill="currentColor" d="M12 5L14 11L19 13L14 15L12 21L10 15L5 13L10 11Z"/>}
    </svg>{alignment.name}
  </span>;
}

function StudyRow({hero,preview,kit,context}:{hero:Hero;preview:Hero;kit:boolean;context:typeof contexts[number]}){
  const [kind,label]=context;
  return <section className={"portrait-pair "+kind} aria-label={label}>
    <h3>{label}</h3>
    {[hero,preview].map((h,i)=><div className={i?"proposed":"original"} key={i}>
      <span className="spec-label">{i?"Guild frame":"Current"}</span>
      <div className="study-mount">
        <Portrait hero={h} size={kind==="dialogue"?96:48}/>
      </div>
      <strong>{h.name}</strong>
      {i?<Insignia hero={h}/>:<Badge hero={h}/>}
      {!!i&&kit&&<span className="kit-rail">
          <HeroIcon hero={h} size={20}/>
          {kind!=="crew"&&slots.map(([slot])=>{
            const id=h.equipment[slot];
            return id?<ItemIcon key={slot} id={id} size={20}/>:null;
          })}
      </span>}
    </div>)}
  </section>;
}

export default function PortraitStudy(){
  const [books]=useState(sources);
  const [slot,chooseSlot]=useState(activeSlot);
  const book=books.find(b=>b.slot===slot)??books[books.length-1]!;
  const {roster}=book;
  const [selected,select]=useState("");
  const hero=roster.find(h=>h.id===selected)??roster[0]!;
  const [alignment,tryAlignment]=useState("");
  const [kit,showKit]=useState(true);
  const [mono,greyscale]=useState(false);
  const preview={...hero,alignment:alignment||hero.alignment};
  const pick=(id:string)=>{select(id);tryAlignment("")};
  return <BorrowedHair.Provider value={book.donors}>
    <main className="page-town portrait-book">
      <header>
        <div><div className="spec-label">Guild archive · {GAME_VERSION}</div><h1>Portrait studies</h1></div>
        <a className="btn" href={location.pathname}>Return to game</a>
      </header>
      <div className="study-controls">
        <label>Guild <select value={book.slot} onChange={e=>{chooseSlot(Number(e.target.value));pick("")}}>
          {books.map(b=><option key={b.slot} value={b.slot}>{b.label}</option>)}
        </select></label>
        <label>Hero <select value={hero.id} onChange={e=>pick(e.target.value)}>
          {roster.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}
        </select></label>
        <label>Preview alignment <select value={alignment} onChange={e=>tryAlignment(e.target.value)}>
          <option value="">As saved</option>
          {ix.lib.alignments.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
        </select></label>
        <label><input type="checkbox" checked={kit} onChange={e=>showKit(e.target.checked)}/> Equipment</label>
        <label><input type="checkbox" checked={mono} onChange={e=>greyscale(e.target.checked)}/> Greyscale</label>
      </div>
      <p>Read-only · {book.slot?"Saved heroes from this browser.":"Sample heroes. Guilds with a saved roster appear in the list."} Changes apply only to the preview.</p>
      <div className={"study-sheet"+(mono?" monochrome":"")}>
        <aside>
          <div className="spec-label">Guild frame · Enlarged</div>
          <div className="master-frame"><Portrait hero={preview} size={168}/></div>
          <h2>{hero.name}</h2>
          <Insignia hero={preview}/>
          <p>{heroTitle(ix,hero)}</p>
          {kit&&<Equipment hero={hero}/>}
        </aside>
        <div className="study-pairs">{contexts.map(c=>
          <StudyRow key={c[0]} context={c} hero={hero} preview={preview} kit={kit}/>
        )}</div>
      </div>
      <p>Can you recognise the same hero in all three views? Try greyscale and check which alignment you can still identify.</p>
      <Gallery/>
    </main>
  </BorrowedHair.Provider>;
}
