import type {Index} from "../library";
import {exportSave,importSave,type SaveFile} from "../save";
import type {MonthlyGame} from "./turn";
import {validateMonth} from "./validate";

// The trial has its own version. The embedded guild still uses the daily
// serializer for packed replays, content checks and town migrations.
const format="dungeon-party-builder-monthly";
// Keep staffed-Hall saves byte-compatible. Only mining campaigns use version 2.
const version=(game:MonthFile["turn"])=>game.mine?2:1;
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
  if(!file.turn||file.version!==version(file.turn))throw new Error("This version of the monthly trial save is unsupported.");
  if(!file.turn||typeof file.turn!=="object"||Array.isArray(file.turn)||"town" in file.turn||
    !file.guild?.town||file.guild.version!==file.guild.town.version||!Number.isSafeInteger(file.guild.town.seed))
    throw new Error("The monthly trial save is damaged.");
  const game={town:importSave(ix,JSON.stringify(file.guild)),...file.turn};
  validateMonth(game);
  return game;
}
