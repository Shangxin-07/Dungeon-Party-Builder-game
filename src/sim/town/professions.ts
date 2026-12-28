import type { Resident } from "./state";

export const lessonsNeeded = 4;
export const serviceInterval = 5;
type Trade = {name:string; story:string; benefit:string; output?:string};
export const trades:Record<string,Trade> = {
  "post:salvage": {name:"wreck diver", story:"found a cache of dry boards under the rubble",
    benefit:"1 extra iron ore", output:"iron-ore"},
  "post:lookout": {name:"watch captain", story:"mapped the blind spots and earned the watch captain’s whistle",
    benefit:"See at least two nights ahead on watch"},
  "workshop:sawmill": {name:"carpenter", story:"fitted a new rail on the pit stairs",
    benefit:"1 extra plank", output:"planks"},
  "workshop:blacksmith": {name:"armourer", story:"forged a first shield boss and stamped it with the guild crest",
    benefit:"1 extra set of iron bands", output:"iron-bands"},
  "workshop:temple": {name:"healer", story:"sat through the night with a frightened patient",
    benefit:"1 roll of bandages", output:"bandages"},
  "field:farm": {name:"gardener", story:"brought in a basket of carrots from the kitchen garden",
    benefit:"Grow 1 extra food per day in the garden"},
  "workshop:apothecary": {name:"herbalist", story:"raised a bed of glowcaps in the cellar",
    benefit:"1 extra glowcap", output:"glowcap"},
  "workshop:black-market": {name:"broker", story:"bartered for a consignment of silk without giving up a single name",
    benefit:"1 extra spider silk", output:"spider-silk"},
};

export function qualified(r:Resident, job:string) {
  return (job===r.preferred && (r.shifts??0)>=5) || (r.lessons?.[job]??0)>=lessonsNeeded;
}

export function canTeach(mentor:Resident, pupil:Resident) {
  const job=mentor.job;
  return !!job && !!trades[job] && qualified(mentor,job) && !pupil.job && !pupil.training &&
    pupil.preferred!==job && !qualified(pupil,job);
}

// A missing teacher would permanently reserve a bed and an idle hand on load.
export function validateApprenticeships(locals:Resident[]) {
  const teaching=new Set<string>();
  for(const r of locals){
    for(const [job,n] of Object.entries(r.lessons??{})){
      if(!Object.hasOwn(trades,job) || !Number.isInteger(n*2) || n<0 || n>lessonsNeeded)
        throw new Error("Invalid trade progress for "+r.hero.name);
    }
    if(!r.training)continue;
    const {mentor,job}=r.training;
    const teacher=locals.find(x=>x.hero.id===mentor);
    if(!teacher || teacher.training || teaching.has(mentor) || !Object.hasOwn(trades,job) ||
      !qualified(teacher,job) || r.job || qualified(r,job))
      throw new Error("Invalid apprenticeship for "+r.hero.name);
    teaching.add(mentor);
  }
}
