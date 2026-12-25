import type { Hero } from "../../sim/hero";
import { describeParty, partyAlignment } from "../../sim/alignment";
import { ix } from "../game";

export function Badge({hero, mini=false}:{hero:Pick<Hero,"alignment">;mini?:boolean}) {
  const {name,position}=ix.alignment(hero.alignment);
  return <span className={"creed "+name.toLowerCase()+(mini?" mini":"")}>
    <span aria-hidden="true">{position===0?"⚖︎":name==="Good"?"☀︎":"✦"}</span>
    <span>{name}</span>
  </span>;
}

export function Mix({heroes,compact=false}:{heroes:readonly Hero[];compact?:boolean}) {
  if (!heroes.length) return null;
  const mood=partyAlignment(ix,heroes);
  return <span className="crew-mix">
    <strong>{mood.alignment?.name??"Divided"} crew</strong>
    {!compact&&ix.lib.alignments.map(a=>{
      const group=heroes.filter(h=>h.alignment===a.id);
      return group.length ? <span key={a.id}>{group.length} <Badge hero={group[0]!}/></span>:null;
    })}
    {(mood.divided||mood.friction)&&<span className={heroes.some(h=>h.morale<ix.lib.morale.low)?"warn":"muted"}>{describeParty(ix,heroes).replace(/^Party alignment: [^.]+\. /,"")}</span>}
  </span>;
}
