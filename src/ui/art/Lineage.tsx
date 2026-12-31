import {memo} from "react";
import type {Identity} from "../../sim/identity";

// A 96px drawing grid shares the existing kit's eye, nose and collar anchors.
// Ramp stops are applied only to skin, never to cloth, sclera or equipment.
export const skinTones=["ffdfc8","f4d0b0","eec09a","e7ad85","da9c77","ca905e","b87a50","a76c4b","945839","79462f","603627","492a24"];
export const irises=["#553522","#82512e","#ba8535","#667542","#3f756c","#537f9c","#7d8790","#322321"];
function ramp(hex:string){
  return [-.73,-.48,-.32,-.16,0,.16,.34].map(k=>"#"+hex.match(/../g)!.map(channel=>{
    const v=parseInt(channel,16);
    return Math.round(v+(k<0?v:255-v)*k).toString(16).padStart(2,"0");
  }).join(""));
}
const colours=skinTones.map(ramp);
export const stage=(age:number,bias:number)=>age<5?0:age<10?1:age<15?2:age<20?3:
  Math.min(10,Math.max(4,Math.floor((age+bias)/10)+2));

function faceWidth(face:number){return face<8?-2:face>=40?2:0;}

export function jawShape(p:Pick<Identity,"face"|"sex">,age:number){
  const width=faceWidth(p.face),soft=p.sex==="female";
  const bone=p.face<8?1:p.face>=40?4:Math.floor((p.face-8)/8)+1;
  // Ease out of the shared childhood shape before the adult features switch on.
  // Keep a little cheek below the ears even on the narrowest heads.
  const maturity=Math.min(1,Math.max(0,(age-10)/12));
  const adultJaw=width<0?(soft?16:17):15+bone+width+(soft?0:2);
  const adultChin=width<0?(soft?5:6):5+bone+(soft?-1:1);
  const jaw=19+(adultJaw-19)*maturity;
  const chin=age<5?3:age<10?4:5+(adultChin-5)*maturity;
  return {jaw,chin};
}

