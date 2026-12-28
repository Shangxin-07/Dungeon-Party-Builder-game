import deepCraft from "./icons/deepCraft.svg?inline";
import careers from "./icons/careers.svg?inline";
import components from "./icons/components.png?inline";
import heirlooms from "./heirlooms.svg";
/**
 * Small icons next to names (M8, DESIGN.md §19.4). Content names a cell of an
 * icon sheet (`icon` on classes, items and monsters); the sheets are Mike's
 * pixel art, cut with `scripts/cut-sprite.py --grid` and registered below.
 * Until a sheet arrives, or for anything without an icon, the name's first
 * letter sits in a circle instead.
 */
import { ICON_SHEETS, type IconRef, type IconSheet } from "../../content/types";
import type { Hero } from "../../sim/hero";
import { mainClass } from "../../sim/levels";
import { ix } from "../game";
import armour from "./icons/armour.png?inline";
import classes from "./icons/classes.png?inline";
import loot2 from "./icons/loot-2.png?inline";
import monsters1 from "./icons/monsters-1.png?inline";
import monsters2 from "./icons/monsters-2.png?inline";
import monsters3 from "./icons/monsters-3.png?inline";
import monsters4 from "./icons/monsters-4.png?inline";
import keepers from "./icons/keepers.png?inline";
import keepers2 from "./icons/keepers-2.png?inline";
import coalHalls from "./icons/coal-halls.png?inline";
import glimmering from "./icons/glimmering.png?inline";
import emberDeeps from "./icons/ember-deeps.png?inline";
import kiln from "./icons/kiln.png?inline";
import specimens from "./icons/specimens.png?inline";
import supplies from "./icons/supplies.png?inline";
import arsenal from "./icons/arsenal.svg?inline";
import forge from "./icons/forge.svg?inline";
import weapons from "./icons/weapons.png?inline";

/** Cut icon sheets: a PNG of square cells, `cell` pixels each, in the grid ICON_SHEETS gives. */
export const ICON_ART: Partial<Record<IconSheet, { url: string; cell: number }>> = {
  classes: { url: classes, cell: 64 },
  careers: { url: careers, cell: 24 },
  "monsters-1": { url: monsters1, cell: 64 },
  "monsters-2": { url: monsters2, cell: 64 },
  arsenal: { url: arsenal, cell: 32 },
  deepCraft: { url: deepCraft, cell: 32 },
  forge: { url: forge, cell: 32 },
  weapons: { url: weapons, cell: 64 },
  heirlooms: { url: heirlooms, cell: 16 },
  armour: { url: armour, cell: 64 },
  components: { url: components, cell: 64 },
  supplies: { url: supplies, cell: 64 },
  "monsters-3": { url: monsters3, cell: 64 },
  "monsters-4": { url: monsters4, cell: 64 },
  "loot-2": { url: loot2, cell: 64 },
  specimens: { url: specimens, cell: 64 },
  keepers: { url: keepers, cell: 64 },
  "keepers-2": { url: keepers2, cell: 64 },
  "coal-halls": { url: coalHalls, cell: 64 },
  glimmering: { url: glimmering, cell: 64 },
  "ember-deeps": { url: emberDeeps, cell: 64 },
  kiln: { url: kiln, cell: 64 },
};

/** Icons for people who have no class of their own (cells of the classes sheet). */
export const PEOPLE = {
  porter: { sheet: "classes", cell: 9 },
  townsfolk: { sheet: "classes", cell: 10 },
  recruit: { sheet: "classes", cell: 11 },
} as const satisfies Record<string, IconRef>;

/** Spare cells for things with no content of their own. */
export const SPARE = {
  /** A risen guild mate fighting for the dungeon. */
  risen: { sheet: "monsters-2", cell: 6 },
  /** Anything in a fight we can't name. */
  unknown: { sheet: "monsters-2", cell: 7 },
  /** A haul of loot. */
  loot: { sheet: "supplies", cell: 11 },
} as const satisfies Record<string, IconRef>;

/** A foe's icon: its monster, a risen guild mate, or the unknown shape. */
export function monsterIconRef(
  id: string | undefined,
  name: string,
): { icon: IconRef; name: string } {
  const m = id ? ix.lib.monsters.find((x) => x.id === id) : undefined;
  if (m?.icon) return { icon: m.icon, name: m.name };
  if (/, Risen$/.test(name)) return { icon: SPARE.risen, name };
  return { icon: SPARE.unknown, name: m?.name ?? name };
}

