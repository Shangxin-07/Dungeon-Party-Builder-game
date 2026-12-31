import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {it,expect} from "vitest";
import {identity,fitHead} from "../../sim/identity";
import {Head,jawShape,stage} from "./Lineage";
import {Portrait,portraitAt} from "./Portrait";
import {portraitLayers,portraitFit} from "./portraitFit";

const base={...identity("one","Ada"),ageing:0};
const sitter={id:"one",name:"Ada",identity:base,classId:""};
const draw=(age:number,person=base)=>renderToStaticMarkup(createElement(Head,{person,age}))
  .replace(/ data-(face|age)="[^"]*"/g,"");

it("draws 96 distinct adult heads at one palette and fits every kit cell on three frames",()=>{
  const heads=new Set<string>();
  for(const sex of ["male","female"] as const){
    const counts=[0,0,0];
    for(let face=0;face<48;face++){
      const person={...base,face,sex};
      heads.add(draw(25,person));
      const frame=fitHead(face);
      const index=[4,0,1].indexOf(frame);
      counts[index]=counts[index]!+1;
      for(let hat=0;hat<16;hat++){
        const layers=portraitLayers({head:frame,hat,hair:hat%8,injury:hat%8,extra:hat%8,beard:hat%8});
        for(const p of layers){
          const f=portraitFit(p.layer,p.cell,frame,p.shoulders);
          if(![f.x,f.y,f.width,f.height].every(Number.isFinite))throw Error("Missing kit anchor");
        }
      }
    }
    expect(counts).toEqual([8,32,8]);
  }
  expect(heads.size).toBe(96);
});

it("draws every age band without changing identity and keeps female and child faces unbearded",()=>{
  const ages=[1,7,12,17,24,35,45,55,65,75,85];
  expect(ages.map(n=>stage(n,0))).toEqual(ages.map((_,i)=>i));
  expect(new Set(ages.map(age=>draw(age))).size).toBe(11);
  expect(stage(38,5)).toBeGreaterThan(stage(38,-5));
  for(const age of ages)expect(portraitAt(sitter,age).beard).toBeUndefined();
  expect(portraitAt({...sitter,identity:{...base,sex:"male"}},8).beard).toBeUndefined();
  expect(portraitAt(sitter,1).hair).toBeUndefined();
});

it("varies skin, irises, haircuts and tints independently",()=>{
  for(const [k,n] of [["skin",12],["eyes",8],["hair",24],["dye",12]] as const){
    const variations=Array.from({length:n},(_,i)=>{
      const hero={...sitter,identity:{...base,[k]:i}};
      return renderToStaticMarkup(createElement(Portrait,{hero,age:24}));
    });
    expect(new Set(variations).size).toBe(n);
  }
});

it("grows the jaw and chin gradually through the adult portrait switch",()=>{
  for(const sex of ["female","male"] as const)for(let face=0;face<48;face++){
    const shape=(age:number)=>jawShape({sex,face},age);
    let previous=shape(10);
    for(let age=11;age<=22;age++){
      const next=shape(age);
      expect(Math.abs(next.jaw-previous.jaw)).toBeLessThan(.5);
      expect(Math.abs(next.chin-previous.chin)).toBeLessThan(.5);
      previous=next;
    }
    expect(shape(30)).toEqual(previous);
  }
});

it("keeps one tinted childhood crop before growing into the saved cut",()=>{
  const render=(age:number,hair:number,dye=0,legacy=false)=>{
    const hero={...sitter,identity:{...base,hair,dye,legacy}};
    return renderToStaticMarkup(createElement(Portrait,{hero,age}));
  };
  expect(render(1,23)).not.toContain('data-layer="hair"');
  for(const age of [2,3,6,7,8]){
    const html=render(age,0);
    expect(html).toContain(age<7?'data-cut="crop"':'data-cut="growing"');
    expect(html).not.toContain('data-layer="fringe"');
    expect(render(age,23)).toEqual(html);
    expect(render(age,23,1)).not.toEqual(html);
  }
  expect(render(7,23)).not.toEqual(render(8,23));
  expect(render(9,23)).not.toContain('data-cut=');
  expect(render(9,23)).toContain('data-layer="fringe"');
  expect(render(9,0)).not.toEqual(render(9,23));
  expect(render(3,23,0,true)).not.toContain('data-cut=');
});

it("fills the open temples of the waved cut only where the skull leaves a gap",()=>{
  const roots=(face:number,age:number,hair=7)=>renderToStaticMarkup(createElement(Portrait,{
    hero:{...sitter,identity:{...base,face,hair}},age
  })).includes('data-layer="roots"');
  expect(roots(7,27)).toBe(true);
  expect(roots(15,27)).toBe(false);
  expect(roots(47,19,23)).toBe(true);
  expect(roots(7,8)).toBe(false);
  expect(roots(7,19,6)).toBe(false);
});
