import type { Hero } from "../hero";
import type { Thread } from "./stories";
import type { TownState } from "./state";

// Each row contains action and discovery pairs for Good, Neutral and Evil.
type Row = [string,string,string,string,string,string];
const paths: Record<Thread["key"],Row[]> = {
  farm: [
    ["Feed the gleaners", "We fed six hungry hands. They showed us the furrows.", "Count the sacks", "The sacks came up one short. I followed the chaff.", "Rob the collector", "I lifted his keys. Bastard kept a granary under lock."],
    ["Protect the miller", "The miller spoke once we got him clear.", "Trace the flour", "The millstone still carried a dusting of gold.", "Blackmail the miller", "One word about his false weights and he sang."],
    ["Rescue the ox", "We cut an old ox loose. It walked straight home.", "Follow the cart", "A broken spoke left a mark every yard.", "Hijack the cart", "I made the driver take me to his buyer."],
    ["Water the seedlings", "The dry channel ran again all the way to the plot.", "Test the soil", "Only one passage had black loam.", "Divert the stream", "I dammed their ditch until they showed me the source."],
    ["Shelter the sower", "The sower slept by our fire and drew a map in ash.", "Trade for a sample", "A handful of oats bought me a head of our wheat.", "Rig the auction", "My straw buyer won the harvest for a penny."],
  ],
  kin: [
    ["Escort a stray", "A little one held my hand all the way in.", "Read the paw prints", "I recognised the cook’s three toes.", "Shake down the sentry", "That bloody sentry still owes me. He stepped aside."],
    ["Mend the kiln", "The potter fired a bowl for me.", "Match the glaze", "One kiln still uses that shade of red.", "Steal the mould", "The potter chased me all the way to the table."],
    ["Bring supper", "An onion each bought a room full of smiles.", "Follow the broth", "I knew that pepper from two tunnels away.", "Raid the pantry", "I took their salt. The cook came looking."],
    ["Return a toy", "The owner of a wooden rat showed me the door.", "Study the carvings", "The rats cut in the walls all faced home.", "Fake a clan mark", "A smear of clay got me past the guard."],
    ["Carry a message", "A tired runner trusted me with the supper call.", "Learn the whistle", "Three low notes opened the gate.", "Spy on the runner", "I followed the little sneak through a drain."],
  ],
  debt: [
    ["Stand bail", "A freed debtor named the clerk.", "Balance the books", "Two columns shared one suspicious total.", "Buy a debt", "My new debtor handed over his copy."],
    ["Hide a witness", "She named the vault from behind our shutters.", "Compare signatures", "Only one pen split the downstroke.", "Forge a summons", "The clerk brought the evidence himself."],
    ["Help the courier", "I took the heavy bag and we split the walk.", "Track the post", "Every bill passed the same desk.", "Intercept the mail", "I slit the bag before the courier woke."],
    ["Repay a widow", "She gave me the original receipt.", "Date the wax", "The seal was cast after the sale.", "Bribe the engraver", "He sold me the bastard’s address for a drink."],
    ["Defend the apprentice", "The apprentice kept his job and found the key.", "Catalogue the keys", "One brass tooth matched the lock.", "Pick the vault", "Cheap lock for such an expensive secret."],
  ],
  grave: [
    ["Comfort the mourners", "They heard the spade between hymns.", "Time the digging", "Nine strokes and a pause. Pell’s rhythm.", "Scare the sexton", "I whispered from a crypt. He dropped the key."],
    ["Clear the path", "The bearers took me down the old way.", "Map the plots", "Two plots carried the same number.", "Sell a false plot", "The buyer led me straight to the disputed ground."],
    ["Wash the stones", "Clean marble showed a fresh scrape.", "Read the dates", "One stone had tomorrow’s date.", "Pry out the plaque", "I found the tunnel behind the brass."],
    ["Relieve the watch", "I heard him on the last watch.", "Check the register", "Pell was entered twice in different hands.", "Steal the register", "I pocketed the page the priest wanted buried."],
    ["Plant lilies", "Pell had watered the lilies from below.", "Sift the spoil", "New clay sat on ancient dust.", "Loot the crypt", "I went in for silver and came out covered in bloody clay."],
  ],
  shrine: [
    ["Guide a blind pilgrim", "His cane heard the hollow beneath us.", "Count the echoes", "The shortest echo marked the landing.", "Charge for passage", "My first customer knew a shortcut."],
    ["Relight the lamps", "A child lit the last wick for me.", "Measure the draught", "The flames bent towards a stairwell.", "Steal the lamp oil", "The keeper followed my slick downhill."],
    ["Bandage sore feet", "A pilgrim drew the turn in the dust.", "Study the sandals", "Every sole carried the same grit.", "Tail the keeper", "I slipped in while he changed his shoes."],
    ["Restore the altar", "The mason uncovered a chute.", "Test the slope", "A marble took the same fall.", "Strip the gilding", "Under the gold was a bloody good map."],
    ["Share the water", "The last pilgrim filled my cup at the spring.", "Trace the spring", "Water ran over worn stone.", "Corner the water trade", "I followed my competition to the spring."],
  ],
  ink: [
    ["Credit the copyist", "She showed me her first draft.", "Compare editions", "The oldest index had an extra entry.", "Steal the plates", "The deleted line survived in lead."],
    ["Save the papers", "We dried each page by the fire.", "Analyse the ink", "Charcoal showed through the wash.", "Fake a correction", "My tutor sent a furious reply with directions."],
    ["Teach a reader", "My pupil spotted the inverted letters.", "Decode the margin", "A compass rose hid in the border.", "Cheat at the exam", "The answer sheet had the original diagram."],
    ["Defend a miner", "He showed me his own working copy.", "Survey the slope", "The contours ran uphill to the river.", "Buy the foreman’s silence", "He handed me the survey and left."],
    ["Repair the binding", "We stitched the loose proof back in.", "Check the watermark", "The paper gave away the printer.", "Threaten the printer", "He opened the press before I finished counting."],
  ],
  pay: [
    ["Help a pensioner", "Her payment slip bore our crest.", "Check the payroll", "The sums matched to the last copper.", "Fleece the paymaster", "His purse held a key and damn all else."],
    ["Escort the wounded", "An old guard recognised the flag.", "Retrace the march", "Boot nails marked the last halt.", "Ambush the escort", "The guard traded the route for his boots."],
    ["Stand a watch", "The relief brought a dispatch.", "Decode the orders", "The cipher named a storehouse.", "Impersonate an officer", "A salute got me into the stores."],
    ["Return a medal", "Its owner gave me the captain’s letter.", "Check the ribbons", "A thread of company blue caught on a hinge.", "Pawn the medals", "The fence knew where the flag went."],
    ["Bring bread to camp", "The cook shared the captain’s last errand.", "Audit the rations", "One meal was delivered off the books.", "Rig the dice", "The quartermaster lost his keys to me."],
  ],
  coast: [
    ["Row out to help", "We towed a skiff in by its salty line.", "Read the tide", "The high mark led to a hidden berth.", "Cut the moorings", "Their drifting boat exposed the berth."],
    ["Treat the ferryman", "He showed me the fever run.", "Check the manifests", "The same barrel crossed twice.", "Bribe customs", "The toll man turned his back for a song."],
    ["Patch the sails", "A sailor stitched the route into my cuff.", "Read the flags", "Two yellow flags meant cargo below.", "Fly false colours", "They waved me right through."],
    ["Share fresh water", "The porters offered me a place in line.", "Weigh the cargo", "One cask weighed less than salt should.", "Skim the cargo", "My knife hit wood too soon."],
    ["Warn the boats", "Our beacon brought the last crew in.", "Chart the lights", "Two lights lined up at the tunnel.", "Extort the smugglers", "I demanded a cut. They showed me the goods."],
  ],
  steps: [
    ["Knit for the nursery", "A nurse recognised the stitch.", "Trace the yarn", "The dye came from a single vat.", "Steal the pattern", "I found a delivery note inside the fold."],
    ["Carry blankets", "We followed the night nurse down.", "Check the laundry marks", "The marks matched the Temple linen.", "Rifle the laundry", "I emptied three hampers to find the tag."],
    ["Soothe a child", "A lullaby brought the old porter over.", "Ask about the bell", "The second bell meant a delivery.", "Trick the porter", "I rang twice and he opened up."],
    ["Repair the cradle", "A label survived beneath the runners.", "Read the register", "My entry had a parcel number.", "Lift the keys", "The matron never felt a thing."],
    ["Deliver warm milk", "The milk cart stopped at the store.", "Follow the footprints", "Small wet prints stopped beside a chest.", "Force the chest", "One kick and the hinges gave."],
  ],
  tally: [
    ["Protect the survivors", "A survivor trusted us with his token.", "Match the tool marks", "The same seven cut across three handles.", "Buy a witness", "A round of drinks loosened a tongue."],
    ["Help a widow", "She let me read the last payslip.", "Reconcile the dates", "The sums cleared before the accident.", "Steal the payslips", "I took the lot from under the clerk’s nose."],
    ["Shore up the bend", "The rescue crew got through to the office.", "Study the supports", "The cracked beams bore a warning.", "Break the barricade", "One good shove opened the condemned passage."],
    ["Bring the lamps back", "The lamp keeper remembered the shift.", "Count the lamps", "Seven lamps never came back.", "Lean on the keeper", "He gave up the roster to save his skin."],
    ["Clear the air vent", "A grateful surveyor marked the safe route.", "Trace the airflow", "A draught turned a page behind the wall.", "Sneak through the vent", "I dropped onto the foreman’s desk."],
  ],
  badge: [
    ["Shield the drummer", "The drummer trusted me with the last beat.", "Count the beats", "The third beat signalled withdrawal.", "Steal the drum", "Something rattled inside the rim."],
    ["Escort a veteran", "We walked the retreat together.", "Plot the retreat", "The paths met at a fallen standard.", "Rob the armoury", "A dispatch lay under the spare straps."],
    ["Tend the wounded", "A field medic remembered the call.", "Read the casualty roll", "The rear guard survived the order.", "Forge a discharge", "The adjutant fetched the original orders."],
    ["Reunite the patrol", "They beat the old signal together.", "Test the echo", "The pipes carried the rhythm intact.", "Bait the patrol", "A false alarm drew them out."],
    ["Clear a recruit’s name", "The tribunal reopened both cases.", "Study the insignia", "A dent matched our company stamp.", "Blackmail the captain", "He gave me the evidence to keep his commission."],
  ],
  bell: [
    ["Guide a lost miner", "He heard the answer before I did.", "Count the knots", "Every third knot pointed left.", "Cut in on the signal", "I sent a false call and traced the reply."],
    ["Mend the line", "The other end pulled tight again.", "Test the tension", "A second line ran behind the beam.", "Steal the pulley", "The spare line dropped into my lap."],
    ["Carry a spare lamp", "Its light caught a thread of red.", "Inspect the fibres", "I knew her red winding thread.", "Ransack the rope store", "Her spool was hidden under the counter."],
    ["Take the night watch", "I answered every call until dawn.", "Time the knocks", "The sound travelled up a narrow bore.", "Catch the watch sleeping", "I slipped past the lazy sod."],
    ["Teach the signal", "A new hand sent it down the shaft.", "Map the relays", "The last relay ended at an iron hook.", "Demand a toll", "A climber showed me a way around my own gate."],
  ],
};

