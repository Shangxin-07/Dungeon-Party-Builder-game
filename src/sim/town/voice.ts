import { temperament } from "../temperament";
import type {Hero} from "../hero";

/** Pick a hero's line by alignment: Good, Neutral, Evil. */
export const voice=<T>(h:Hero,g:T,n:T,e:T):T=>h.alignment==="good"?g:h.alignment==="evil"?e:n;


// Each temperament has its own answer both to changing and to standing firm.
// The key is the outlook the hero chose, including after a change.
const answers = {
  Cautious: [
    ["I’ll go back for them. First I’ll leave a rope where we can find it.","I still count heads twice. Even the ones we didn’t bring down."],
    ["I’ll look at the way out before I make promises to anyone.","I still want a way home before I say yes."],
    ["I’ve spent my last night worrying about some other bastard’s skin.","My neck first. We can argue once we’re out."]
  ],
  Driven: [
    ["I want to be the one they send when somebody needs bringing back.","I’d train twice as hard if it meant we could get one more out."],
    ["I’m done trying to prove a point every trip. Give me a job I can finish.","Knowing when to stop is part of being good at this."],
    ["I’ve earned my place at the front of the bloody queue.","Let them beat me to it if they want it that badly."]
  ],
  Bookish: [
    ["I’m making copies of the safe routes. Anyone can have one.","What use is a warning if I’m the only one who can read it?"],
    ["I’ve rubbed out the rule at the top of the page. Each case gets a hearing.","I still want both accounts before I judge."],
    ["They can buy their own damned ink. My notes are mine.","I’ll keep the useful pages to myself, thanks."]
  ],
  Sociable: [
    ["I’ll ask the quietest one at supper what they need.","I still want a place at our table for anyone who needs it."],
    ["I can sit with both sides without taking one.","We can share a drink and still disagree."],
    ["Half the room owes me. Time to call in a few favours.","I like the bastards. Doesn’t mean I’ll let them have my share."]
  ],
  Practical: [
    ["There’s room in my pack for a spare blanket. Somebody will need it.","I’d still split my last ration."],
    ["I’ll weigh what we can carry before I offer to help.","Show me the cost first. That’s still my answer."],
    ["I’ll be charging for the use of my tools from now on.","Nobody mends my bloody boots for free. Why should I?"]
  ]
} as const;
export function verdictWords(h:Hero,changed:boolean) {
  const lines = answers[temperament(h).name];
  return lines[h.alignment==="good"?0:h.alignment==="evil"?2:1][changed?0:1];
}