function initial(name: string): string {
  return (
    name
      .replace(/^the\s+/i, "")
      .charAt(0)
      .toUpperCase() || "?"
  );
}

export function Icon({
  icon,
  name,
  size = 20,
  className = "",
}: {
  icon?: IconRef;
  /** What it is: the fallback letter, and the tooltip. */
  name: string;
  size?: number;
  className?: string;
}) {
  const art = icon && ICON_ART[icon.sheet];
  if (!icon || !art)
    return (
      <span
        className={`icon icon-letter ${className}`}
        style={{ width: size, height: size, fontSize: Math.round(size * 0.55) }}
        title={name}
        aria-hidden="true"
      >
        {initial(name)}
      </span>
    );
  const grid = ICON_SHEETS[icon.sheet];
  const col = icon.cell % grid.cols;
  const row = Math.floor(icon.cell / grid.cols);
  return (
    <span
      className={`icon ${className}`}
      style={{
        width: size,
        height: size,
        backgroundImage: `url("${art.url}")`,
        backgroundSize: `${grid.cols * size}px ${grid.rows * size}px`,
        backgroundPosition: `-${col * size}px -${row * size}px`,
      }}
      title={name}
      aria-hidden="true"
    />
  );
}

/** A hero's icon: their main class, or a porter's pack, or a plain recruit. */
export function HeroIcon({ hero, size }: { hero: Hero; size?: number }) {
  const { icon, name } = heroIconRef(hero);
  return <Icon icon={icon} name={name} size={size} />;
}

export function MonsterIcon({ id, name, size }: { id?: string; name: string; size?: number }) {
  const ref = monsterIconRef(id, name);
  return <Icon icon={ref.icon} name={ref.name} size={size} />;
}

/** An item's icon. A specimen with no art of its own borrows its monster's. */
export function ItemIcon({ id, size = 20 }: { id: string; size?: number }) {
  const item = id.includes("~") ? ix.item(id) : ix.lib.items.find((x) => x.id === id);
  if (item?.baseWeapon && (item.enchantment || item.gear?.rune!=="none")) return <span style={{position:"relative",display:"inline-flex"}} title={item.name}>
    <Icon icon={ix.item(item.baseWeapon).icon} name={item.name} size={size} />
    <span aria-hidden="true" style={{position:"absolute",bottom:0,right:0,color:"#adfff5",fontSize:size*0.55,
      lineHeight:1,textShadow:"0 0 3px #05354a, 0 0 2px black"}}>✦</span>
  </span>;
  // All floors share the same two forging methods. Keep the floor in the name.
  if(item?.tags.includes("seal-stone"))
    return <Icon icon={{sheet:"components",cell:item.tags.includes("seal:bound")?14:13}} name={item.name} size={size}/>;
  const from = item?.research?.monsters?.[0];
  const icon = item?.icon ?? (from ? ix.lib.monsters.find((m) => m.id === from)?.icon : undefined);
  return <Icon icon={icon} name={item?.name ?? id} size={size} />;
}

/** The same icon inside an SVG (the fight tokens): the cell, or the initial. */
export function SvgIcon({
  icon,
  name,
  x,
  y,
  size,
}: {
  icon?: IconRef;
  name: string;
  /** Centre. */
  x: number;
  y: number;
  size: number;
}) {
  const art = icon && ICON_ART[icon.sheet];
  if (!icon || !art)
    return (
      <text
        x={x}
        y={y + size * 0.2}
        textAnchor="middle"
        className="token-letter"
        fontSize={size * 0.6}
      >
        {initial(name)}
      </text>
    );
  const grid = ICON_SHEETS[icon.sheet];
  const col = icon.cell % grid.cols;
  const row = Math.floor(icon.cell / grid.cols);
  return (
    <svg
      x={x - size / 2}
      y={y - size / 2}
      width={size}
      height={size}
      viewBox={`${col * art.cell} ${row * art.cell} ${art.cell} ${art.cell}`}
      overflow="hidden"
    >
      <image href={art.url} width={grid.cols * art.cell} height={grid.rows * art.cell} />
    </svg>
  );
}

/** A hero's icon reference: their main class, a porter's pack, or a plain recruit. */
export function heroIconRef(hero: Hero): { icon?: IconRef; name: string } {
  if (hero.porter) return { icon: PEOPLE.porter, name: "Porter" };
  const id = mainClass(hero);
  const cls = id ? ix.lib.classes.find((c) => c.id === id) : undefined;
  return cls ? { icon: cls.icon, name: cls.name } : { icon: PEOPLE.recruit, name: "Untrained" };
}
