import type { FloorGround, PassiveEffect } from "../content/types";
import { stateFor } from "./equipment";
import type { Hero } from "./hero";
import type { Index } from "./library";

type Counter = {
  role?: string;
  fronts?: number;
  item?: string;
  accessory?: string;
  rune?: string;
  action: string;
  benefit: string;
  heroes?: PassiveEffect[];
  monsters?: PassiveEffect[];
};

// One drill per fight. The specialist can direct someone else carrying the tool.
const counters: Record<number, Counter | undefined> = {
  2: { role:"scout", item:"miners-lamp", action:"Light the side tunnels", benefit:"restore 2 evasion",
    heroes:[{type:"modifyStat",stat:"evasion",amount:2}] },
  3: { role:"cleric", item:"holy-symbol", action:"Bless the crossing", benefit:"restore 5 resist",
    heroes:[{type:"modifyStat",stat:"resist",amount:5}] },
  4: { fronts:2, item:"oilskins", action:"Lay a guide rope", benefit:"restore 2 initiative",
    heroes:[{type:"modifyStat",stat:"initiative",amount:2}] },
  6: { accessory:"keeper-clasp", role:"fighter", item:"war-pick", action:"Pry open the plates", benefit:"cancel 2 enemy armour",
    monsters:[{type:"modifyStat",stat:"armor",amount:-2}] },
  7: { accessory:"twilight-lens", role:"scout", item:"miners-lamp", action:"Mark a path through smoke", benefit:"restore 3 accuracy",
    heroes:[{type:"modifyStat",stat:"accuracy",amount:3}] },
  8: { accessory:"twilight-lens", role:"mage", item:"prism-lens", action:"Separate the reflections", benefit:"restore 2 accuracy and 2 spell power",
    heroes:[{type:"modifyStat",stat:"accuracy",amount:2},{type:"modifyStat",stat:"spellPower",amount:2}] },
  9: { accessory:"frostseal", role:"mage", rune:"winter", action:"Cool the ash", benefit:"restore 3 spell power and 15% fire resistance",
    heroes:[{type:"modifyStat",stat:"spellPower",amount:3},{type:"resist",damageType:"fire",percent:15}] },
  10: { accessory:"frostseal", role:"fighter", item:"kiln-fired-shield", action:"Shield the crew from kiln heat", benefit:"gain 30% fire resistance",
    heroes:[{type:"resist",damageType:"fire",percent:30}] },
};

export function terrainPlan(ix: Index, depth: number, party: readonly Hero[]) {
  const rule = counters[depth];
  if (!rule) return;
  const crew = party.filter(h => h.condition === "ok");
  const specialists = rule.role ? crew.filter(h => h.classes[rule.role!]) : crew.filter(h => h.row === "front");
  const required = rule.fronts ?? 1;
  const matches = (id: string) => {
    const gear = stateFor(ix.item(id));
    if (gear.base===rule.accessory) return true;
    return rule.item ? gear.base === rule.item : gear.rune === rule.rune;
  };
  const bearer = crew.find(h => Object.values(h.equipment).some(id => id && matches(id)));
  const original = rule.item ? ix.item(rule.item).name : "Winter armour rune";
  const alternative = rule.accessory && ix.item(rule.accessory).name;
  const wearing = rule.accessory && bearer?.equipment.accessory;
  const tool = alternative && wearing && stateFor(ix.item(wearing)).base===rule.accessory
    ? alternative : original;
  const role = rule.role ? ix.cls(rule.role).name : "Two frontliners";
  const ready = !!bearer && specialists.length >= required;
  const names = [...new Set([...specialists.slice(0,required), ...(bearer ? [bearer] : [])])].map(h => h.name);
  return { rule, matches, role, tool, alternative, bearer, specialists, required, ready, names };
}

export function preparedGround(ix: Index, ground: FloorGround | undefined, party: readonly Hero[]) {
  if (!ground?.depth) return ground;
  const plan = terrainPlan(ix, ground.depth, party);
  if (!plan?.ready) return ground;
  const { rule, names } = plan;
  return {
    ...ground,
    heroes: [...ground.heroes ?? [], ...rule.heroes ?? []],
    monsters: [...ground.monsters ?? [], ...rule.monsters ?? []],
    text: ground.text + " " + names.join(" and ") + " · " + rule.action + " · " + rule.benefit + " for this fight.",
  };
}
