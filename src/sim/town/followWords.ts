import {roles} from "./pageant";
import type { FollowUp } from "./followUps";

export function followWords(f: FollowUp, n: string, i: 0 | 1 | 2 | 3, path=0) {
  const missed = f.decision === "missed";
  const route=later[f.event][path-1];
  if(route){
    if(i)return (i===3?n+" wrote. ":"")+route[i];
    const lead={
      wrist:(missed?"I missed the play. ":"Remember the speaking part? ")+n+" has broken a wrist.",
      heart:(missed?"I couldn’t go last time. ":"")+n+"’s first sweetheart has ended things.",
      graduation:(missed?"I wasn’t there last time. ":"")+n+" is graduating this week.",
      frame:(missed?"I missed graduation. ":"")+n+" wants help hanging the certificate.",
      anniversary:(missed?"I missed the wedding. ":"")+"It’s "+n+"’s first anniversary.",
      loaf:(f.decision==="offered"?"That day you offered paid off. ":"")+n+" has a stall at the new bread market.",
      bells:"Remember my bell trial?"
    };
    return lead[f.event]+" "+route[0];
  }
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
          : "Remember when the pageant needed "+(roles[path]??roles[0])+"? ") +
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

// Each later visit inherits the original path, even if other households
// have since exhausted the deck. Keep the previous decision in the request.
type Continuation=readonly [ask:string,home:string,missed:string,letter:string];
const later:Record<FollowUp["event"],Continuation[]>={
  wrist:[
    ["The healer wants to check the splint by daylight.","We drew moon phases along the plaster.","I missed the fitting.","A new moon marks the day the splint comes off."],
    ["I promised to distract the healer’s patient.","We roared at every turn of the bandage.","I sent a brave little note.","A paper dragon has swallowed the old bandage."],
    ["There’s a one-handed baking lesson to give.","We rolled the dough with elbows.","I sent a loaf instead.","An elbow print survived the oven."],
    ["I promised to take the long way home from the healer by the river.","We sailed the prescription down a gutter by mistake.","I missed our riverside walk.","A second prescription came folded like a boat."],
    ["I’m needed to count the minutes till the plaster sets.","We made it to eleven before losing count.","I sent my little sandglass.","The cast has a clock face now."]
  ],
  heart:[
    ["We’re walking till moonrise.","We sat watching the moon climb out of a puddle.","I sent a map of our walk.","A little silver circle means ‘better today’."],
    ["I’ve been asked to bring something we can tear up.","We shredded an old ledger and fed a paper dragon.","I sent blank paper.","A tiny paper flame arrived."],
    ["I’m bringing flour and a very large bowl.","We punched dough until our hands hurt.","I sent a bag of flour.","Two warm buns came wrapped together."],
    ["We’re taking a boat out.","We drifted till the tears stopped.","I sent a note to the jetty.","There’s a dry seat saved for next time."],
    ["I promised an hour without questions.","We wound every clock in the house.","I sent a letter with no questions.","A note says the evenings seem shorter."]
  ],
  graduation:[
    ["We’ve reserved the seats under the round window.","Sunlight through that window lit the certificate like a little moon.","I missed the ceremony under the round window.","A circle of gold paper came tucked in the programme."],
    ["I’ve been asked for a very quiet cheer.","I roared. So did the rest of the hall.","I sent my cheer in writing.","The programme lists me under ‘dragons’."],
    ["I’m bringing a bun for the walk home.","We split the bun on the school steps.","I sent a parcel to the school.","There was a crumb inside the thank-you card."],
    ["We’re crossing together on the school ferry.","We waved the certificate at both banks.","I watched the ferry from town.","A ferry ticket came with the school seal."],
    ["I promised to be there before the first chime.","We counted the strokes together before the names began.","I heard the bells from work.","A paper clock shows the minute they called the name."]
  ],
  frame:[
    ["We’re looking for the sunniest wall.","We hung it where the evening light lands.","I missed the last light.","A sketch shows the moon just above the frame."],
    ["I’m carving a dragon for the frame.","We hung it between two wooden wings.","I posted the carving.","The dragon has spectacles now."],
    ["There’s a spot by the bread oven.","We hung it beyond the reach of floury hands.","I missed the hanging.","Someone drew a bun on the mounting board."],
    ["We’ve got driftwood for the frame.","We hung it on a length of old mooring line.","I sent my best knot.","The frame sways a little in a breeze."],
    ["It’s going beside the clock.","We hung it just as the hour struck.","I missed the appointed hour.","A note says the ticking sounds proud."]
  ],
  anniversary:[
    ["I’ve been trusted with the rings again.","This time they were onion rings.","I missed the feast.","A greasy envelope arrived."],
    ["The wedding cart is coming out again.","The mare still knows the way to supper.","I missed the ride.","A ribbon came from the mare’s tail."],
    ["I owe them another toast.","I kept it to three words. They cheered for five minutes.","I sent my three words.","The toast is engraved on a cup."],
    ["They’re asking for our wedding dance.","We taught everyone the stumble.","I missed the dancing.","The steps are written out in footprints."],
    ["The rosemary needs pruning.","We planted the cuttings along the lane.","I missed the gardening.","My cutting has roots."]
  ],
  loaf:[
    ["I’m on pie duty.","We sold pies till the hinges squealed.","I missed the pie stall.","They’ve saved me a corner of crust."],
    ["They need a new price board.","I painted every price in buns.","I sent some paint.","The board has a queue of its own."],
    ["I’m ringing the market bell.","The dogs were first in line again.","I missed the bell.","A dog biscuit came shaped like a bell."],
    ["I’m putting up the market shelves.","We sold the bottom row first.","I missed the stall opening.","The top shelf has been lowered."],
    ["I’m taking the samples round.","I came back with a tray full of orders.","I missed the tasting.","The sample tray came back piled with cake."]
  ],
  bells:[
    ["I’ve the little bell at a wedding.","Two old ringers tugged the ropes together on their way out.","Someone took the little bell for me.","They sent the little bell’s ribbon."],
    ["It’s a wedding with a silent first minute.","We held the ropes still until the couple nodded.","I missed the silence.","A white glove came from the tower."],
    ["I’ve been given the wedding changes.","I caught the tenor just in time.","I missed the change.","The tenor ringer sent me a thank you."],
    ["The great bell’s needed for a wedding.","I kept both feet on the boards this time.","I heard the great bell from here.","They sent me a pair of very heavy boots."],
    ["They want handbells on the wedding steps.","We followed the couple all the way to dinner.","I missed the handbell procession.","I’ve a tiny place card shaped like a bell."]
  ]
};
