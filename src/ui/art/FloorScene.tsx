import {useId} from "react";
import {ix} from "../game";
import "./floorScene.css";

// A small landscape at the right of the sign. The centre stays in frame on phones.
const colours:Record<string,string>={
  diggings:"#ffbd61",warrens:"#bfd76e","bone-halls":"#abcaff","flooded-shafts":"#56e2dd",
  "old-delve":"#fda956","keepers-stair":"#d2afff","coal-halls":"#ff976e",
  glimmering:"#5ffada","ember-deeps":"#ff6545",kiln:"#ffcc5d"
};
function Landmark({id}:{id:string}){
  switch(id){
    case "diggings":return <g>
      <path d="M64 91L71 24H80L74 91M158 91L151 24H160L168 91M54 18H171V28H54ZM73 47L96 26H86L73 36M155 48L130 25H140L155 37"/>
      <path d="M104 86L42 112H55L108 86M123 86L166 112H181L128 86"/>
      <path d="M92 64H136L131 80H98Z"/><circle cx="104" cy="83" r="5"/><circle cx="125" cy="83" r="5"/>
      <path d="M87 26V42" stroke="currentColor" strokeWidth="2"/><rect x="83" y="41" width="8" height="11" fill="#ffedaa" stroke="currentColor" strokeWidth="2"/>
    </g>;
    case "warrens":return <g>
      <path d="M20 90Q30 6 73 82Q106 -23 153 72Q183 3 208 91Z"/>
      {[55,100,128,175].map((x,i)=><path key={x} transform={`translate(${x} ${i===1?53:70})`} d="M0 0l5 1 -1 2H1ZM8 1l5 -1 -1 3H9Z" fill="#ffd789"/>)}
      <path d="M42 5L86 28L72 32L104 50L87 32L100 31L65 6Z"/>
    </g>;
    case "bone-halls":return <g>
      {[38,91,144].map(x=><path key={x} transform={`translate(${x})`} fillRule="evenodd" d="M0 95V8H54V95H44V51Q27 15 10 51V95ZM3 21a6 6 0 1 0 12 0a6 6 0 1 0 -12 0Z"/>)}
      {[67,117,169].map(x=><path key={x} transform={`translate(${x})`} d="M-12 93V69L0 57L12 69V93Z"/>)}
    </g>;
    case "flooded-shafts":return <g>
      <path d="M39 94L74 27L83 29L51 94M53 26L172 42L168 51L52 34M156 45L183 89H172L145 45"/>
      <path d="M0 74Q40 68 110 74T230 74V110H0" fill="#113e50"/>
      <path d="M32 77H135M151 80H194M70 83H116M103 88H156M89 94H112" stroke="#70dace" strokeWidth="2"/>
    </g>;
    case "keepers-stair":return <path d="M36 98V84H56V74H76V64H96V54H116V44H136V34H156V24H190V100Z"/>;
    case "coal-halls":return <path d="M30 95L51 63L79 75L95 47L130 69L163 41L198 94ZM69 44V12H80V43L74 53ZM145 22V5H155V22L150 32Z"/>;
    case "glimmering":return <g>{[46,78,118,147,180].map((x,i)=><path key={x} transform={`translate(${x} 92) rotate(${i*16-32}) scale(${i===2?1:.68})`} d="M-12 0V-54L0 -76L12 -54V0ZM0 -64L7 -51L2 -12Z" fillRule="evenodd"/>)}</g>;
    case "ember-deeps":return <path d="M20 95L50 30L85 72L97 48L110 74L120 95ZM135 95L125 64L139 68L162 21L205 92ZM104 41L111 19L115 45Z"/>;
    case "kiln":return <path fillRule="evenodd" d="M43 94V49L85 22V8H143V22L187 49V94ZM77 87H155V68Q116 16 77 68ZM65 53H74V45H65ZM158 53H167V45H158Z"/>;
    default:return <path fillRule="evenodd" d="M46 94V32L116 10L186 32V94ZM88 92H144V48L116 34L88 48ZM109 23L116 17L123 23L116 29Z"/>;
  }
}

export function FloorScene({depth,caption}:{depth:number;caption?:string}){
  const floor=ix.floor(depth), glow=useId();
  return <div className="floor-scene">
    <svg viewBox="0 0 230 110" aria-hidden="true" focusable="false">
      <defs><radialGradient id={glow}><stop stopColor={colours[floor.id]??"#e9c996"}/><stop offset="1" stopColor="#101b29"/></radialGradient></defs>
      <rect width="230" height="110" fill={`url(#${glow})`}/>
      <path fill="#101b29" opacity=".42" d="M0 48L33 36L67 76L92 57L115 83L151 58L179 67L207 22L230 52V110H0Z"/>
      <g fill="#0d1722" color="#0d1722"><Landmark id={floor.id}/></g>
      <path fill="#101b29" d="M0 0H230V110H190L162 97L196 83L190 64L208 30L185 33L167 9L121 0L72 12L32 53L56 83L24 106L0 110Z"/>
    </svg>
    <div><small>{caption&&caption+" · "}Floor {depth}</small><strong>{floor.name}</strong></div>
  </div>;
}
