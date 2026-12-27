import {commandOf} from "../sim/leadership";
import { DERIVED, STATS, type Stat, type AbilityDef } from "../content/types";
import { abilitiesAtLevel, scaledAmount } from "../sim/abilities";
import { heroSheet, type Hero } from "../sim/hero";
import { mainClass, xpForLevel, type ClassOption } from "../sim/levels";
import { growthFor } from "../sim/progression";
import { ix } from "./game";
import { DERIVED_LABELS } from "./Watch";

export function classPreview(hero:Hero, o:ClassOption):Hero {
  const stats = {...hero.stats};
  for (const [s,v] of Object.entries(growthFor(hero,o.cls))) stats[s as Stat]+=v;
  const next={...hero,stats,classes:{...hero.classes,[o.cls.id]:o.level+1}};
  next.classId=mainClass(next);
  return next;
}

export function perkPreview(hero:Hero, perk?:string, stat?:Stat):Hero {
  return {...hero, perks:perk ? [...hero.perks,perk] : hero.perks,
    stats:stat ? {...hero.stats,[stat]:hero.stats[stat]+1} : hero.stats};
}

export function growthChanges(hero:Hero, next:Hero) {
  const before=heroSheet(ix,hero), after=heroSheet(ix,next);
  const change=(label:string,a:number,b:number)=>a===b ? [] : [label+" "+a+" → "+b];
  return [
    ...change("Command",commandOf(ix,hero),commandOf(ix,next)),
    ...STATS.flatMap(k=>change(k+" base",hero.stats[k],next.stats[k])),
    ...STATS.flatMap(k=>hero.stats[k]===next.stats[k] ? change(k,before.stats[k],after.stats[k]) : []),
    ...DERIVED.flatMap(k=>change(DERIVED_LABELS[k],before.derived[k],after.derived[k])),
    ...ix.lib.skills.flatMap(k=>change(k.name,before.skills[k.id]!,after.skills[k.id]!)),
  ];
}

// As in BattleEffects, round after scaling. Enemy defences and encounter bonuses are unknown here.
export function abilityMath(a:AbilityDef, attack:number, power:number):string[] {
  const lines = new Set<string>();
  for (const effect of a.effects) {
    if (effect.type==="weaponAttack") {
      const atk=Math.max(1,attack), percent=100+(effect.damagePercent??0);
      const low=Math.ceil(atk/2);
      const roll=(n:number)=>Math.round(n*(1+(effect.damagePercent??0)/100));
      lines.add("Attack "+atk+" · roll "+low+"–"+atk+" × "+percent+"% = "+roll(low)+"–"+roll(atk)+
        " per hit before armour, position and bonuses.");
    } else if (effect.type==="heal" || effect.type==="dealDamage") {
      const value=Math.round(scaledAmount(effect,power));
      const formula=effect.scale ? effect.amount+" + "+Math.round(effect.scale*100)+"% of "+power+" spell power = " : "";
      const each=a.target==="all-allies"||a.target==="all-enemies";
      lines.add(formula+(effect.type==="heal" ? "up to "+value+" HP" : value+" base "+effect.damageType+" damage")+
        (each?" per target":""));
    }
  }
  return [...lines];
}

// Compare class-granted abilities only. A move supplied by a weapon can
// still be worth learning permanently.
export function newClassAbilities(hero:Hero,classId:string,level:number) {
  return abilitiesAtLevel(ix,classId,level).filter(a=>!Object.entries(hero.classes)
    .some(([id,n])=>id!==classId && (ix.cls(id).abilities[a.id]??Infinity)<=n));
}

export function xpOutlook(hero:Hero) {
  const rows=[];
  for(let level=hero.level+1;level<=Math.min(hero.level+3,ix.lib.levels.maxLevel);level++){
    const total=xpForLevel(ix,level);
    rows.push({level,total,remaining:total-hero.xp});
  }
  return rows;
}

/** Earliest primary milestone if this level goes elsewhere and every
 * following choice goes back to the primary class. Queued levels count. */
export function milestoneDelay(hero:Hero,o:ClassOption) {
  const up=hero.levelUps[0];
  if(!up || up.classId || hero.classId===o.cls.id || hero.lost?.length)return;
  const primary=ix.cls(hero.classId);
  const depth=hero.classes[primary.id]??0;
  const target=Object.keys(primary.milestones??{}).map(Number).find(n=>n>depth);
  if(!target)return;
  const earliest=up.level+target-depth-1;
  const cap=ix.lib.levels.maxLevel;
  if(earliest>cap)return;
  const later=earliest+1;
  return {name:primary.name+" "+target,earliest,
    perks:primary.milestones![target]!.map(id=>ix.perk(id).name),
    later:later<=cap?later:undefined,
    remaining:later<=cap?Math.max(0,xpForLevel(ix,later)-hero.xp):undefined};
}
