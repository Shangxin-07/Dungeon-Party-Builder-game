import type { Hero } from "../../sim/hero";
import type { Request } from "../../sim/town/companions";

/** Wording is stable for a given situation. No expedition or town rolls. */
export function companionWords(h: Hero,q: Request) {
  const n=q.name;
  if (q.state==="together" && !q.agreed) return "It was good to have "+n+" beside me again.";
  if (q.state==="together") return h.alignment==="evil" ?
    "Good. "+n+" knows exactly where to stand. Keep that in mind." :
    "I looked across at the gate and there was "+n+". Thank you for listening.";
  if (q.state==="apart") return "I kept a place for "+n+" at the gate. I thought we’d agreed.";
  if (q.state==="declined") return h.alignment==="good" ?
    "I understand. Please look after "+n+" while I’m away." : "Right. I’ll tell "+n+" myself.";
  const why=h.morale<35 ? "I’m barely holding it together." :
    h.backstory==="miners-child" ? "I still think of the last shift my father worked." :
    h.backstory==="deserter" ? "I’ve had enough of marching with strangers." :
    h.motivation==="gold" ? "I know I’ll get my share." :
    h.motivation==="knowledge" ? "I need someone I trust while I take notes." :
    h.motivation==="glory" ? "I want a witness when I do something worth singing about." :
    "We look after each other.";
  const ask=h.alignment==="evil" ? (h.classId==="mage" ?
    "Put "+n+" on my next expedition. I decide who guards me while I cast." :
    "I want "+n+" on my next trip. Make it happen.") :
    h.alignment==="good" ? (h.classId==="cleric" ?
    "Could you send "+n+" with me next time, please? I’d like to see us both home safe." :
    "Could we take "+n+" next time, please?") :
    h.classId==="scout" ? "I’ll take point next time if "+n+" watches my back." :
    "Give me "+n+" on the next trip. We work well together.";
  // The cleric and mage already give a reason in their own words.
  const specific=(h.alignment==="good" && h.classId==="cleric") ||
    (h.alignment==="evil" && h.classId==="mage");
  return ask+" "+q.reason+(specific && h.morale>=35 ? "" : " "+why);
}
