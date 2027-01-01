import type {DamageType,Row} from "../../content/types";
import {formations} from "../crewTactics";
import type {CombatOptions,Fighter} from "./types";

interface Move {
  name:string;
  spendsTurn?:boolean;
  repelsEscort?:boolean;
  row:Row|"both";
  type:DamageType;
  damage:number;
  counter:keyof typeof formations;
}

// A warning gives the crew one full round to kill the source. The second
// strike tests the formation again, including anyone brought back to their feet.
export const bossMoves:Partial<Record<string,Move>>={
  "the-tender":{name:"White-hot embers",row:"both",type:"fire",damage:22,counter:"loose"},
  "last-warden":{name:"Falling lintel",row:"front",type:"crushing",damage:18,counter:"line"},
  "cinder-mother":{name:"Cinder brood",row:"back",type:"fire",damage:14,counter:"loose"},
  "old-bellows":{name:"Furnace blast",row:"front",type:"fire",damage:20,counter:"line"},
  "last-lamplighter":{name:"Bursting lamps",row:"back",type:"fire",damage:16,counter:"loose"},
  "ember-moth":{name:"Scalding scales",row:"both",type:"fire",damage:12,counter:"loose"},
  "banked-fire":{name:"Breaking the grate",spendsTurn:true,repelsEscort:true,row:"both",type:"fire",damage:16,counter:"line"},
  "facet-king":{name:"Shattered crown",row:"both",type:"piercing",damage:16,counter:"loose"},
  lightdrinker:{name:"Cold eclipse",row:"back",type:"cold",damage:18,counter:"loose"},
  "sleeper-in-glass":{name:"Splitting prism",row:"front",type:"piercing",damage:22,counter:"line"},
};

export function moveHint(move:Move){
  const target=move.row==="both"?"both rows":move.row+" row";
  const need=move.counter==="line"?"two standing in front":"both rows standing";
  return move.name+" · rounds 2 and 5 · "+move.damage+" "+move.type+" damage to "+target+
    " before resistance. "+formations[move.counter]+" with "+need+" halves it." +
    (move.repelsEscort?" A held line also drives the escort back for that round.":"")+" Defeat the source to stop it.";
}

export function resolveMove(move:Move,fighters:Fighter[],tactics:CombatOptions["tactics"]){
  const up=fighters.filter(f=>f.side==="party"&&f.state==="up");
  const front=up.filter(f=>f.row==="front").length;
  const blocked=tactics?.formation===move.counter&&(move.counter==="line"?front>=2:front>0&&front<up.length);
  return {blocked,amount:blocked?move.damage/2:move.damage,
    targets:up.filter(f=>move.row==="both"||move.row===f.row)};
}
