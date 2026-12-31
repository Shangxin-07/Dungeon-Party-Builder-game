import {Head,Fringe,ChildHair,Hairline} from "./Lineage";
import {fitHead} from "../../sim/identity";
import {createContext,useContext,Fragment} from "react";
/**
 * Hero portraits (M8.06, DESIGN.md §19.5): a face stacked from Mike's layers
 * (head, hair, beard, a scar or two, class headgear, injuries), every choice
 * hashed from the hero's id and name, so a hero always looks the same and the
 * save never changes. Hair and beard share a colour; risen heroes keep their
 * face, gone pale and grey-green. The frame takes the colour of the hero's
 * alignment (`frame` on the alignment's content).
 */
import type { Hero } from "../../sim/hero";
import { mainClass } from "../../sim/levels";
import { portraitPicker } from "../../sim/portrait";
import { ix } from "../game";
import { portraitFit, portraitLayers } from "./portraitFit";
import beards from "./faces/beards.png?inline";
import extras from "./faces/extras.png?inline";
import hair from "./faces/hair.png?inline";
import hats from "./faces/hats.png?inline";
import heads from "./faces/heads.png?inline";
import injuries from "./faces/injuries.png?inline";

const LAYERS = { heads, hair, beards, extras, injuries, hats };
type Layer = keyof typeof LAYERS;
const ROWS: Record<Layer, number> = {
  heads: 2,
  hair: 2,
  beards: 2,
  extras: 2,
  injuries: 2,
  hats: 4,
};

/** Hair colours, as CSS filters over the mid-brown the parts are drawn in. */
export const HAIR = {
  brown: "none",
  black: "brightness(0.45) saturate(0.6)",
  blond: "sepia(0.5) saturate(1.6) brightness(1.45)",
  red: "hue-rotate(-18deg) saturate(1.9) brightness(1.05)",
  grey: "grayscale(1) brightness(1.35)",
  chestnut:"hue-rotate(-10deg) saturate(1.4) brightness(.83)",
  flax:"sepia(.8) saturate(.9) brightness(1.8)",
  sienna:"saturate(1.8) brightness(.74)",
  ash:"grayscale(.72) brightness(1.25)",
  copper:"saturate(2.1) brightness(1.25)",
  umber:"brightness(.62) saturate(.8)",
  raven:"brightness(.35) hue-rotate(205deg)",
} as const;

export interface Face {
  head: number;
  hair?: number;
  childCut?: boolean;
  beard?: number;
  extra?: number;
  hat?: number;
  injury?: number;
  colour: keyof typeof HAIR;
  risen: boolean;
}

/** Who a portrait is of: a hero, or what the memorial remembers of one. */
export type Sitter = Pick<Hero, "id" | "name" | "classId"> &
  Partial<Pick<Hero, "identity" | "portraitVariant" | "classes" | "porter" | "injuries" | "alignment">>;

/** Everything about a hero's face, worked out from who they are. Pure. */
export function faceOf(hero: Sitter, risen = false): Face {
  // Risen heroes are named "Bram, Risen": hash the name they were born with.
  const pick = portraitPicker(hero);
  const head = pick("head", 8);
  const colours = Object.keys(HAIR).slice(0,5) as (keyof typeof HAIR)[];
  // Older-looking heads (2) go grey more often.
  const colour = head === 2 && pick("grey", 2) ? "grey" : colours[pick("colour", colours.length)]!;
  const bald = pick("bald", 9) === 0;
  const bearded = pick("bearded", 2) === 0;
  const marked = pick("marked", 3) === 0;
  const face: Face = { head, colour, risen };
  if (!bald) face.hair = pick("hair", 8);
  if (bearded) face.beard = pick("beard", 8);
  if (marked) face.extra = pick("extra", 8);
  const cls = hero.porter
    ? undefined
    : ix.lib.classes.find((c) => c.id === (hero.classes ? mainClass(hero as Hero) : hero.classId));
  if (hero.porter) face.hat = 14;
  else if (cls?.hats?.length) face.hat = cls.hats[pick("hat", cls.hats.length)];
  if (hero.injuries?.length) face.injury = pick(`hurt:${hero.injuries[0]!.id}`, 8);
  return face;
}

