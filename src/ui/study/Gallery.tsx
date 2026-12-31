import {useState} from "react";
import {identity,type Sex} from "../../sim/identity";
import {Portrait} from "../art/Portrait";
import {ix} from "../game";

export function Gallery(){
  const [open,set]=useState(false),[age,years]=useState(27),[skin,tone]=useState(-1),[gear,equip]=useState("");
  const [backdrop,setBackdrop]=useState("normal");
  return <details onToggle={e=>set(e.currentTarget.open)} className="face-gallery" data-backdrop={backdrop}>
    <summary>Family portrait workshop · 96 faces</summary>
    {open&&<>
      <label>Age {age} <input type="range" min={0} max={90} value={age} onChange={e=>years(+e.target.value)}/></label>{" "}
      <label>Background <select value={backdrop} onChange={e=>setBackdrop(e.target.value)}>
        <option value="normal">Normal</option>
        <option value="lime">Light lime</option>
        <option value="pink">Hypercolour pink</option>
      </select></label>{" "}
      <label>Skin <select value={skin} onChange={e=>tone(+e.target.value)}>
        <option value={-1}>Natural range</option>
        {Array.from({length:12},(_,i)=><option key={i} value={i}>{i+1}</option>)}
      </select></label>{" "}
      <label>Kit <select value={gear} onChange={e=>equip(e.target.value)}>
        <option value="">Uncovered</option>
        {ix.lib.classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select></label>
      {(["female","male"] as Sex[]).map(sex=><section key={sex}>
        <h3>{sex} · 8 thin, 32 standard, 8 wide</h3>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(100px,1fr))",gap:6}}>
          {Array.from({length:48},(_,face)=>{
            const id="gallery-"+sex+face;
            const i=identity(id,sex,sex);
            return <Portrait key={id} age={age} size={96} hero={{id,name:sex+" "+(face+1),classId:gear,
              identity:{...i,face,skin:skin<0?face%12:skin,hair:face%24}}}/>;
          })}
        </div>
      </section>)}
    </>}
  </details>;
}
