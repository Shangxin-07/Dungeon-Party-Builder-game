import type {Index} from "../library";
import {exportSave,importSave,type SaveFile} from "../save";
import {upgradeSettlement} from "./diggings";
import {newRecovery} from "./recovery";
import type {Bill,MonthlyGame} from "./turn";
import {validateMonth} from "./validate";

// The trial has its own version. The embedded guild still uses the daily
// serializer for packed replays, content checks and town migrations.
const format="dungeon-party-builder-monthly";
// The staffed Hall keeps its original bytes. Mining v4 adds recovery.
const version=(game:MonthFile["turn"])=>game.mine?4:1;
type MonthFile={
  game:typeof format;
  version:number;
  turn:Omit<MonthlyGame,"town">;
  guild:SaveFile;
};

export function encodeMonth(game:MonthlyGame):string{
  validateMonth(game);
  const {town,...turn}=game;
  // No wall clock in a checkpoint. Replaying the same actions yields the
  // same bytes, including the unused timestamp inside the daily envelope.
  const guild=JSON.parse(exportSave(town,new Date(0)));
  return JSON.stringify({game:format,version:version(turn),turn,guild} satisfies MonthFile);
}

export function decodeMonth(ix:Index,raw:string):MonthlyGame{
  let file:MonthFile;
  try{
    file=JSON.parse(raw);
  }catch{
    throw new Error("The monthly trial file contains invalid JSON.");
  }
  if(file?.game!==format)throw new Error("Choose a monthly trial save.");
  if(!file.turn||typeof file.turn!=="object"||Array.isArray(file.turn)||"town" in file.turn||!Array.isArray(file.turn.reports)||
    !file.guild?.town||file.guild.version!==file.guild.town.version||!Number.isSafeInteger(file.guild.town.seed))
    throw new Error("The monthly trial save is damaged.");
  const {mine,pending,reports}=file.turn;
  if(file.version!==version(file.turn)&&!(mine&&(file.version===2||file.version===3)))
    throw new Error("This version of the monthly trial save is unsupported.");
  // Never replay old bills or apply a toll to a month already in progress.
  const territoryBill=(b:Bill)=>Object.hasOwn(b,"toll")||Object.hasOwn(b,"breachRisk");
  if(file.version<3&&(reports.some(b=>!b||territoryBill(b))||pending&&territoryBill(pending)))
    throw new Error("The monthly orders do not match this trial version.");
  const town=importSave(ix,JSON.stringify(file.guild));
  // No settlement exists during construction. Start recovery from today's
  // population without replaying a tick, even in the middle of a raid.
  if(mine&&mine.settlement!==undefined){
    const s=mine.settlement;
    if(!s||typeof s!=="object"||Array.isArray(s)||
      Object.hasOwn(s,"community")!==(file.version>=3)||Object.hasOwn(s,"recovery")!==(file.version>=4))
      throw new Error("The Diggings records do not match this trial version.");
    if(file.version===2)mine.settlement=upgradeSettlement(s,town.regionSeed);
    else if(file.version===3)s.recovery=newRecovery(s);
  }
  const game={town,...file.turn};
  validateMonth(game);
  return game;
}
