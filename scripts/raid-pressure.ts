// Identical starting defenders and incoming strength, changing only the wall
// and whether the introductory protection still applies.
import { heroNames, library } from "../src/content";
import { createStarterParty } from "../src/sim/hero";
import { indexLibrary } from "../src/sim/library";
import { resolveRaid } from "../src/sim/raid";
import { createRng } from "../src/sim/rng";

const ix = indexLibrary(library);
for (const day of [10, 40]) {
  for (const defence of [15,13,11,9]) {
    let repelled = 0, lostHp = 0;
    for (let seed=1; seed<=100; seed++) {
      const home = createStarterParty(ix,heroNames,createRng(seed),["fighter","fighter","mage","cleric"]);
      const raid = resolveRaid(ix,{day,defence,home,level:1,strength:17,climbed:17,gold:200,targets:[]},createRng(seed+1000));
      repelled += Number(raid.outcome==="repelled");
      for (const h of raid.after) lostHp += Math.max(0,home.find(x=>x.id===h.id)!.hp-h.hp);
    }
    console.log({day,defence,repelled,meanHpLost:lostHp/100});
  }
}
