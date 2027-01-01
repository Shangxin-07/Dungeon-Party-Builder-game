import {hashText} from "../rng";
import type {Village,VillageKind} from "./villages";

// Each livelihood occurs once on a chart. Keep these pools disjoint from
// one another and from the original contacts in villages.ts.
const neighbours={
  fishing:{role:"Ferry keeper",names:["Dorrit","Jem","Rafe","Mabli"]},
  stronghold:{role:"Bell ringer",names:["Enid","Edwin","Iona","Silas"]},
  logging:{role:"Carpenter",names:["Alys","Walter","Della","Rowan"]},
  hospice:{role:"Hosteller",names:["Isla","Jasper","Alma","Giles"]},
  farming:{role:"Baker",names:["Emmett","Ruth","Hettie","Martin"]}
} as const;

export function villageVoices(v:Village){
  const {role,names}=neighbours[v.kind];
  const neighbour=names[hashText("neighbour/1/"+v.site.name)%names.length]!;
  return {keeper:v.contact,neighbour,role};
}

// The turn number identifies a pair of requests in a remembered visit.
// Keep the order stable so recalling a choice gives the original words.
export const storyCount=6;
type Request=[keeper:string,keeperTask:string,neighbour:string,neighbourTask:string];
const requests={
  fishing:[
    ["Help me teach the apprentices to mend a net by feel. They’ll have to do it in the dark.",
      "taught the apprentices to mend nets by feel",
      "I need listeners along the bend to find out where folk can’t hear the ferry bell.",
      "charted the reaches of the ferry bell"],
    ["Haul the old seine out with me. I want to lay it flat and find every torn mesh.",
      "spread the seine out to find the tears",
      "Our landing is deep in river mud. Lend me a hand digging the steps clear.",
      "dug the ferry steps out of the mud"],
    ["I’ve got three boats claiming the same nets. Help me match the knots to the makers.",
      "traced the disputed nets by their knots",
      "I want to try the crossing with each of the new ferrymen. Will you take the other oar?",
      "took the oars with the new ferrymen"],
    ["Come out with me and sound the gravel beds. I keep losing sinkers off the same net.",
      "sounded the gravel beds for the fishing boats",
      "The market carts jam up the lane. Help me mark a turning place on each bank.",
      "marked turning places for the market carts"],
    ["I need hands to stretch my new lines. They’ll twist if I put them away like this.",
      "stretched the new fishing lines",
      "I promised the hill families a crossing for their sheep. Help me coax the flock aboard.",
      "coaxed the hill flocks aboard the ferry"],
    ["Will you drag the shallows with me? There’s enough lost net down there to catch a boat.",
      "dragged lost nets out of the shallows",
      "I’d like to take the children across in small groups and show them how to sit in a boat.",
      "showed the children how to ride the ferry"]
  ],
  stronghold:[
    ["Stand in for my watch while I take the new guards round the boundary stones.",
      "stood watch during the boundary walk",
      "I want to try the shift bells from every street. Half the lower town came up an hour early.",
      "tested the shift bells in the lower streets"],
    ["I need a hand lifting the gate off its pins. The bottom edge scrapes the cobbles.",
      "lifted the gate clear of the cobbles",
      "Our old folk stop for breath on the climb. Help me move the spare benches up the steps.",
      "carried benches up the steps for the old folk"],
    ["Walk the wall with me at dusk. I want to see which stretches the lanterns miss.",
      "found the dark stretches of the wall",
      "I’m teaching the quarry children the peal for a wedding. We could use a few steady hands.",
      "helped the quarry children ring a wedding peal"],
    ["I’d like a few unfamiliar faces to test my sentries. See how far you get without a pass.",
      "put the sentries to the test",
      "Help me guide the pack trains through the square. We’re giving the mule boys a day off.",
      "guided the mule trains through the square"],
    ["My guards reckon a laden cart can turn inside the gate. Help me settle the bet.",
      "tested the turn inside the gate with a loaded cart",
      "I need readers for the letters from the mines. Some families have waited a month for news.",
      "read the miners’ letters aloud to their families"],
    ["I want the armoury sorted by size. Last drill my shortest guard couldn’t see out of his helm.",
      "sorted the guards’ armour by size",
      "Walk the old quarry path with me. We’ll clear the loose stones so the handcarts can get through.",
      "cleared the old quarry path for handcarts"]
  ],
  logging:[
    ["I’ve got a pine too broad for my bench. Help me turn it between cuts.",
      "turned the great pine between cuts",
      "The school benches wobble. I need someone to hold each one level while I trim the legs.",
      "steadied the wobbly school benches"],
    ["I want to give every apprentice a turn on the long saw. Will you take the other end?",
      "worked the long saw with the apprentices",
      "Help me hang the meeting hall doors again. At present the whole village has to go in sideways.",
      "rehung the meeting hall doors"],
    ["Come through the stacks with me. I need the warped boards out before the buyers see them.",
      "pulled the warped boards from the stacks",
      "Our footbridge rattles under the goats. Come along and brace the deck while I tighten the pegs.",
      "braced the footbridge for repairs"],
    ["Help me clear the sawpit. I’ve been standing knee deep in my own sawdust.",
      "shovelled the sawpit clear",
      "I’d like to lower the handles on the village pumps so the little ones can reach.",
      "lowered the pump handles for the children"],
    ["I need a fresh pair of eyes on the tally. Two rafts came in with the same mark.",
      "checked the tally of the two rafts",
      "Will you help me shift the market stalls? The cloth sellers have had the shady side for years.",
      "gave the market stalls a fair turn in the shade"],
    ["Walk the haul road with me and mark the bends too tight for a full-length trunk.",
      "marked the tight bends on the haul road",
      "Our burial cart pulls to the left. I need help taking off the wheels and truing the axle.",
      "straightened the axle on the burial cart"]
  ],
  hospice:[
    ["Sort the roots with me in daylight. Once they dry, even I have trouble telling them apart.",
      "sorted the roots before they dried",
      "I’d like to move the light sleepers away from the chapel bells. Help me carry their beds.",
      "moved the beds away from the chapel bells"],
    ["I need someone to turn the drying racks while I go out with the herb gatherers.",
      "turned the herb racks for the gatherers",
      "The pilgrims left a heap of odd boots. Help me match them up for the barefoot arrivals.",
      "paired up boots for the barefoot pilgrims"],
    ["Come weed the physic garden with me. The mint has designs on the whole hillside.",
      "cleared the mint out of the physic garden",
      "I promised the families a quiet place to eat together. Lend me a hand clearing the little cloister.",
      "cleared a quiet place for families in the cloister"],
    ["I want a second copy of my remedy book. Can you read the old one aloud while I write?",
      "read the remedy book aloud for copying",
      "Walk with me to the fork. We’ll turn the fingerposts so folk can read them coming downhill.",
      "turned the fingerposts towards the downhill path"],
    ["My glowcaps like the dark. Help me try the shutters in every room of the old wing.",
      "checked the old shutters for chinks of light",
      "We’ve taken in a choir. I could use another pair of hands airing the spare blankets.",
      "aired spare blankets for the travelling choir"],
    ["I’ve a class of novices who need to practise carrying a litter. Will you take turns riding in it?",
      "rode in the novices’ practice litter",
      "I’m giving the night porters a rest. Will you sit at the door and welcome the latecomers?",
      "took a night at the hospice door"]
  ],
  farming:[
    ["I need the mill race raked clear. There’s a whole hedge caught against the grate.",
      "raked the hedge out of the mill race",
      "Help me sweep out the village oven and check the arch for loose bricks.",
      "helped inspect the village oven"],
    ["Would you hold the lantern while I check the teeth on both mill gears?",
      "held the lantern for the mill gear inspection",
      "I’m teaching the schoolchildren to shape a loaf. I need a hand at each table.",
      "taught the schoolchildren to shape loaves"],
    ["I’d like the grain sacks sorted by farm. Last week two brothers took each other’s barley.",
      "sorted the sacks of grain by farm",
      "Come round the outlying cottages with me. The folk who can’t walk to market still need their bread.",
      "carried bread to the outlying cottages"],
    ["Help me set the gap between the stones. The last batch of flour felt like beach sand.",
      "reset the gap between the millstones",
      "I need a second judge for the pie contest. I’m related to half the entrants.",
      "helped judge the village pie contest"],
    ["The scales disagree by a fistful per sack. Help me check my weights against the smith’s.",
      "checked the mill weights at the forge",
      "Our oven queue starts before dawn. Will you visit each household and agree a baking time?",
      "agreed baking times with each household"],
    ["I can hear the mice laughing in the walls. Help me move the bins and find their runs.",
      "tracked the mice behind the grain bins",
      "I want the feast tables in the square this year. Help me carry them out of the hall.",
      "carried the feast tables into the square"]
  ]
} satisfies Record<VillageKind,Request[]&{length:typeof storyCount}>;

export function villageStory(v:Village,index:number){
  const offset=hashText("village-story/1/"+v.site.name+"/"+v.kind)%storyCount;
  const [keeper,keeperTask,neighbour,neighbourTask]=requests[v.kind][(offset+index%storyCount)%storyCount]!;
  return {keeper,keeperTask,neighbour,neighbourTask};
}
