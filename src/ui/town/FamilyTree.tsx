import {useState} from "react";
import {branches,familyTree,resemblanceLine} from "../../sim/town/familyTree";
import type {TownState} from "../../sim/town/state";
import {Portrait} from "../art/Portrait";

export function FamilyTree({town,id}:{town:TownState;id:string}){
  const [open,setOpen]=useState(false);
  const [selected,select]=useState(id);
  return <details className="family-tree" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Family tree</summary>
    {open&&<Branches town={town} id={id} selected={selected} select={select}/>}
  </details>;
}

function Branches({town,id,selected,select}:{
  town:TownState;id:string;selected:string;select:(id:string)=>void;
}){
  const {focus,links}=familyTree(town,selected);
  function face(row:typeof focus){
    const {age}=row;
    if(age!==undefined&&age<18&&(!row.portrait.identity||row.portrait.identity.legacy))return null;
    return <Portrait hero={row.portrait} age={age} size={40}/>;
  }
  return <>
    <div className="family-focus">
      {face(focus)}
      <div><strong>{focus.name}</strong>{focus.portrait.identity&&" · "+focus.portrait.identity.sex}
        {focus.age!==undefined&&" · age "+focus.age}{focus.status&&" · "+focus.status}
        {focus.resemblance&&<div>{resemblanceLine(focus.resemblance)}</div>}
      </div>
      {selected!==id&&<button className="btn small" onClick={()=>select(id)}>Back to start</button>}
    </div>
    {!links.length?<p>No family connections recorded yet.</p>:<div className="muted">Choose a name to follow that branch.</div>}
    {branches.map(branch=>{
      const rows=links.filter(row=>row.branch===branch);
      return rows.length>0&&<section key={branch}>
        <strong>{branch}</strong>
        <ul>{rows.map(row=><li key={row.id}>
          {face(row)}
          <div><button className="link" onClick={()=>select(row.id)}>{row.name}</button>
            <div>{row.role}{row.status&&" · "+row.status}</div>
          </div>
        </li>)}</ul>
      </section>;
    })}
  </>;
}
