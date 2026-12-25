import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {expect,it} from "vitest";
import {heroNames} from "../../content";
import {autoStart,newTown} from "../../sim/town";
import {tieBetween} from "../../sim/ties";
import {ix} from "../game";
import {Bonds,companionsFor,together} from "./Companions";
import {relatedMemorials} from "./History";

it("shows the childhood tie before a shared expedition and accounts for the current morale cap",()=>{
  const town=autoStart(ix,newTown(ix,heroNames,5));
  const h=town.roster[0]!,peer=town.roster[1]!;
  Object.assign(h,{name:"Iolo",surname:"Slate",backstory:"grave-digger",morale:70});
  Object.assign(peer,{name:"Pell",surname:"Reed",backstory:"grave-digger"});
  for(let i=0;i<50&&tieBetween(ix,h,peer)?.tie.id!=="camp-kids";i++)peer.id="pell-"+i;
  expect(companionsFor(town,h).find(p=>p.id===peer.id)?.tie?.tie.id).toBe("camp-kids");
  const html=renderToStaticMarkup(createElement(Bonds,{town,h}));
  expect(html).toContain("childhood friend");
  expect(html).toContain("+1 initiative each");
  expect(html).toContain("+2 morale on return");
  h.morale=99;
  const before=structuredClone(h);
  expect(together(town,h,peer)).toContain("+1 morale on return (+2 base)");
  expect(h).toEqual(before);
});

it("keeps unrelated namesakes out of survivor and heir histories",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,5));
  const survivor=t.roster[0]!,heir=t.roster[1]!,fallen=t.roster.pop()!;
  const record=t.records[fallen.id]!;
  const m={heroId:fallen.id,name:fallen.name,classId:fallen.classId,day:1,floor:1,fate:"dead" as const,record};
  t.memorial.push(m,{...m,heroId:undefined},{...m,heroId:"namesake"});
  t.companions.bonds[survivor.id]=[{id:fallen.id,name:fallen.name,returns:1,rescues:0,last:1,floor:1}];
  heir.roots={sponsor:fallen.id,name:fallen.name,relation:"daughter",origin:"camp",memory:"The lamp."};
  expect(relatedMemorials(t,survivor)).toEqual([m]);
  expect(relatedMemorials(t,heir)).toEqual([m]);
});