// Older saves and historical study sitters keep the original eight heads.
export function portraitAt(hero:Sitter,age:number,risen=false){
  const f=faceOf(hero,risen);
  const p=hero.identity;
  if(!p||p.legacy)return f;
  f.head=fitHead(p.face);
  f.colour=(Object.keys(HAIR) as Face["colour"][])[p.dye]!;
  f.hair=p.hair%8;
  if(age>=2&&age<9)f.childCut=true;
  if(age<18||p.sex==="female")delete f.beard;
  if(age<15){delete f.extra;delete f.hat;}
  if(age<2)delete f.hair;
  return f;
}

/** A guild clerk keeps the same face when the camp becomes a guild. */
export function AdvisorPortrait({ seed, name }: { seed: number; name: string }) {
  const head = [2, 7, 1, 3][seed >>> 0 & 3]!;
  const broad=head===1||head===5;
  return <span className="portrait clerk" role="img" aria-label={name + "’s portrait"}>
    <Part layer="heads" cell={head} head={head} />
    <Part layer="hair" cell={head === 7 ? 2 : 0} head={head} filter={head === 2 ? HAIR.grey : HAIR.black} />
    <svg viewBox="0 0 96 96" aria-hidden="true" shapeRendering="crispEdges">
      <g stroke="#1b1212" strokeWidth="2" strokeLinejoin="round">
        <path transform={broad?"translate(-6 5) scale(1.125 0.95)":undefined} fill="#174044" d="M0 87L24 74 31 71 48 84 65 71 72 74 96 87V96H0Z"/>
        <g transform={broad?"translate(-4 -1) scale(1.083 0.96)":undefined}>
        <path fill="#28706b" d="M8 17L19 7 37 1H65L79 8 84 18 73 22H19Z"/>
        <path fill="#459086" stroke="none" d="M14 15L28 6 47 4 32 11 27 17Z"/>
        <path fill="#163236" d="M18 19L48 14 77 18 76 29 48 24 20 29Z"/>
        <path fill="#ead4a0" d="M68 21L76 7 92 1 88 10 83 11 84 14Z"/>
        <path fill="none" stroke="#d8a34b" d="M20 24L48 19 75 23"/>
        <path fill="#f6c063" d="M48 12L55 19 48 26 41 19Z"/>
        <path fill="#236764" stroke="none" d="M48 16L51 19 48 22 45 19Z"/>
        </g>
        <path fill="none" stroke="#d8a34b" d={broad?"M18 79L48 93 78 79":"M23 76L48 91 73 76"}/>
        <path fill="#f6c063" d="M48 84L55 91 48 98 41 91Z"/>
      </g>
      <g transform={broad?"translate(-4 -4) scale(1.083 1)": "translate(0 " + (head === 2 ? 2 : 0) + ")"}>
        {["#301c13", "#f4c977"].map((stroke,i) => <g key={stroke} stroke={stroke} strokeWidth={i ? 1 : 3} fill="none">
          <path d="M19 35L28 38M44 38Q48 35 52 38M68 38L76 35"/>
          <circle cx="36" cy="39" r="8"/><circle cx="60" cy="39" r="8"/>
        </g>)}
      </g>
    </svg>
  </span>;
}

function Part({ layer, cell, head, filter, shoulders }: {
  layer: Layer;
  cell: number;
  head: number;
  filter?: string;
  shoulders?: boolean;
}) {
  const { x, y, width, height, clipPath } = portraitFit(layer, cell, head, shoulders);
  const percent = (px: number) => (px * 100) / 96 + "%";
  // Percentages use the frame's inner box, including at small token sizes.
  return (
    <span
      className="face-part"
      data-layer={layer}
      style={{
        clipPath, left: percent(x), top: percent(y), width: percent(width), height: percent(height),
        backgroundImage: "url(" + LAYERS[layer] + ")",
        backgroundSize: "400% " + ROWS[layer] * 100 + "%",
        backgroundPosition: (cell % 4) * 100 / 3 + "% " + Math.floor(cell / 4) * 100 / (ROWS[layer] - 1) + "%",
        filter: filter && filter !== "none" ? filter : undefined,
      }}
    />
  );
}

