import {businesses,councilAssignments,workerIndex} from "./localWork";
import {regionV1} from "./region";
import type {TownState} from "./state";
import {livelihoods,villages} from "./villages";

// The three speakers take up the same question from different sides.
// Index by hearings answered so leaving the panel open never spends a story.
const hearings=[
  {
    topic:"Who pays for the lamp oil?",
    worker:"You can tell who walks home after dark. Look for the bruises. Give us a coin from the guild fee for a hand lamp.",
    home:"And who keeps the steps lit till the last hand leaves? Put that coin in the house jar. A good wick lasts a week.",
    market:"Half the price is the little clay bottle. Pool one coin from each house’s savings and buy oil by the barrel."
  },
  {
    topic:"A nail in the heel",
    worker:"A cobbler can tell how far you walk by the nails you lose. Move one gold from the guild fee to the tip for new heels.",
    home:"You should see what a loose nail does to a floorboard. Let the house save one more coin from the fee towards repairs.",
    market:"Every door on a street buying a whole sack of nails? Take one of the two coins each house saves and split a keg."
  },
  {
    topic:"The price of a hot dinner",
    worker:"By the last bell even the stew has a skin. Add a coin from the guild’s share to our tips so we can order ahead.",
    home:"Try keeping a pot hot for three sittings. We could lay in firewood with one more coin from each guild fee.",
    market:"One oven could bake a street’s dinners on the heat left after the bread. Put one coin from each house jar towards the fuel."
  },
  {
    topic:"The last dry cloak",
    worker:"A spare cloak costs a week of wet shoulders. Let the guild spare a coin for the person who went out in the rain.",
    home:"A dripping cloak is a fine way to find every crack in the boards. Give the house one coin from the fee for a drying rail.",
    market:"Save one gold at home and put the other towards a bolt of waxed cloth. Cut the capes together and the scraps will do for hoods."
  },
  {
    topic:"A mark in the tally book",
    worker:"Ever tried to prove you worked a shift after the ink ran? Take one gold off the guild fee and let us buy our own tally sticks.",
    home:"A stick tells you who showed up. It won’t tell you who still owes for the order. The house needs that coin for paper.",
    market:"You can get four order slips out of a single sheet. Spend half the house’s two gold on a common stock and cut it here."
  },
  {
    topic:"The broken handle",
    worker:"A tool handle ought to fit the hand that holds it. Put a coin of the guild fee in our pockets and let us pick our own.",
    home:"A spare handle on a peg saves a whole morning’s work. Let the house keep one more coin from the fee to stock the pegs.",
    market:"Count how many handles sit gathering dust. Take one gold from each house’s savings and keep a single rack by the well."
  }
];

export const councilSceneCount=hearings.length;
type Speaker={name:string;role:string;line:string};
export type CouncilVoices={topic:string;worker:Speaker;home:Speaker;market:Speaker};

export function councilVoices(t:TownState,index:number,assignments=councilAssignments(t)):CouncilVoices{
  const scene=hearings[index%hearings.length]!;
  const places=villages(regionV1(t.regionSeed));
  const visitor=places[index%places.length]!;
  const staffed=assignments.filter(a=>a.status==="Ready");
  const pair=staffed.length?staffed[index%staffed.length]:undefined;
  const hero=pair?.worker??workerIndex(t).ready.values().next().value?.name;
  const owner=pair?.owner??businesses(t).find(b=>b.active)?.owner?.name;
  return {
    topic:scene.topic,
    worker:{name:hero??"Workers’ petition",role:pair?.job??(hero?"Guild delegate":"Read by the clerk"),line:scene.worker},
    home:{name:owner??"Households’ petition",role:owner?"Household business":"Read by the clerk",line:scene.home},
    market:{name:visitor.contact,role:livelihoods[visitor.kind].keeper+" of "+visitor.site.name,line:scene.market}
  };
}
