import type {Hero} from "../hero";
import type {TownState} from "./state";
import {rotate} from "./episodes";
import {disposition} from "./routes";

// Progression for automatic stories. Never roll a second time when reading a diary.
export const pursuits=[
  ["I’ll ask the night watch for help.","The youngest guard spotted it first.","I put the guard’s name beside mine."],
  ["I’ll bring a spare lamp for whoever comes along.","A tired porter shared the light.","That porter has a lamp of their own now."],
  ["I’m taking a learner with me.","My pupil asked the one question I’d missed.","I let my pupil tell the story."],
  ["I’ll share my notes with the other crews.","Two other hands filled in the gaps.","We made a copy for the next crew."],
  ["I’ll ask the old hands over supper.","A retired miner remembered a detail.","We set an extra place in thanks."],
  ["I’ll record the dates.","The dates finally lined up.","The last entry is in the ledger."],
  ["I’ll make a charcoal sketch.","A second sketch showed what had changed.","I hung both drawings side by side."],
  ["I’ll retrace my steps.","It looked different from the other direction.","I marked the turning point in chalk."],
  ["I’ll ask for a second opinion.","We disagreed until we checked again.","We signed the same account in the end."],
  ["I’ll check the old records.","The answer was pencilled in a margin.","I filed a correction under my own name."],
  ["I’ll buy a little discretion.","A few coins kept the questions away.","The price of silence just went up."],
  ["I’m keeping my notes in code.","Some idiot tried to read them upside down.","I burnt the key. Let them guess."],
  ["I’ll let a rival do the legwork.","I followed the fool at a distance.","I claimed the credit before they got back."],
  ["I’ve got a favour to call in.","My contact came through. For once.","That’s one debt off my books."],
  ["I’ll start a rumour and see who bites.","Someone came running to correct me.","Best bloody lie I ever told."]
] as const;

export function approach(t:TownState,h:Hero,kind:string){
  return disposition(h)*5+rotate(t,"path/"+kind+"/"+h.alignment,5);
}
