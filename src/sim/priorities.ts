import type { Hero } from "./hero";
import type { Fighter } from "./combat";

type Character = Pick<Hero,"motivation"|"alignment">;
export const motives = ["comrades","glory","gold","knowledge"] as const;
export const motiveOf = (h: Character) => motives.find(m => m === h.motivation) ?? "comrades";

// A preference only breaks a tie between equally good offensive targets.
// No additional combat rolls, and no change to emergency or healing priorities.
const priorities = {
  comrades: { label:"hardest hitter", score:(f:Fighter)=>-f.derived.attack },
  glory: { label:"largest foe", score:(f:Fighter)=>-f.derived.maxHp },
  gold: { label:"least armoured foe", score:(f:Fighter)=>f.derived.armor },
  knowledge: { label:"strongest spellcaster", score:(f:Fighter)=>-f.derived.spellPower },
};
const outlook = {
  good: {label:"highest damage potential",score:(f:Fighter)=>-Math.max(f.derived.attack,f.derived.spellPower)},
  evil: {label:"lowest evasion",score:(f:Fighter)=>f.derived.evasion},
  neutral: {label:"least armour",score:(f:Fighter)=>f.derived.armor},
};
const values = (h:Character) => h.alignment==="evil"?outlook.evil:h.alignment==="good"?outlook.good:outlook.neutral;

export function priorityText(h:Character) {
  const motive = motiveOf(h);
  const extra = motive==="gold" && h.alignment==="neutral" ? "" : ", then the foe with the "+values(h).label;
  return "On tied targets with equal health, favours the "+priorities[motive].label+extra+".";
}

export function attackChoice(self:Fighter, targets:Fighter[], score:(f:Fighter)=>number) {
  let best:Fighter|undefined;
  const h=self.side==="party" && self.heroId ? self.character : undefined;
  for(const f of targets) {
    if(!best || score(f)<score(best)) { best=f; continue; }
    if(!h || score(f)!==score(best) || f.hp!==best.hp) continue;
    const first=priorities[motiveOf(h)].score;
    const second=values(h).score;
    if(first(f)<first(best) || (first(f)===first(best) && second(f)<second(best))) best=f;
  }
  return best;
}

// The same deed can raise quite different questions for two guild mates.
const doubts = {
  comrades: [
    "If I ruin my crew trying to help strangers, who looks after them?",
    "I keep wondering who I’d want beside me if our places were swapped.",
    "I’d have left them. Trouble is, I know what it’s like to be left."
  ],
  glory: [
    "A fine story at supper is cold comfort to the one who paid for it.",
    "Which bit would I leave out if I told this story at the Tavern?",
    "I wanted a name they’d remember. I’m less bloody sure what for."
  ],
  gold: [
    "I can give away my share. Can I give away everyone else’s?",
    "I can price the haul down to the last copper. I can’t price that.",
    "I got into this for the coin. There’s a line I didn’t think I had."
  ],
  knowledge: [
    "I used to think I knew the right answer before we went in.",
    "I’ve written it out twice. I keep changing the last sentence.",
    "I can explain exactly why I did it. That used to be enough, damn it."
  ],
};
export function doubt(h:Character) {
  return doubts[motiveOf(h)][h.alignment==="good"?0:h.alignment==="evil"?2:1]!;
}
