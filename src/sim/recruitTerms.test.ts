import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {autoStart,hire,hirePorter,hirePrice,newTown,porterPrice} from "./town";
import {insolvency} from "./town/career";
import {recruitTerms,wordSpreads} from "./town/leadership";
import {opinion} from "./town/loyalty";
import {makeHero,makeRecruit} from "./town/start";

function applicants(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=500;
  const novice=makeRecruit(ix,t,heroNames);
  const veteran=makeHero(ix,t,heroNames,"fighter");
  t.recruits=[novice,veteran];
  return {t,novice,veteran};
}

it("applies the quoted reputation discount once and preserves kit value and trust on reload",()=>{
  const {t,novice,veteran}=applicants();
  const prices=[novice,veteran].map(h=>hirePrice(ix,t,h));
  wordSpreads(t,t.roster[0]!.id,1,"Kept a promise");
  expect(hirePrice(ix,t,novice)).toBe(prices[0]);
  wordSpreads(t,t.roster[0]!.id,1,"Kept another promise");
  const restored=importSave(ix,exportSave(t,new Date(0)));
  for(const [i,h] of restored.recruits.entries()){
    const price=hirePrice(ix,restored,h);
    expect(price).toBe(prices[i]!-2);
    const signed=hire(ix,restored,h.id);
    expect(signed.gold).toBe(restored.gold-price);
    expect(opinion(signed,h.id).score).toBe(1);
    expect(signed.ledger.find(l=>l.kind==="hired")?.amount).toBe(-price);
    expect(signed.roster.at(-1)?.equipment).toEqual(h.equipment);
  }
});

it("charges a premium only to sign a trained hero when word gets around",()=>{
  const {t,novice,veteran}=applicants();
  const base=hirePrice(ix,t,veteran);
  const dice=t.seed;
  wordSpreads(t,t.roster[0]!.id,-2,"Broke a promise");
  expect(hirePrice(ix,t,novice)).toBe(ix.lib.town.hireCost);
  expect(hirePrice(ix,t,veteran)).toBe(base+2);
  expect(t.seed).toBe(dice);
  expect(()=>hire(ix,{...t,gold:base+1},veteran.id)).toThrow(/gold/);
  const signed=hire(ix,{...t,gold:base+2},veteran.id);
  expect(signed.gold).toBe(0);
  expect(opinion(signed,veteran.id).score).toBe(-1);
});

it("leaves free hires, camp recruits, family discounts and porter terms alone",()=>{
  const opening=newTown(ix,heroNames,4);
  opening.leadership={score:8,history:[]};
  expect(hirePrice(ix,opening,opening.recruits[0]!)).toBe(0);
  const {t,novice}=applicants();
  t.leadership={score:8,history:[]};
  expect(hirePrice(ix,{...t,camp:true},novice)).toBe(ix.lib.town.hireCost);
  expect(porterPrice(ix,t)).toBe(ix.lib.town.porters.hireCost);
  expect(hirePorter(ix,t,novice.id).gold).toBe(t.gold-ix.lib.town.porters.hireCost);
  t.evenings={log:[],last:0,recent:[],speakers:[],visitor:{
    hero:novice,until:t.day+2,from:t.roster[0]!.id,name:t.roster[0]!.name,relation:"friend"
  }};
  expect(recruitTerms(t,novice).feeDelta).toBe(0);
  expect(hirePrice(ix,t,novice)).toBe(ix.lib.town.hireCost-20);
});

it("keeps a last affordable hire available before offering emergency volunteers",()=>{
  const {t,novice}=applicants();
  t.leadership={score:10,history:[]};
  t.roster=[];t.party=[];t.stash=[];
  t.gold=ix.lib.town.hireCost-10;
  expect(insolvency(ix,t)).toBeUndefined();
  expect(hire(ix,t,novice.id).gold).toBe(0);
  expect(insolvency(ix,{...t,gold:t.gold-1})?.short).toBe(1);
});
