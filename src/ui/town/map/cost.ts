import { materialWords } from "../../../sim/town";
import { ix } from "../../game";
/** "80 gold and 4 timber", "6 timber", "60 gold". */
export const costWords = (gold: number, materials?: Readonly<Record<string, number>>) =>
  [...(gold ? [`${gold} gold`] : []), ...(materials ? [materialWords(ix, materials)] : [])].join(
    " and ",
  ) || "nothing";
