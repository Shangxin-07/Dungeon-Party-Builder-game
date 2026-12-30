import type { FollowUp } from "./followUps";

export function followWords(f: FollowUp, n: string, i: 0 | 1 | 2 | 3) {
  const missed = f.decision === "missed";
  const lines: Record<FollowUp["event"], string[]> = {
    bells: [
      "Remember my bell trial? It’s my first wedding on the ropes. I’ve worn a groove in the bedpost practising.",
      "The bride stopped on the steps to listen. I nearly missed my change watching her.",
      "They found another ringer. I could hear every change from here.",
      "The couple sent a slice of cake wrapped in the order of service. There’s a little bell drawn beside my name.",
    ],
    wrist: [
      (missed
        ? "I missed the play. I want to be there this time. "
        : "Remember the speaking part? ") +
        n +
        " has broken a wrist. The healer’s checking it this week and I promised my good hand to squeeze.",
      n + " was very brave. I had to sit down. We’ve agreed not to tell anyone.",
      "I sent " + n + " my scarf for a sling. I wish I’d gone with it.",
      "A crooked little drawing from " +
        n +
        ". That’s me on the floor and the healer bringing me tea.",
    ],
    heart: [
      (f.previous === "wrist"
        ? missed
          ? "Last time I sent a sling. This time I’d like to go myself. "
          : "Last time it was a broken wrist. I knew what to do about that. "
        : missed
          ? "I still owe " + n + " a day together. "
          : "Remember that school play? ") +
        n +
        "’s first sweetheart has ended things. I’ve been asked to come and sit quietly.",
      "We sat on the back step till dark. I managed not to offer advice once.",
      "I wrote three pages to " +
        n +
        " and crossed out every bit of advice. It came down to ‘I’m here.’ I wasn’t, though.",
      n +
        " sent an apple peel in one long curl. We used to see who could peel one in a single turn.",
    ],
    graduation: [
      (f.previous === "heart"
        ? missed
          ? "I sent a letter when that first love ended. I don’t want to send another in my place. "
          : "We once sat on the step till dark over a broken heart. This time there’s good news. "
        : missed
          ? "I couldn’t be there last time. "
          : "Remember the little tree from the pageant? ") +
        n +
        " gets a certificate this week. I want to hear them call that last name.",
      "When they called " + n + " I stood up. Nobody else did. Then the whole row stood with me.",
      "I’ve asked " + n + " to read the certificate out to me when I next get home.",
      n + " sent the ribbon from the certificate. I’ve tied it round my wrist.",
    ],
    frame: [
      (missed ? "I missed graduation. " : "I was there for the applause. ") +
        n+" wants a hand hanging the certificate. I’ve been asked to bring a hammer and keep my opinions about the wallpaper to myself.",
      n+" held the frame. I held the nail. It’s crooked, and we’ve agreed it’s the house.",
      n+" got it up without me. I’d set the hammer by my boots.",
      "A drawing from "+n+". The walls lean one way and the frame leans the other. Underneath it says ‘Perfectly level.’",
    ],
    anniversary: [
      (missed ? "I missed the wedding. " : "I signed the wedding register. ") +
        n +
        " wants me there for the first anniversary. Apparently I’m in charge of keeping the geese off the tables.",
      "One goose got through. We’ve given it a place in the portrait.",
      "I sent " + n + " a whistle for the geese and my apologies.",
      "A feather from " + n + ". No explanation needed.",
    ],
    loaf: [
      (f.decision === "offered"
        ? "That time off you offered paid off. "
        : "Remember the oven we built? ") +
        n +
        " saved the first morning of the new bread market for me. Will you spare me to mind the stall?",
      "Sold every loaf but one. We ate that one sitting on the empty crates.",
      n + " had to run the stall alone. I’d promised to do the shouting.",
      n + " sent me the chalkboard. My spelling of ‘sourdough’ has been corrected twice.",
    ],
  };
  return lines[f.event][i]!;
}
