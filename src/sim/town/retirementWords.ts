import type {Career,Role} from "./retirement";
import type {TownState} from "./state";
import {takeLine} from "./variation";

// Each row follows a different ambition from the first target through
// double and triple service. A hero keeps the same thread across promotions.
const goals={
  Blacksmith:[
    ["I’m saving a broken link from every chain.","I want to know which links give way first.","My first pupil can start with the chain that saved me."],
    ["I’d like to make a blade for wet hands.","The new grip survived a flooded stair.","I’m ready to put my mark on that hilt."],
    ["I’ve drawn up a bench for the apprentices.","I’ve tried my plans against every forge in town.","I have a bench plan ready for my first pupil."],
    ["I want to make hinges that open quietly.","I carry oil and a file for the worst doors.","I can make a silent hinge with my eyes shut now."],
    ["I keep asking the crew where their armour rubs.","I’m cutting cardboard patterns to fit each of us.","I’ve got a fitting book with every shoulder in the guild."],
    ["I collect bent pit nails.","I’ve been melting them down between trips.","There’s enough good iron for a new bell."]
  ],
  Advisor:[
    ["I want to mark the safe turns on our maps.","I’d like to bring a new company home that way.","I’m ready to put the maps in someone else’s hands."],
    ["I keep a list of roofs that creak.","I want to check each old crack for fresh dust.","There’s a roof survey on my desk for the next captain."],
    ["I’d like to teach the signals we use in the dark.","I’m testing a new call for a missing scout.","Even the youngest recruits can tap the whole code now."],
    ["I’d like to sit with families while they wait.","I’ve started sending word from the first landing.","The watch keeps a chair for me beside the message board."],
    ["I’ve been counting how much lamp oil we lose.","I carry a measuring cup in my pack.","I know the cost of a long night down to the last drop."],
    ["I want a record of every lost name.","I’ve copied the marks from the old gates.","I’m ready to read the roll out loud."]
  ],
  Innkeeper:[
    ["I’m collecting a recipe from every crew.","I’ve tried each dish over a pit lamp.","There’s a guild cookbook waiting on my table."],
    ["I want a quiet room for the night watch.","I’ve found blankets thick enough to stop the draught.","I’ve got a key for whoever comes in last."],
    ["I’d like to brew my own ale.","I’m trying a barrel with honey in it.","The first cask has our company’s name on it."],
    ["I’m keeping stories for a winter by the fire.","I’m asking the others how they remember our first trip.","I’ve got enough tales to keep the fire lit till spring."],
    ["I want one table long enough for all of us.","I’ve measured the taproom twice.","There’s a spare place at the end for the next recruit."],
    ["I want to teach someone to bake our black bread.","I’ve kept the starter alive all this time.","The youngest kitchen hand can turn out a better loaf than I can."]
  ]
};

export const serviceGoal=(role:Role,path:number,stage:number)=>goals[role][path]![stage-1]!;

export function farewell(t:TownState,role:Career){
  return takeLine(t,"retirement/farewell",[
    "I left my boots by the door. Tomorrow I’ll walk to the river in them.",
    "That last climb felt short. I kept stopping to look back.",
    "I gave my lamp to the youngest hand. Show them how to trim the wick.",
    "I thought I’d sleep in. Now I want to see the sunrise from up here.",
    "I can hear the gate bell from my window. I’ll still count you all in.",
    "There’s a hole in my pack I won’t have to mend after all."
  ])+(role==="At home"?"":" Next stop, "+role+".");
}

export function reunion(t:TownState,role:Career){
  const lines={
    Innkeeper:["still knows how I take my tea.","saved me the heel of the loaf.","let me lick the spoon while the kitchen was empty.","made us a pot of the old camp stew.","beat me at dice before breakfast.","kept the cork from our first victory supper."],
    Advisor:["left a blank space on the map for me to fill in.","asked me to check the names in the old roll.","kept our first report, spelling mistakes and all.","showed me a letter from our youngest scout.","challenged me to trace the road home blindfolded.","let me sharpen the old desk pen."],
    Blacksmith:["still knows the shape of my hand. The grip fits perfectly.","let me work the bellows until the rain stopped.","showed me a crooked nail from the old gate.","stamped my initials on a buckle.","had me patch the forge apron again.","taught me how to judge the heat by colour."],
    other:["walked me down to the river.","had a new story about our first captain.","took the long way home with me.","showed me a sketch of our old camp.","saved me a seat beside the window.","asked me to stay for another cup."]
  };
  const key=role==="Innkeeper"||role==="Advisor"||role==="Blacksmith"?role:"other";
  return takeLine(t,"retirement/reunion/"+key,lines[key]);
}
