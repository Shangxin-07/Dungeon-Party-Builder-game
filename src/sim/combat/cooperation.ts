import type { Derived } from "../../content/types";
import type { StandingOrders } from "../expedition/orders";
import type { Fighter } from "./types";

type Orders = Pick<StandingOrders, "formation" | "signal">;
type Drill = {
  name: string;
  actor: string;
  support: string;
  counter: NonNullable<Orders["formation"]>;
  bonus: Partial<Record<Derived, number>>;
  cue: string;
  opening?: string;
};

// Each drill requires a *different* standing partner. Extra copies give no further bonus.
const drills: Drill[] = [
  { name:"Warden guard", actor:"stair-warden", support:"keepers-echo", counter:"line", bonus:{armor:2, attack:4},
    cue:"The Echo braces the Wardens. +2 armour, +4 attack. They press chilled targets.", opening:"chilled" },
  { name:"Echo chorus", actor:"keepers-echo", support:"keepers-echo", counter:"loose", bonus:{spellPower:4},
    cue:"The Echoes sing together. +4 spell power. They seek the back row." },
  { name:"Fired shovels", actor:"stoker", support:"lamplighter", counter:"line", bonus:{accuracy:4, attack:4},
    cue:"The Lamplighter fires the Stokers’ shovels. +4 accuracy and attack. They press dazed targets.", opening:"dazed" },
  { name:"Moth swarm", actor:"ash-moth", support:"ash-moth", counter:"loose", bonus:{accuracy:4, attack:2},
    cue:"The moths swarm. +4 accuracy, +2 attack. They blow ash at the back row." },
];

export const formationHints: Record<number,string> = {
  6:"Hold the line breaks the Echo’s support for Wardens. Loose ranks disrupts paired Echoes.",
  7:"Hold the line stops Lamplighters boosting Stokers. Loose ranks breaks up moth swarms and paired Echoes.",
};

export function cooperation(fighters: Fighter[], orders: Orders = {}) {
  const standing = (id:string, except?:Fighter) => fighters.some(f =>
    f !== except && f.side === "monsters" && f.state === "up" && f.monsterId === id);
  const linked = (d:Drill) => fighters.some(f => f.side==="monsters" && f.state==="up" &&
    f.monsterId===d.actor && standing(d.support,f));
  const countered = (d:Drill) => {
    if (d.counter !== orders.formation) return false;
    const crew = fighters.filter(f => f.side==="party" && f.state==="up");
    const front = crew.filter(f => f.row==="front").length;
    return d.counter==="line" ? front>=2 : front>0 && front<crew.length;
  };
  const active = (d:Drill,round:number) =>
    !(orders.signal==="quick" && round<=1) && !countered(d);
  const previous = new Map<Drill,boolean>();
  return {
    cues() {
      const groups = drills.filter(linked);
      for (const d of groups) previous.set(d,active(d,0));
      const lines = groups.map(d => d.cue + (countered(d)
        ? (d.counter==="line" ? " Hold the line blocks this while two stand in front." : " Loose ranks blocks this while both rows stand.")
        : orders.signal==="quick" ? " Move on signal disrupts this through round one." : ""));
      if (lines.length && orders.signal==="mark") lines.push("Call targets · strike the supporting foe when in reach.");
      return lines;
    },
    changes(round:number) {
      const lines: string[] = [];
      for (const [d, wasActive] of previous) {
        if (!linked(d)) {
          previous.delete(d);
          if (wasActive && standing(d.actor)) lines.push(d.name+" ends. The support is gone.");
          continue;
        }
        const now = active(d,round);
        if (now !== wasActive) {
          lines.push(d.name+(now ? " takes effect." : " stopped by the restored formation."));
          previous.set(d,now);
        }
      }
      return lines;
    },
    bonus(f:Fighter,key:Derived,round:number) {
      const d = drills.find(d=>d.actor===f.monsterId);
      return d?.bonus[key] && standing(d.support,f) && active(d,round) ? d.bonus[key] : 0;
    },
    // Only narrow legal single-target choices. Never bypass reach, concealment or wards.
    targets(f:Fighter,legal:Fighter[],round:number) {
      if (legal.length<2) return legal;
      if (f.side==="party") {
        if (orders.signal!=="mark") return legal;
        const supports=legal.filter(t=>drills.some(d=>d.support===t.monsterId && standing(d.actor,t)));
        return supports.length ? supports : legal;
      }
      const d=drills.find(d=>d.actor===f.monsterId);
      if (!d || !standing(d.support,f) || !active(d,round)) return legal;
      const priority=legal.filter(t=>d.opening ? t.statuses.some(s=>s.id===d.opening) : t.row==="back");
      return priority.length ? priority : legal;
    },
  };
}
