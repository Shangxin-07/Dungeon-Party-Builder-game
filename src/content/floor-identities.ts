import type { FloorDef, PassiveEffect } from "./types";

// Encounter weights, the field guide and expedition rewards share the same source.
const identities: Record<string,NonNullable<FloorDef["identity"]>> = {
  diggings: {
    packs:["rat-swarm","rust-beetles"], part:"iron-ore",
    scene:"A lunch tin still hangs on a peg. Something inside is gnawing through the lid.",
    advice:"Vermin in the abandoned workings. Bring bandages and give the front line armour.",
  },
  warrens: {
    packs:["goblin-band","spider-nest","lurker-web"], part:"spider-silk",
    scene:"A whistle answers another behind the timber props. A net lifts off the dirt.",
    advice:"Fast goblin bands and venomous spiders. Scout for ambushes and bring Cleave or Warren’s Bane.",
  },
  "bone-halls": {
    packs:["wight-and-bones","restless-dead","skeleton-patrol"],part:"votive-silver",
    scene:"Names cut into the vaults begin to sound in the voices of the living.",
    advice:"The dead sap resolve. A cleric, crushing weapons and Dawnfire help end fights quickly.",
  },
  "flooded-shafts": {
    packs:["eel-run","drowned-crew"],part:"eel-hide",
    scene:"The guide rope ends under black water. A lamp drifts past without a hand to hold it.",
    advice:"Water slows the crew. A lone frontliner loses another 4 evasion. Send two up front and avoid fire.",
  },
  "old-delve": {
    packs:["delver-haunt","ore-golem","crystal-brood"],part:"mithril-ore",
    scene:"A bronze registry opens at the party’s footfall. The last shift is still signed in.",
    advice:"Armoured giants and lost delvers guard the old city. Bring holy damage and Crush.",
  },
  "keepers-stair": {
    packs:["stair-wardens","lone-warden","keepers-echoes"],part:"ward-cog",
    scene:"One brass step sinks a finger’s breadth. Far overhead a counterweight slips.",
    advice:"Keeper constructs hold the stairs behind heavy plates. Break armour or use Faultline.",
  },
  "coal-halls": {
    packs:["stoker-gang","lone-stoker","moth-swarm"],part:"black-coke",
    scene:"The furnace doors breathe in sequence. Even the shadows smell of soot.",
    advice:"Smoke steals aim. Fights reaching round three cost 2 extra fatigue. Bring cold magic and fire resistance.",
  },
  glimmering: {
    packs:["stalker-pack","geode-and-wisps","wisp-cloud"],part:"prism-splinter",
    scene:"Every lantern has a twin. One reflection draws a blade before its owner does.",
    advice:"Reflections spoil aim and scatter spells. Pack Precision, holy damage or Shatterglass.",
  },
  "ember-deeps": {
    packs:["ash-wraiths","worm-and-wraiths","crawler-and-wraith"],part:"heart-coal",
    scene:"A hairline crack glows underfoot. Hot ash settles along the seams of every glove.",
    advice:"Ash deals 2 base fire damage each round from round two. Bring Winter armour and physical attackers.",
  },
  kiln: {
    packs:["clinker-wall","drake-and-dancers","golem-and-dancer"],part:"kiln-star",
    scene:"The great hammer falls by itself. Each blow leaves a white star in the mould.",
    advice:"Armoured guards fight under the forge hammer. The hammer deals 5 base fire damage every third round.",
  },
};

export function identify(f: FloorDef): FloorDef {
  const identity = identities[f.id]!;
  if (!f.ground) return {...f,identity};
  const depth = f.depth;
  const bonus = depth<3 ? 0 : depth<8 ? 1 : 2;
  const monsters: PassiveEffect[] = [...f.ground.monsters??[],
    {type:"modifyStat",stat:"attack",amount:bonus},
    {type:"modifyStat",stat:"accuracy",amount:bonus}];
  const heroes: PassiveEffect[] = [...f.ground.heroes??[]];
  if (depth===2) monsters.push({type:"modifyStat",stat:"initiative",amount:1});
  if (depth===3) heroes.push({type:"modifyStat",stat:"resist",amount:-5});
  if (depth===5) monsters.push({type:"modifyStat",stat:"spellPower",amount:3});
  if (depth===6) monsters.push({type:"modifyStat",stat:"armor",amount:1});
  if (depth===7) heroes.push({type:"modifyStat",stat:"accuracy",amount:-3});
  if (depth===8) heroes.push({type:"modifyStat",stat:"spellPower",amount:-2});
  return {...f,identity,ground:{...f.ground,depth,heroes,monsters:monsters.filter(p=>p.type!=="modifyStat" || p.amount!==0)}};
}