export const disposition = (h: Pick<Hero,"alignment">) =>
  h.alignment === "good" ? 0 : h.alignment === "evil" ? 2 : 1;

// The approach also determines who responds after the guild makes its decision.
const replies:Record<Thread["key"],[string,string,string]>={
  farm:["I’ve saved some seed for the neighbours.","I can still tell good grain by the smell.","I’ll be damned if the collector gets a grain."],
  kin:["There’s room at my table for the whole warren.","I’m brushing up on my goblin.","Let the neighbours complain about the noise."],
  debt:["I want to help the next one in debt.","I’m keeping copies of everything I sign.","I’d pay good money to see the bailiff’s face."],
  grave:["I’ll bring flowers on my day off.","I’ve oiled the spade and put it away.","If anyone digs that up again, I’ll bury them too."],
  shrine:["I’ll sweep the steps for the next pilgrim.","I know the way up there by heart now.","Next time the gods can come down to me."],
  ink:["I’ll teach the little ones to read it.","I’ve worn out two nibs already.","Let the scholars bloody well argue over it."],
  pay:["I wish the whole company could be here.","I’ve put the old roll in order.","The captain can choke on his arrears."],
  coast:["I’ll carry medicine again if they need me.","I’ve marked the safe crossings on my chart.","I’m still not paying that bloody toll."],
  steps:["I’ll go back and sit with the little ones.","I can picture the Temple door when I close my eyes.","Those little devils had better remember me."],
  tally:["I’ll walk the families down there myself.","I can trace those cuts in my sleep.","Seven names. Nobody gets to rub them out again."],
  badge:["I’ll stand beside anyone who speaks up.","I remember every word of that order.","The bastard who gave that order can lose some sleep now."],
  bell:["I want every new hand to know the signal.","I’ve checked the line from end to end.","If that bell sticks again I’ll ring it with the foreman’s head."]
};

function route(key:Thread["key"], index:number) {
  const pair = paths[key][index % 5]!;
  const offset = Math.floor(index / 5) * 2;
  return { action:pair[offset]!, discovery:pair[offset+1]!, reply:replies[key][offset/2]! };
}

export function choices(key:Thread["key"], h:Pick<Hero,"alignment">) {
  return paths[key].map((_,i)=>route(key,disposition(h)*5+i));
}

// Bind to the original thread so an heir cannot silently change the approach.
export function chosen(t:TownState,q:Thread) {
  const n=t.sceneCounts?.["story/"+q.who];
  return n!==undefined && Number.isInteger(n) && n>=0 && n<15 ? route(q.key,n) : undefined;
}
