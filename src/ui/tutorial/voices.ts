import type { Hero } from "../../sim/hero";
import type { Request } from "../../sim/town/companions";

/** Wording is stable for a given situation. No expedition or town rolls. */
export function companionWords(h: Hero,q: Request) {
  const n=q.name;
  const evil=h.alignment==="evil", good=h.alignment==="good";
  if(q.state==="apart") {
    if(q.repair) return good?"Thank you for saying that.":evil?"I expect results this time.":"All right. One more chance.";
    if(q.prior) return evil?"Again? You’re out of excuses.":good?"I believed you again. That hurts.":"Once is a mistake. Twice is a habit.";
    return evil?"You broke your word. Fix it.":good?"I’d have understood if you’d told me.":"We had a deal. What happened?";
  }
  if (q.state==="settled") return h.motivation==="gold"?"Counted it twice. We’re square.":
    evil?"A pleasure doing business.":good?"I’ll take it. I’d still have preferred the trip.":"That settles the debt.";
  if (q.state==="expired") return good?"I wanted to believe you.":evil?"Your promises are worthless.":"I’ll make my own plans from now on.";
  if (q.state==="together" && q.deadline) return evil?"Good. Remember that next time.":
    good?"Thank you for making it right. I was glad to see "+n+".":"You came through for me and "+n+". We’re square.";
  if(q.state==="together" && q.proof) return "You actually sent me with "+n+". That counts for something.";
  if (q.state==="together" && !q.agreed) return "It was good to have "+n+" beside me again.";
  if (q.state==="together") return h.alignment==="evil" ?
    "Good. "+n+" knows exactly where to stand. Keep that in mind." :
    "I looked across at the gate and there was "+n+". Thank you for listening.";

  if (q.state==="declined") return h.alignment==="good" ?
    "I understand. Please look after "+n+" while I’m away." : "Right. I’ll tell "+n+" myself.";
  const index=q.phrasing??0;
  const glory=[
    "I want a witness when I do something worth singing about.","I want us both in the song this time.",
    "The next good story ought to have our names in it.","I’ve got a reputation to earn.",
    "Someday they’ll tell the new hands about us.","I’d like to give the tavern something to talk about.",
    "I want a name they remember past payday.","I’d like to be the one they cheer for once."
  ][index]!;
  const why=h.morale<35 ? "I’m barely holding it together." :
    h.backstory==="miners-child" ? "I still think of the last shift my father worked." :
    h.backstory==="deserter" ? "I’ve had enough of marching with strangers." :
    h.motivation==="gold" ? "I know I’ll get my share." :
    h.motivation==="knowledge" ? "I need someone I trust while I take notes." :
    h.motivation==="glory" ? glory :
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
  const ambition=q.target ? "Aim for floor "+q.target+" or deeper. " : "";
  const past=q.proof?"Keep your promises. I want to see the orders. ":q.prior?"I remember the last time you let me down. ":"";
  return past+ask+" "+ambition+q.reason+(specific && h.morale>=35 ? "" : " "+why);
}