export const Head=memo(function Head({person:p,age}:{person:Identity;age:number}){
  const [ink,deep,shade,mid,skin,light,shine]=colours[p.skin]!;
  const step=stage(age,p.ageing),young=step<4,soft=p.sex==="female";
  const width=faceWidth(p.face);
  const type=p.face%8;
  const {jaw,chin}=jawShape(p,age);
  const bottom=young?[64,66,68,70][step]!:71+(step>=8?2:0);
  const brow=young?0:type%4-1,spread=10+(type%3),nose=young?3:4+type%3;
  const lip=soft?6+type%3:7+type%3;
  const eyesY=young?[41,40,38,37][step]!:width===2?35:37;
  const eyeSize=step<2?1.24:step===2?1.13:soft?1.04:1;
  const w=24+width;
  return <svg className="face-part" data-layer="heads" data-face={p.sex+p.face} data-age={step}
    aria-hidden="true" viewBox="0 0 96 96" width="100%" height="100%" shapeRendering="crispEdges">
    <path fill="#211721" d="M0 96V86L27 74H69L96 86V96Z"/>
    <path fill="#544136" d="M1 96V87L29 75H67L95 87V96Z"/>
    <path fill="#362824" d="M8 96L14 85L15 96H30L22 79L29 76L48 90L67 76L74 79L66 96Z"/>
    <path fill={shade} stroke={ink} strokeWidth="2" d="M32 52H64L66 75L54 85L49 96H47L41 85L30 75Z"/>
    <path fill={mid} d="M33 66L46 78L61 70L53 83H42L32 75Z"/>
    <path fill={deep} d="M32 59H64L63 71L46 79L32 70Z"/>
    {step<2&&<>
      <path fill="#22252b" d="M4 96V89L19 78L30 64H66L77 78L92 89V96Z"/>
      <path fill="#426166" d="M8 96L19 80L30 69L53 81L68 68L87 90L90 96Z"/>
      <path fill="#264349" d="M26 96L64 72L74 76L44 96ZM67 96L76 85L84 96Z"/>
      <path fill="#bf9351" d="M48 83L52 87L48 91L44 87Z"/>
    </>}
    <g transform={young?"translate(48 6) scale(.94 .94) translate(-48 0)":undefined}>
      {[1,-1].map(sign=><g key={sign} transform={sign===1?"":"translate(96 0) scale(-1 1)"}>
        <path fill={mid} stroke={ink} strokeWidth="1.5" d={`M${48-w} 39l-4 -3h-3v9l4 7h5Z`}/>
        <path fill={deep} d={`M${44-w} 40h3v8l-3 -4h2Z`}/>
      </g>)}
      <path stroke={ink} strokeWidth="2" fill={shade} d={`M48 6 Q${48+w} 5 ${48+w} 28 L${47+w} 48
        ${step<2?"Q72 68 48 68Q24 68 "+(49-w)+" 48":`L${48+jaw} 59 Q${50+chin} ${bottom} ${46+chin} ${bottom}H${50-chin} Q${46-chin} ${bottom} ${48-jaw} 59 L${49-w} 48`} Q${44-w} 5 48 6Z`}/>
      <path fill={skin} d={`M48 7 Q${45+w} 7 ${45+w} 28 L${44+w} 48 L${46+jaw} 58 Q${48+chin} ${bottom-2} ${44+chin} ${bottom-2}
        H${51-chin} Q${47-chin} ${bottom-2} ${50-jaw} 58 L${50-w} 47 Q${46-w} 7 48 7Z`}/>
      {step<2&&<path fill={skin} d="M27 42Q25 66 48 66Q69 66 68 42Z"/>}
      <path fill={light} d="M30 27L34 16L42 11H53L61 15L49 15L40 19L37 27ZM29 41L36 43L39 47L33 48ZM45 63H52L49 66H44Z"/>
      {step>=2&&<path fill={mid} d={`M${45+w} 24L${46+w} 46L${46+jaw} 57L55 65L61 51L57 47L66 42L63 34ZM30 48L37 52L39 58L33 55Z`}/>}
      {[1,-1].map(sign=><g key={sign} transform={`translate(${48+sign*spread} ${eyesY}) scale(${-sign*eyeSize} ${eyeSize})`}>
        <path fill={mid} d={`M-8 -4L-3 -7L6 ${brow-4}L8 3L4 5L-4 4Z`}/>
        <path fill={deep} d="M-6 -1L-3 -3H4L7 0L3 2H-4Z"/>
        <path fill="#eee3ca" d="M-5 0L-2 -2H3L5 1L2 2H-3Z"/>
        <rect x="-2" y="-2" width="5" height="5" fill={irises[p.eyes]}/>
        <path fill="#211517" d="M-1 -2H2V2H-1ZM-6 0L-3 -3H3L6 0L2 -1H-3Z"/>
        <rect x="-1" y="-1" width="1.5" height="1.5" fill="white"/>
        <path fill="#352222" d={young?"M-6 -5Q0 -10 5 -5L4 -4Q0 -7 -6 -4Z":`M-8 -5L-4 ${-8-brow}L6 ${brow-6}V${brow-(soft?4:3)}L-4 ${-6-brow}Z`}/>
        {soft&&<path fill="#422421" d="M-7 -3L-3 -2L-5 0Z"/>}
        {step>=5&&<path stroke={shade} fill="none" d="M-6 4L-2 5H2M-7 1L-10 3"/>}
        {step>=7&&<path stroke={shade} fill="none" d="M-7 -1H-10M-8 4L-10 6M-4 7H2L5 5"/>}
        {step>=9&&<path fill={shade} d="M-7 7h2v2h-2ZM-4 10h1v1h-1ZM5 -12h2v1h-2Z"/>}
      </g>)}
      <g transform={`translate(48 ${young?51:width===2?49:51})`}>
        <path fill={mid} d={`M2 -12L${nose} -2L2 2H-3L-5 0H1Z`}/>
        <path fill={deep} d={`M-${nose} 0l1 -2l3 2ZM${nose} 0l-1 -2l-3 2Z`}/>
        <path fill={shine} d="M-2 -9H0V-3H-2ZM-3 -3H0V-2H-3Z"/>
        {step>=2&&<path fill={soft?"#974f49":shade} d={`M-${lip} 7L-2 5L0 6L2 5L${lip} 7L3 10H-3Z`}/>}
        <path fill={ink} d={young?"M-5 5Q0 8 5 5L3 7H-3Z":`M-${lip} ${type%2?6:7}L-2 7H2L${lip} ${brow+7}L3 8H-4Z`}/>
        <path fill={light} d="M-3 9H2V10H-3Z"/>
        {step>=6&&<path fill="none" stroke={shade} d="M-6 0L-10 5V9M6 0L10 5V9"/>}
        {step>=8&&<path fill="none" stroke={deep} d="M-8 8L-6 12M8 8L6 12M-4 13H3"/>}
      </g>
      {step>=6&&<path fill="none" stroke={mid} d="M36 23L46 24L59 23M40 20L50 21L56 20"/>}
      {step>=8&&<path fill="none" stroke={shade} d="M36 26L48 27L60 26M46 28L47 33M51 28L50 33M32 48L35 50"/>}
      {step>=10&&<path fill="none" stroke={deep} d="M35 19L46 18H58M31 45L34 47M65 45L62 47M35 56L38 61M61 56L58 61"/>}
    </g>
  </svg>;
});

