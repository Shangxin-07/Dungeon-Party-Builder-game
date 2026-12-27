import {defineAbility,defineStatus} from "../types";

export const closeRanksStatus=defineStatus({
  id:"braced-line",name:"Braced",
  passives:[{type:"modifyStat",stat:"armor",amount:3}],
});

export const careerAbilities=[
  defineAbility({
    id:"close-ranks",name:"Close Ranks",verb:"calls the crew into close ranks",
    description:"Once per fight, gives the whole crew +3 armour for 3 turns.",
    target:"all-allies",perFight:1,tags:["formation"],
    effects:[{type:"applyStatus",status:"braced-line",turns:3}],
  }),
  defineAbility({
    id:"check-the-blade",name:"Check the Blade",verb:"breaks {target}’s concentration",
    description:"A weapon hit that can lower attack and spell power by 2 for 3 turns.",
    target:"enemy",cooldown:3,tags:["martial","debuff","damage"],
    effects:[{type:"weaponAttack"},{type:"applyStatus",status:"drained",turns:3}],
  }),
  defineAbility({
    id:"field-stitches",name:"Field Stitches",verb:"stitches up {target}",
    description:"Once per fight, heals a downed ally or one below 35% HP. Restores another 6 HP per turn for 2 turns.",
    target:"ally",perFight:1,tags:["heal","emergency"],
    effects:[{type:"heal",amount:7,scale:0.4},{type:"applyStatus",status:"regenerating",turns:2}],
  }),
  defineAbility({
    id:"ward-round",name:"Ward Round",verb:"makes a round of the wounded",
    description:"Heals the whole crew, including downed allies.",
    target:"all-allies",cost:15,cooldown:3,tags:["heal","holy","spell","aoe"],
    effects:[{type:"heal",amount:5,scale:0.4}],
  }),
  defineAbility({
    id:"cinder-lance",name:"Cinder Lance",verb:"hurls a lance of cinders at {target}",
    description:"Burns a single foe through armour.",
    target:"enemy",cost:9,tags:["spell","fire","damage"],
    effects:[{type:"dealDamage",damageType:"fire",amount:5,scale:0.65}],
  }),
  defineAbility({
    id:"ice-shards",name:"Ice Shards",verb:"rakes {target} with shards of ice",
    description:"Deals cold damage to one foe through armour.",
    target:"enemy",cost:9,tags:["spell","cold","damage"],
    effects:[{type:"dealDamage",damageType:"cold",amount:5,scale:0.65}],
  }),
  defineAbility({
    id:"sleet-storm",name:"Sleet Storm",verb:"calls down a sleet storm",
    description:"Strikes both enemy rows with cold damage through armour.",
    target:"all-enemies",cost:16,tags:["spell","cold","damage","aoe"],
    effects:[{type:"dealDamage",damageType:"cold",amount:4,scale:0.4}],
  }),
  defineAbility({
    id:"fault-line",name:"Fault Line",verb:"finds a weak seam on {target}",
    description:"A weapon hit that can strip 3 armour and 5 evasion for 3 turns.",
    target:"enemy",cooldown:4,tags:["martial","damage","debuff"],
    effects:[{type:"weaponAttack"},{type:"applyStatus",status:"sundered",turns:3},{type:"applyStatus",status:"marked",turns:3}],
  }),
  defineAbility({
    id:"dust-cloud",name:"Dust Cloud",verb:"kicks up a cloud of grit",
    description:"Once per fight against a group, can lower every enemy’s accuracy and initiative by 4 for 2 turns.",
    target:"all-enemies",perFight:1,tags:["martial","debuff","aoe"],
    effects:[{type:"applyStatus",status:"dazed",turns:2}],
  }),
];
