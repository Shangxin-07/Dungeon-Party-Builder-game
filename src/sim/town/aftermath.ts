import type { Hero } from "../hero";
import type { Index } from "../library";
import type { TownState } from "./state";
import type { Loss } from "./breach";
import type { Need, Personal } from "./leave";
import { note } from "../chronicle";
import { nudgeMorale } from "../morale";
import { rememberMaster } from "./loyalty";
import { readyAtHome } from "./read";
import { openVisit } from "./visitHistory";
import { voice } from "./voice";

export type Reaction = {
  heard: number;
  appeal?:number;
  reunion?: number;
  supported?: string;
  asked?: number;
  choice?: "granted" | "missed";
  remembered?: number;
};
export type RecoveryVisit = { night: number; ask: string; home: string; missed: string };

function visit(h: Hero, loss: Loss): RecoveryVisit {
  const n = loss.person.name;
  const night = loss.day;
  // Siblings can need different things after the very same night.
  if (loss.person.connections.indexOf(h.id) > 0) {
    if (loss.rescued) return {
      night,
      ask: voice(h, "Could I make "+n+" a proper dinner? I need a day to get it right.",
        "I promised "+n+" soup and fresh bread. Give me the day to cook.",
        "I’m cooking for "+n+". Keep the bloody cook out of my way for a day."),
      home: n+" ate two bowls and took the rest home in the pot.",
      missed: "I sent "+n+" the ingredients. I’d wanted to cook the meal myself."
    };
    return {
      night,
      ask: voice(h, "I’d like a day to plant something for "+n+". Something that comes back every spring.",
        "I’ve got a cutting from the garden at "+loss.address+". I want a day to plant it for "+n+".",
        "I want a day for "+n+". I’ve got a spade and a bloody great pile of bulbs."),
      home: "The ground was hard. I got blisters. Come spring there’ll be something growing for "+n+".",
      missed: "Someone else did the planting for "+n+". I wish I’d been there."
    };
  }
  if (loss.rescued) return {
    night,
    ask: voice(h, n+" asked if we could spend a day somewhere we can’t hear the winch.",
      "I’d like a day with "+n+". We used to fish together.",
      "I want a day with "+n+". No bloody questions about what happened down there."),
    home: voice(h, "We went up to the orchard. "+n+" fell asleep with a coat for a pillow.",
      n+" caught a boot. We’ve agreed to call it a trout.",
      n+" beat me at cards. Cheated like hell. I’ve never been so pleased."),
    missed: "I told "+n+" I couldn’t get away. We had ten minutes at the gate."
  };
  return {
    night,
    ask: voice(h, "Could I have a day to gather everyone who knew "+n+"? There are stories I want to hear.",
      "There’s a box of things from "+loss.address+". Give me a day to go through it. It belonged to "+n+".",
      "I need a day to say goodbye to "+n+". Somewhere I don’t have to keep my damn face straight."),
    home: voice(h, "Someone did a perfect imitation of "+n+" calling us in for tea. We laughed until we cried.",
      "I kept a button from "+n+"’s coat. It fits the empty hole on mine.",
      "I swore at "+n+" for leaving me. Then I sat in the grass until it got dark."),
    missed: "I never got that day for "+n+". I said what I needed to say on the way to work."
  };
}

export function finishRecovery(t: TownState, id: string, visit: RecoveryVisit, granted: boolean) {
  const loss = t.civilianLosses?.find(l => l.day === visit.night);
  const reaction = loss?.reactions?.[id];
  if (!loss || !reaction || reaction.choice) return;
  reaction.choice = granted ? "granted" : "missed";
  rememberMaster(t, id, granted ? 1 : -1,
    (granted ? "Made time for " : "No time for ") + loss.person.name);
}