// Eight original cuts, each also available with a swept forelock or fringe.
export function Fringe({style,tint}:{style:number;tint:string}){
  return <svg className="face-part" data-layer="fringe" aria-hidden="true" viewBox="0 0 96 96"
    width="100%" height="100%" style={{filter:tint}} shapeRendering="crispEdges">
    <path stroke="#241414" fill="#864e2c" d={style<16?
      "M27 20Q39 2 63 12Q57 14 55 18L43 28L46 21L35 30L39 20L29 28Z":
      "M26 27L29 16L36 10H60L68 19L69 28L59 25L56 18L55 25H45L42 21L41 26Z"}/>
    <path stroke="#b37342" fill="none" strokeWidth="2" d={style<16?"M32 20L42 13L54 12M41 20L50 15":"M32 23L36 15M39 22L42 14M62 22L58 14"}/>
  </svg>;
}

// Follow the juvenile skull, keeping the adult cut and fringe in the saved identity.
export function ChildHair({face,age,tint}:{face:number;age:number;tint:string}){
  const grow=Math.max(0,age-6);
  const scale=(24+faceWidth(face))/24;
  return <svg className="face-part" data-layer="hair" data-cut={grow?"growing":"crop"}
    aria-hidden="true" viewBox="0 0 96 96" width="100%" height="100%" style={{filter:tint}} shapeRendering="crispEdges">
    <g transform={`translate(48 6) scale(${.94*scale} .94) translate(-48 0)`}>
      <path fill="#55311f" stroke="#241414" strokeWidth="2" strokeLinejoin="round"
        d={`M23 ${34+grow*3}L21 22L25 14L23 15L30 8L40 5L38 3L50 4L56 2L55 5L66 9L73 18L75 27L72 ${35+grow*3}
            L68 31L65 22L62 25L54 18L55 23L48 20L37 ${24+grow*2}L39 20L30 25L27 31L26 ${37+grow*3}Z`}/>
      <path fill="#864e2c" d={`M23 23L29 13L38 8L50 6L59 8L68 15L71 24L64 17L63 21L53 15L51 20L48 17L40 ${21+grow*2}L42 16L31 22L33 17L25 26Z`}/>
      <path fill="#bd8049" d="M30 15L36 10L46 8L40 11L38 14L38 11ZM42 15L48 9L55 9L49 11L46 15ZM57 10L63 13L65 17L60 13Z"/>
      <path fill="#392018" d="M24 30L28 23L26 32ZM65 19L70 24L71 31L68 25Z"/>
    </g>
  </svg>;
}

// The waved sprite is open behind both temples. Fill beneath the locks
// on the smaller juvenile skull and the narrow adult frame only.
export function Hairline({face,age,tint}:{face:number;age:number;tint:string}){
  const w=faceWidth(face);
  const y=age<20?2:0;
  return <svg className="face-part" data-layer="roots" aria-hidden="true" viewBox="0 0 96 96"
    width="100%" height="100%" style={{filter:tint}} shapeRendering="crispEdges">
    <g transform={`translate(48 ${y}) scale(${1+w/48} 1) translate(-48 0)`}>
      <path fill="#54301e" d="M22 37L23 17L31 6L43 5L48 9L57 5L67 8L74 21L74 38L69 39L67 24Q62 13 51 14H42Q29 14 27 27L26 39Z"/>
      <path fill="#784326" d="M24 23L28 13L36 9L44 12L35 13L30 16ZM55 11L63 9L70 17L72 27L67 18Z"/>
    </g>
  </svg>;
}
