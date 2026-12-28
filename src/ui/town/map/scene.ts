import { branches } from "../../../sim/town/specialisations";
import { memorialCounts } from "../remembrance";
import { cageStatus, type CageStatus } from "../cageStatus";
import { staffedPosts } from "../overviewStatus";
import { buildingPlan, benchActivity, constructionSummary } from "./activity";
/**
 * What the town map shows (M8, DESIGN.md §19), worked out from the town with
 * no drawing: which buildings stand where, at what level, what's going up and
 * what's damaged. Pure, so it can be tested without a browser.
 */
import type { BuildingArt, BuildingDef } from "../../../content/types";
import type { Index } from "../../../sim/library";
import { awaySet, type Construction, type TownState } from "../../../sim/town";

export interface MapBuilding {
  def: BuildingDef;
  cage?: CageStatus;
  graves?: ReturnType<typeof memorialCounts>;
  art: BuildingArt;
  /** Where its door stands; missing for the wall, gate, towers and headframe. */
  at?: { x: number; y: number };
  /** Level standing now (0 while the first level is still going up). */
  level: number;
  /** The level being built, if any. */
  work?: Construction;
  damaged: boolean;
  plan: ReturnType<typeof buildingPlan>;
  bench: ReturnType<typeof benchActivity>;
  /** One line for hover and screen readers. */
  caption: string;
}

export interface TownScene {
  buildings: MapBuilding[];
  /** Still the mining camp (the opening, DESIGN.md §8). */
  camp: boolean;
  /** Heroes at home on a post or a workshop bench: drawn round the pit. */
  working: number;
  posts: ReturnType<typeof staffedPosts>;
  benches: {id:string; count:number}[];
  openingDay: boolean;
  folk: number;
  /** Store-room piles drawn at the camp. */
  timber: number;
  ore: number;
}

/** Plain look for a building whose content has no art yet. */
const PLAIN: BuildingArt = { shape: "house", roof: "#6b5a44" };

function caption(
  def: BuildingDef,
  level: number,
  work: Construction | undefined,
  damaged: boolean,
) {
  const days = (n: number) => (n <= 0 ? "done tomorrow" : `${n} day${n === 1 ? "" : "s"} left`);
  const parts = [level ? `${def.name}, level ${level}` : `${def.name}, going up`];
  if (level) parts.push(def.levels[level - 1]?.summary ?? "");
  if (work?.repair) parts.push("repairs underway, "+days(work.daysLeft));
  else if (work?.specialisation) parts.push("Installing "+branches[work.specialisation].name+", "+days(work.daysLeft));
  else if (work)
    parts.push(
      level ? `level ${work.level} going up, ${days(work.daysLeft)}` : days(work.daysLeft),
    );
  if (damaged && !work?.repair) parts.push("damaged in a raid: repair it in Buildings");
  return parts.filter(Boolean).join(". ") + ".";
}

export function townScene(ix: Index, town: TownState): TownScene {
  const map = ix.lib.townMap;
  const taken = new Set(ix.lib.buildings.map((b) => b.art?.plot).filter(Boolean));
  const spare = Object.keys(map.plots).filter((p) => !taken.has(p));
  const buildings: MapBuilding[] = [];
  const away=awaySet(town);
  for (const def of ix.lib.buildings) {
    const level = town.buildings[def.id] ?? 0;
    const work = town.construction.find((c) => c.building === def.id);
    if (!level && !work) continue;
    let art = def.art;
    let plot = art?.plot;
    if (!art) {
      // No art in content yet: a plain house on the first free plot, if any.
      plot = spare.shift();
      if (!plot) continue;
      art = { ...PLAIN, plot };
    }
    const plan=buildingPlan(ix,town,def.id);
    const {damaged}=plan;
    const graves=def.id==="graveyard" && level ? memorialCounts(town) : undefined;
    const cage=def.id==="mine-cage"?cageStatus(town):undefined;
    const bench=benchActivity(ix,town,def.id,away);
    buildings.push({
      def,
      art,
      at: plot ? map.plots[plot] : undefined,
      level,
      work,
      damaged,
      plan,bench,cage,graves,
      caption: [caption(def, level, work, damaged),graves && graves.summary+" · Visit memorial",cage?.state,cage&&!cage.offline&&cage.wear,bench?.text,plan.closed && plan.detail,
        plan.finish && "Estimated day "+plan.finish].filter(Boolean).join(" "),
    });
  }
  // Back to front, so nearer buildings overlap the ones behind them.
  buildings.sort((a, b) => (a.at?.y ?? 0) - (b.at?.y ?? 0));


  const posts=staffedPosts(ix,town,away);
  const benches=buildings.flatMap(b=>b.bench?.count?[{id:b.def.id,count:b.bench.count}]:[]);
  const working=posts.reduce((n,p)=>n+p.working,0)+benches.reduce((n,b)=>n+b.count,0);

  return {
    buildings,
    camp: !!town.camp,
    openingDay: !town.camp && town.guildOpened===town.day,
    posts,benches,working,
    folk: town.folk.count,
    timber: town.materials["timber"] ?? 0,
    ore: town.materials["iron-ore"] ?? 0,
  };
}

/** "5 built, 2 going up, 1 damaged" for the panel heading. */
export function sceneSummary(scene: TownScene): string {
  const built = scene.buildings.filter((b) => b.level > 0).length;
  const work=scene.buildings.flatMap(b=>b.work?[b.work]:[]);
  const going=work.length;
  const hurt = scene.buildings.filter((b) => b.damaged).length;
  if (scene.camp && !built) return going ? `The camp: ${going} going up` : "The camp";
  return [`${built} built`, ...constructionSummary(work), hurt ? `${hurt} damaged` : ""]
    .filter(Boolean)
    .join(", ");
}