// A shared loss can reach siblings on different days. Never tell a crew below
// what happened above, or make someone wait for an already completed rescue.
export function aftermath(ix: Index, t: TownState, p: Personal, away: ReadonlySet<string>,
  speak: (t: TownState,h: Hero,title: string,words: string,major: boolean,permanent?:boolean) => void) {
  if (!t.civilianLosses?.length) return;
  const spoken = new Set<string>();
  for (const loss of [...t.civilianLosses].reverse()) {
    if (!loss.reactions) continue;
    const n = loss.person.name, rescue = loss.rescued;
    const dead = loss.fate === "killed";
    for (const id of loss.person.connections) {
      const sibling = loss.person.connections.indexOf(id) > 0;
      const h = t.roster.find(x => x.id === id);
      if (!h || away.has(id) || spoken.has(id)) continue;
      const prior = loss.reactions[id];
      const r = loss.reactions[id] ??= { heard: t.day };
      if (r.remembered) continue;
      const age = t.day - (r.reunion ?? r.heard);
      if (!prior || (rescue && !r.reunion)) {
        spoken.add(id);
        (t.sceneCounts ??= {})["quiet/"+id] = t.day;
        if (rescue) {
          r.reunion = t.day;
          rememberMaster(t,id,2,"Rescued "+n+" · "+rescue.by);
          for(const member of rescue.crew??[])if(t.records[member])
            note(t,member,"We brought "+n+" home to "+h.name+".");
          delete r.supported;
          const words = (!prior ? "I came back to two messages. They took "+n+". " : "") +
            rescue.by+" brought "+n+" home." + voice(h," I can breathe again.",
              " I read the list three times."," Thank bloody goodness.");
          if (prior) nudgeMorale(ix,h,3,n+" returned",t.day);
          speak(t,h,"Back safe",words,false,true);
        } else {
          nudgeMorale(ix,h,dead ? -6 : -3, n+(dead?" died":" is missing"),t.day);
          const words = sibling ? (dead ?
            "I wrote "+n+"’s name in the family book this morning. I had to ask someone for the date." :
            "We’ve left a lamp burning for "+n+". I’ll take the first watch.") : dead ? voice(h,"They read the names from "+loss.address+". I held out hope until they said "+n+".",
            "I went through the list myself. "+n+" died at "+loss.address+".",
            n+" is dead. I can’t even look at that bloody gate.") :
            voice(h,"Someone saw "+n+" alive at the shaft. Please keep looking.",
              "They took "+n+" from "+loss.address+". I’ll wait for word.",
              "They took "+n+". Get me the names of whoever’s going down next.");
          speak(t,h,dead?"A death at home":"Still missing",words,true);
        }
        continue;
      }
      if (age >= 2 && !r.supported && age < 14) {
        const bonds = t.companions.bonds[id] ?? [];
        const helper = t.roster.find(x => x.id !== id && !away.has(x.id) && rescue?.crew?.includes(x.id))
          ?? t.roster.find(x => !away.has(x.id) && bonds.some(b => b.id===x.id && b.relationship==="friends"));
        if (helper) {
          const saved = rescue?.crew?.includes(helper.id);
          const reason = saved ? "Helped bring "+n+" home" : "Sat with me after the raid on "+loss.address;
          const list = t.companions.bonds[id] ??= [];
          let bond = list.find(b => b.id===helper.id);
          if (!bond) {
            bond = {id:helper.id,name:helper.name,returns:0,rescues:0,last:t.day,floor:1};
            list.push(bond);
          }
          bond.support = {day:t.day,reason};
          r.supported = helper.name;
          note(t,id,saved ? "I finally found the words to thank "+helper.name+" for bringing "+n+" back." :
            helper.name+" sat with me until the lamps went out. We talked about "+n+".");
          note(t,helper.id,"I spent the last watch with "+h.name+". We talked about "+n+".");
          if (!rescue) nudgeMorale(ix,h,1,"Company from "+helper.name,t.day);
        }
      }
      if (!dead && !rescue) {
        const nights=t.day-loss.day;
        const stage=nights>=30?3:nights>=14?2:nights>=5?1:0;
        if(stage>(r.appeal??0)){
          r.appeal=stage;
          spoken.add(id);
          const words=stage===1?"Put me on the search for "+n+". I know their voice.":
            stage===2?"I still set a place for "+n+". How much longer?":
            voice(h,"Please bring "+n+" home. I’m forgetting the sound of their laugh.",
              nights+" nights. I’m still counting. Where’s "+n+"?",
              "How many bloody shifts before we go back for "+n+"?");
          if(stage>1){
            rememberMaster(t,id,-1,n+" still captive after "+nights+" nights");
            nudgeMorale(ix,h,-stage,"Waiting for "+n,t.day);
          }
          speak(t,h,"Still missing",words,true);
        }
        continue;
      }
      if (age >= 4 && age < 21 && (dead || !t.people?.[loss.person.id]?.absence) && !r.asked && !p.following && p.need?.id !== id &&
          readyAtHome(h,away) && !h.untrained && t.day-(p.lastFollow ?? -10)>=3) {
        const recovery = visit(h,loss);
        const q: Need = { id,kind:"pastime",recovery,personId:loss.person.id,
          due:t.day+4,next:t.day,later:0 };
        p.following = q;
        p.lastFollow = r.asked = t.day;
        openVisit(t,p,q);
        spoken.add(id);
      }
      if (age >= 28 && !r.remembered && (!r.asked || r.choice)) {
        r.remembered = t.day;
        nudgeMorale(ix,h,dead ? 2 : 1,"Remembering "+n,t.day);
        const words = (sibling ? (rescue ?
          "A month since I heard "+rescue.by+" found "+n+". I still keep the message in my pocket." :
          "I tried to tell one of "+n+"’s jokes. Halfway through I realised I’d forgotten the ending.") :
          rescue ? "A winch rattled this morning and I thought of "+rescue.by+" bringing "+n+" up." :
          "I walked past "+loss.address+" today. For once I remembered "+n+" laughing before I remembered the raid.") +
          (r.choice==="granted" ? " I’m glad you gave me that day." :
            r.choice==="missed" ? " I still wish you’d let me take that day." : "");
        speak(t,h,"A month on",words,false,true);
        spoken.add(id);
      }
    }
  }
}
