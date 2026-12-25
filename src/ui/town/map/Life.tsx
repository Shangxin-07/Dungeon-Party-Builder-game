import type { TownScene } from "./scene";

// Illustrations are anchored to the existing pit and plot coordinates.
export function PlotSign({name,x,y}:{name:string;x:number;y:number}){
  return <g transform={`translate(${x} ${y})`}>
    <path d="M-54 -10V38M54 -10V38" stroke="#af8152" strokeWidth="5"/>
    <rect x="-100" y="-32" width="200" height="62" rx="10" fill="#241f19" stroke="#ebc47b" strokeWidth="2" strokeDasharray="5 3"/>
    <text textAnchor="middle" y="8" fill="#ffdfa3" fontSize="27" fontWeight="bold">+ {name}</text>
  </g>;
}

export function RoadWagon({x,y}:{x:number;y:number}){
  return <g transform={`translate(${x} ${y})`} aria-label="The guild wagons arrive" role="img">
    <ellipse cy="14" rx="35" ry="8" fill="#14120c"/>
    <path d="M-22 1V-15Q-22 -29 -9 -29H12Q24 -29 24 -15V1Z" fill="#e1c792" stroke="#392919" strokeWidth="3"/>
    <path d="M-11 0V-15Q-11 -28 0 -28M3 0V-15Q3 -28 14 -28" stroke="#996940" fill="none" strokeWidth="3"/>
    <path d="M-27 -4H28L25 9H-25Z" fill="#9a5829" stroke="#382113" strokeWidth="3"/>
    {[-16,16].map(cx=><g key={cx}><circle cx={cx} cy="10" r="9" fill="#251d13" stroke="#c59357" strokeWidth="3"/><circle cx={cx} cy="10" r="3" fill="#d7ae70"/></g>)}
  </g>;
}

function Workers({x,y,count}:{x:number;y:number;count:number}){
  return <g transform={`translate(${x} ${y})`} pointerEvents="none" aria-hidden="true">
    {Array.from({length:Math.min(count,8)},(_,i)=>
      <g key={i} transform={`translate(${(i%4)*12} ${Math.floor(i/4)*17})`}>
        <path d="M-5 6L-4 -2H4L5 6Z" fill="#df9b48" stroke="#251b12" strokeWidth="2"/>
        <circle cy="-5" r="4.5" fill="#ffe2a0" stroke="#302115" strokeWidth="2"/>
      </g>)}
  </g>;
}

export function Shifts({scene,x,y}:{scene:TownScene;x:number;y:number}){
  const stations:Record<string,[number,number]>={
    barricade:[-62,84],lookout:[-11,-87],salvage:[-165,32],seam:[137,32],
  };
  return <>
    {scene.posts.map(p=>{
      const at=stations[p.id];
      return at&&p.working>0?<Workers key={p.id} x={x+at[0]} y={y+at[1]} count={p.working}/>:null;
    })}
    {scene.benches.map(b=>{
      const at=scene.buildings.find(v=>v.def.id===b.id)?.at;
      return at&&<Workers key={b.id} x={at.x-24} y={at.y-6} count={b.count}/>;
    })}
  </>;
}
