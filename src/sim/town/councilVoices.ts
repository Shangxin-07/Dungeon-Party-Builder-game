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
  },
  {
    topic:"A place for the little ones",
    worker:"I pay a neighbour for the hours between school and the bell. A coin from the fee would see me through.",
    home:"Let the house keep an extra coin and we can put a playpen where you can see it from the bench.",
    market:"Pool one of the two coins from each house. We can staff the old schoolroom until the last parents get back."
  },
  {
    topic:"A turn at the pump",
    worker:"By the time I reach the pump the queue goes round the well. A coin off the fee pays a water carrier.",
    home:"Give the house the extra coin towards a rain barrel. We can keep pump water for drinking.",
    market:"One coin from each house jar would buy a new leather seal. Then you might get a whole bucket in three strokes."
  },
  {
    topic:"The first frost",
    worker:"Ever counted change in mittens? I need a coin from the fee for gloves with fingers.",
    home:"Keep the extra coin here for shutters. That draught finds its way up every sleeve in the room.",
    market:"Put half the house savings towards a common coal order. We can split the cart between us."
  },
  {
    topic:"Whose dog is it?",
    worker:"That dog follows me all the way to work. Let me have a coin from the fee for scraps before it starts on my lunch.",
    home:"It sleeps under our counter. Leave the house another coin to build it a kennel out back.",
    market:"It knows every rat run from here to the grain stores. Pool one coin from each house and feed it at the market."
  },
  {
    topic:"Letters for the last cart",
    worker:"I missed the post again yesterday. Give us a coin out of the fee so we can send a runner.",
    home:"Letters go missing under the orders. With another coin in the jar we could fit a proper letter box.",
    market:"The carter will call at every door for half the two coins you save. Ask her while she’s still here."
  },
  {
    topic:"A seat in the shade",
    worker:"I spend the break looking for somewhere to sit. One more coin in my tips buys a folding stool.",
    home:"We get six people on a good bench. Let the house keep another coin for a bench under the eaves.",
    market:"The old plane tree is big enough for all of us. Pool one coin from each house and lay a seat round the trunk."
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
  // Unstaffed hearings also pass the chair around. Never invite a worker
  // who is away or a householder whose business has closed.
  const workers=pair?[]:[...workerIndex(t).ready.values()];
  const owners=pair?[]:businesses(t).filter(b=>b.active);
  const hero=pair?.worker??workers[index%workers.length]?.name;
  const owner=pair?.owner??owners[index%owners.length]?.owner?.name;
  return {
    topic:scene.topic,
    worker:{name:hero??"Workers’ petition",role:pair?.job??(hero?"Guild delegate":"Read by the clerk"),line:scene.worker},
    home:{name:owner??"Households’ petition",role:owner?"Household business":"Read by the clerk",line:scene.home},
    market:{name:visitor.contact,role:livelihoods[visitor.kind].keeper+" of "+visitor.site.name,line:scene.market}
  };
}