export const BorrowedHair=createContext<Record<string,{id:string;name:string}>|undefined>(undefined);

// Only living roster and retired objects receive a tint. Replay and memorial
// snapshots with the same ID keep their recorded appearance.
export const PortraitYears=createContext<ReadonlyMap<Sitter,{age:number;silver:number}|undefined>|undefined>(undefined);
export function silverTint(colour:Face["colour"],silver:number){
  if(!silver||colour==="grey")return HAIR[colour];
  const original=colour==="brown"?"":HAIR[colour]+" ";
  return original+"grayscale("+silver+") contrast("+(1-silver*.45)+") brightness("+(1+silver*.4)+")";
}

export const SheetAccess=createContext<{ids:Set<string>;open:(id:string)=>void}|null>(null);

export function Portrait({
  hero,
  age,
  size = 48,
  risen = false,
  className = "",
}: {
  hero: Sitter;
  age?:number;
  size?: number;
  risen?: boolean;
  className?: string;
}) {
  const life=useContext(PortraitYears)?.get(hero);
  const years=age??life?.age??25;
  const person=hero.identity?.legacy?undefined:hero.identity;
  const f = portraitAt(hero,years, risen || /, Risen$/.test(hero.name));
  const access=useContext(SheetAccess);
  const link=access?.ids.has(hero.id)?access:undefined;
  const donors=useContext(BorrowedHair);
  const donor=!f.risen && donors?.[hero.id];
  const borrowed=donor?portraitAt({...donor,classId:hero.classId},25):undefined;
  if(borrowed){
    f.hair=borrowed.hair;
    delete f.hat;
  }
  const silver=life?.silver??(person?Math.min(1,Math.max(0,(years+person.ageing-38)/20)):0);
  const tint=silverTint(f.colour,f.risen?0:silver);
  const frame = hero.alignment ? ix.lib.alignments.find((a) => a.id === hero.alignment) : undefined;
  return (
    <span
      className={`portrait${f.risen ? " risen" : ""} ${className}`}
      style={{ width: size, height: size, borderColor: frame?.frame }}
      role={link?"button":"img"}
      tabIndex={link?0:undefined}
      aria-haspopup={link?"dialog":undefined}
      onClick={link?e=>{e.stopPropagation();e.currentTarget.focus({preventScroll:true});link.open(hero.id)}:undefined}
      onKeyDown={link?e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();link.open(hero.id)}}:undefined}
      aria-label={`${hero.name}'s portrait${frame ? `, ${frame.name}` : ""}`}
      title={donor ? hero.name+" has "+donor.name+"’s hair" : frame ? `${hero.name} (${frame.name})` : undefined}
    >
      {portraitLayers(f).map(({ layer, cell, shoulders }) => person&&layer==="heads"
        ? <Head key={layer} person={person} age={years}/> : person&&layer==="hair"&&!borrowed&&f.childCut
        ? <ChildHair key={layer} face={person.face} age={years} tint={tint}/> : (
        <Fragment key={shoulders?"shoulders":layer}>
        {layer==="hair"&&cell===7&&person&&(years<20||person.face<8)&&
          <Hairline face={person.face} age={years} tint={borrowed?HAIR[borrowed.colour]:tint}/>}
        <Part key={shoulders ? "shoulders" : layer} shoulders={shoulders} layer={layer} cell={cell} head={f.head}
          filter={layer==="hair" && borrowed ? HAIR[borrowed.colour] : layer === "hair" || layer === "beards" ? tint : undefined} />
        {layer==="hair"&&!borrowed&&person&&person.hair>=8&&<Fringe style={person.hair} tint={tint}/>}
        </Fragment>
      ))}
    </span>
  );
}
