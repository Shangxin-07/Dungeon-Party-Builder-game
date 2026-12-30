import { alternatives, stories, type Episode, type StoryId } from "./leaveStories";

// Append only. A path number in a save identifies the whole episode.
// The original and (where present) alternate editions occupy the first slots.
const farewell = (ask:string,home:string,after:string):Episode =>
  ["My {kin} is dying. "+ask,home,"",after];
const friend = (ask:string,home:string,missed:string,after:string):Episode =>
  ["My friend{who} "+ask,home,missed,after];
const exam = (ask:string,home:string,missed:string,after:string):Episode =>
  [ask,"I passed. "+home,missed,after];

const additions:Record<StoryId,Episode[]>={
  "last-voice":[
    farewell("The house is too quiet.","I talked about the weather until the lamps went out.","I still save up little bits of news."),
    farewell("I want to say goodnight.","I heard my childhood name one last time.","I wrote it inside my collar."),
    farewell("I promised to describe the sea.","I got as far as the gulls. We both hated the bloody gulls.","A shell arrived with the funeral notice."),
    farewell("They say my voice might carry through the fever.","At the sound of my voice those fingers stopped picking at the sheet.","I’ve kept the little brass bed bell.")
  ],
  "last-chapter":[
    farewell("We have one detective story left.","We accused the same man. Both wrong.","The bookmark was a list of suspects."),
    farewell("I need to fetch the big book of beasts.","We made all the noises. Even the nurse joined in.","I found a dragon drawn on the flyleaf."),
    farewell("There’s a poem we read every winter.","I had to finish it from memory.","The missing page was folded in my coat."),
    farewell("We’re halfway through a voyage.","I read until the ship reached home.","The map came back with our harbour circled.")
  ],
  unsaid:[
    farewell("I need to own up about the fire.","My {kin} knew. All those years.","I can smell woodsmoke again without flinching."),
    farewell("I want to say I’m proud.","I said it twice. Once for each of us.","I found my first pay slip in a little frame."),
    farewell("I owe an apology for leaving.","I was told to stop apologising and put the kettle on.","I brought the kettle back."),
    farewell("I’ve never said thank you for the fees.","We counted what those lessons bought me.","My old slate arrived. I’ve put it to use."),
    farewell("We haven’t spoken since the quarrel.","Neither of us could remember who started it.","I opened the letters I’d sent back.")
  ],
  "last-song":[
    farewell("I’ve been asked to bring the fiddle.","I played very softly. One foot kept time under the quilt.","The bow still has a strand of grey wool on it."),
    farewell("We always sang the harvest round together.","I sang both parts and missed every entrance.","The neighbours finished the round at the gate."),
    farewell("I want to sing the old lullaby back.","It worked. I sat there long after the breathing slowed.","I caught myself rocking on the bench."),
    farewell("I’ve found the tune from home.","We hummed through the bits we didn’t know.","Someone left a little pipe on my pillow.")
  ],
  stars:[
    farewell("I want to move the bed to the window.","We watched the evening star come up between two chimneys.","I can find it from the yard too."),
    farewell("There’s a comet tonight.","We waited under three blankets. One bright streak was enough.","A sketch of its tail came with the blankets."),
    farewell("I promised to find the Hunter.","We drew the belt in frost on the pane.","I keep seeing those three dots."),
    farewell("I’m taking my little brass telescope.","We saw the edge of the moon together.","The lens cap has our initials inside."),
    farewell("I want one last dawn together.","We watched the last star fade into the pink.","I take the dawn watch when I can.")
  ],
  stones:[
    farewell("We still have a game laid out.","I lost in two moves. That trap was weeks in the making.","I’ve kept the board as we left it."),
    farewell("I’m bringing the river pebbles.","We sorted them by touch like we used to.","The smoothest one sits under my thumb."),
    farewell("I promised a match with the red pieces.","We played until neither of us could see the colours.","I found the red king wrapped in linen."),
    farewell("There’s one trick I never learnt.","My {kin} moved my hand through the winning turn.","I taught it to a recruit today."),
    farewell("We always played for buttons.","I went home with my cuffs undone.","The buttons came back sewn to a little bag.")
  ],
  bread:[
    farewell("I promised to learn the thin travelling loaf.","We rolled it until the table showed through.","A month on the road and it still snaps clean."),
    farewell("I need to learn the festival braid.","Those hands could still do all six strands.","My first braid came out shaped like a boot."),
    farewell("I promised to bake the dark loaf.","We broke the heel off while it was hot.","I’ve put the old tin over the stove."),
    farewell("I need to know which seeds go in the rolls.","Caraway. I’d have sworn it was fennel.","A little paper twist of seeds fell out of the recipe book.")
  ],
  roof:[
    friend("has a leak above the cradle.","We traced it with a jug of water.","The cradle’s in the kitchen now.","A dry scrap of ceiling paper arrived marked ‘proof’."),
    friend("needs help laying turf on the roof.","We planted thyme along the ridge.","I missed the turf cart.","The kitchen smells of thyme whenever it rains."),
    friend("has a stork nesting on a loose tile.","We built a platform round the eggs.","I never got up the ladder.","Three beaks in a sketch. All present."),
    friend("wants a skylight over the loom.","We caught the last sunlight on the blue wool.","The glass went in without me.","A strip of sky blue cloth came today.")
  ],
  bakery:[
    friend("needs an oven door fitted before opening.","We hung it twice. I’d put the latch inside.","I still have the spare hinge.","The first pie has a pastry hinge."),
    friend("wants me to paint the new bakery sign.","We painted a loaf you can see from the bridge.","They opened under a bare board.","I’ve been paid in buns and blue paint."),
    friend("needs a dawn bell for opening day.","We woke every dog in the lane.","I slept through the opening.","A dog biscuit came with my breakfast."),
    friend("has a new bakery and no shelves.","We fitted racks right up to the rafters.","The loaves cooled on chairs.","I’ve been asked to build a taller ladder.")
  ],
  wedding:[
    friend("wants me to carry the rings.","I kept checking my pockets through the vows.","I sent the rings by runner.","A velvet pouch came back full of sugared nuts."),
    friend("needs a driver for the wedding cart.","The mare took us straight to the feast.","They had to walk to the wedding.","There’s a white ribbon on my harness."),
    friend("asked me to make the wedding toast.","I forgot the speech and told them how we met.","Someone read my notes aloud.","My speech is on the back of their wedding picture."),
    friend("wants a dance partner at the wedding.","We invented a step to cover a stumble.","I missed the first dance.","They’re calling our step the Guild Limp."),
    friend("needs flowers for the wedding arch.","We wove in rosemary. My hands still smell of it.","I sent my basket with the gardener.","A sprig from the arch is rooting in my mug.")
  ],
  cart:[
    friend("has snapped an axle on market road.","We used a gatepost. The gate came too.","The cart spent the night in the ditch.","I owe a farmer a post."),
    friend("is fitting a brake to the hill cart.","We stopped an inch from the duck pond.","I missed the downhill trial.","The ducks have been sent my apologies."),
    friend("needs a wheel trued before the fair.","We found the wobble by chalking the rim.","The fair went on without the cart.","A perfect chalk circle arrived on a plank."),
    friend("needs the cart widened for a piano.","We brought the piano home one note at a time.","I couldn’t help with the piano.","I found a tuning fork among my tools.")
  ],
  ferry:[
    friend("needs a landing built at low water.","We got the last nail in underwater.","I missed the tide.","The tide mark is exactly knee high."),
    friend("is sewing a new ferry awning.","We tested it with a bucket. I picked the wrong side.","They left without any shade.","I’ve been sent a very small matching hat."),
    friend("needs someone to sound the ferry channel.","I found a sandbar with both boots.","I missed the sounding boat.","The new chart has my boots on it."),
    friend("is taking sheep across on the ferry.","We landed with one more lamb than we started with.","They managed the crossing alone.","They named the lamb Captain.")
  ],
  mill:[
    friend("has a pond full of reeds above the mill.","We cleared a path wide enough for a swan.","The wheel stood still all day.","A reed whistle turned up in my flour."),
    friend("needs help lifting a millstone.","We got it level on a bed of peas.","The lifting crew left before I could help.","I’ve been paid in pea flour."),
    friend("wants to catch the mill thief.","It was a badger with a white nose.","I missed the stakeout.","The mill now has a badger door."),
    friend("needs the mill sails patched.","We ran out of canvas and used my shirt.","The sails came down without me.","I can see my sleeve from here.")
  ],
  sheep:[
    friend("needs help shearing the black ram.","I held him. He held my apron.","I missed shearing day.","My new socks are black."),
    friend("has lost a lamb in the brambles.","We followed the bell and came out scratched to bits.","I heard the searchers come back.","A thorn came with a tuft of wool."),
    friend("wants a dry pen before lambing.","We roofed it just as the first ewe lay down.","I still have the straw.","There are twins in the new pen."),
    friend("is dipping the flock.","I went in before the sheep did.","The dipping pool is empty again.","I’m told my coat is free of fleas.")
  ],
  moving:[
    friend("needs a wardrobe taken upstairs.","We took the stairs out instead.","The wardrobe stayed in the yard.","The stairs are back in. Mostly."),
    friend("has a new room and a stubborn stove.","We carried it in pieces and had a screw left over.","I missed the stove cart.","The screw was for the kettle."),
    friend("needs help moving a hive.","We waited till dusk and walked very slowly.","The bees left without me.","Honey from the new garden arrived."),
    friend("wants help settling a cat into new lodgings.","We moved the cat three times.","I never made it to the new house.","The cat has chosen the old landlord.")
  ],
  honey:[
    friend("wants help cutting comb.","We ate the crooked pieces.","I missed the comb cutting.","A perfectly square piece arrived for inspection."),
    friend("is making candles from the wax.","We dipped them till our arms ached.","I missed the last dip.","My candle smells like summer."),
    friend("has a swarm in a pear tree.","We shook it into a basket with six pears.","The swarm moved on.","A pear arrived in a little veil."),
    friend("is entering honey at the fair.","We won a spoon for the palest jar.","I missed the judging.","The spoon has been licked clean.")
  ],
  letters:[
    friend("wants to read a road sign alone.","We walked all the way to the next sign too.","I missed our reading walk.","A map came with every road labelled."),
    friend("is writing a shopping list unaided.","We bought everything. Even the full stop, in peppercorns.","I never saw the list.","My name was added under ‘good things’."),
    friend("has a letter to read in private.","I helped with two words and waited outside.","I couldn’t help with the hard words.","An envelope came addressed in a very steady hand."),
    friend("wants to practise writing in sand.","We filled the whole bank before the tide turned.","The river wiped the slate clean without me.","A little bag of sand arrived with a quill.")
  ],
  bridge:[
    friend("wants to count the planks as we cross.","At forty we started laughing and had to go back.","I missed our count.","Forty-seven. The number came on a postcard."),
    friend("is painting the footbridge rails.","We met in the middle with different greens.","I never opened my tin.","The middle is striped now."),
    friend("wants to watch the sunrise from the bridge.","We stood there until the mist caught fire.","I saw the sunrise from the wrong hill.","A little orange sketch came today."),
    friend("needs someone to test the new rope bridge.","We crawled across. It still counts.","The test went ahead without me.","A knot from the old rope came by post.")
  ],
  kites:[
    friend("is trying a kite with no tail.","We caught it on the third cartwheel.","I missed the flight.","A tail has been ordered."),
    friend("wants to send a message up a kite string.","The note flew right up into a cloud.","My message stayed in my pocket.","It came back damp and smelling of sheep."),
    friend("has made a kite that hums.","Every cow in the valley answered.","I heard the cows from town.","The reed that made the noise came loose. It’s mine now."),
    friend("has entered a night kite contest.","We tied on glow beetles. They left in formation.","I missed the night launch.","The judges gave us a jar of runners-up.")
  ],
  orchard:[
    friend("is trying a graft on the old pear tree.","We bound the cut with my good scarf.","I missed the grafting.","There’s a bud above the knot."),
    friend("needs help scaring birds off the cherries.","We made a scarecrow in my spare shirt.","The birds got the cherries.","A robin has nested in my pocket."),
    friend("wants to press windfalls for cider.","We spent an hour fishing my buckle out.","They pressed the lot before I got there.","The first bottle came wearing my belt."),
    friend("is naming a new plum.","We settled on Purple Thumb.","I missed the tasting.","Someone sent me the label. It’s a thumbprint.")
  ],
  flute:[
    friend("wants to play a duet at the ford.","We used the echo for a third part.","The ford heard a solo.","The third part has been written out for me."),
    friend("has made a pipe out of elder.","We bored one hole too many and stopped it with wax.","I missed the carving.","The wax melted halfway through a jig."),
    friend("needs someone to turn pages at a recital.","I turned two. We skipped the difficult bit.","I still have the spare score.","There’s a large number on every page now."),
    friend("is teaching the little ones flute.","I taught them where to put their thumbs.","I missed the lesson.","A tiny pupil wrote to correct my grip.")
  ],
  dog:[
    friend("needs a ramp for the old dog.","We tested it on all fours.","The dog slept downstairs.","The cat charges a toll halfway up."),
    friend("has lost the dog’s favourite ball.","We found eleven under the dresser.","I missed the search.","One ball came here by mistake. I have a visitor."),
    friend("is entering the dog in the village show.","We won longest nap.","I missed the judging ring.","The ribbon has teeth marks."),
    friend("needs help bathing the dog.","The dog stayed dry. We did our best.","I still have the soap.","A very muddy paw signed the letter.")
  ],
  pottery:[
    friend("wants to throw a matching pair of cups.","One for tea and one for a very thirsty guest.","I missed our turn at the wheel.","The smaller cup fits inside the other."),
    friend("has mixed a new glaze.","My blue bowl came out red.","I never saw the kiln opened.","The recipe now says ‘surprise’."),
    friend("wants clay from the river bend.","We came home an inch taller in the soles.","I missed the digging.","There’s a tile with my heel in it."),
    friend("needs lids fitted to six jars.","We put little birds on the knobs.","The jars went off uncovered.","The largest bird whistles when the jar gets warm.")
  ],
  lanterns:[
    friend("is cutting shadows for the lantern walk.","My rabbit looked like a bishop.","I missed the procession.","The bishop wants a rabbit too."),
    friend("needs a lamp for the jetty.","We caught the last boat with our light.","I never reached the jetty.","The ferryman left oil for a year."),
    friend("is hanging lanterns in the plum trees.","We spent the evening untangling ribbons.","The trees were dark by the time I got there.","One paper plum was saved for me."),
    friend("is making a lantern that turns.","We got six horses galloping round the ceiling.","I missed the lighting.","A seventh horse arrived for my wall.")
  ],
  swim:[
    friend("wants a race to the willow.","I lost to a very determined duck.","I missed the start.","A feather came with the results."),
    friend("needs a partner for a night swim.","We followed the moon all the way across.","I watched the moon from the yard.","A silver button came from the far bank."),
    friend("wants to try diving for stones.","We came up with somebody’s spectacles.","The stones stayed under water.","The schoolmaster can read again."),
    friend("is learning the backstroke.","I steered from the bank with a long stick.","I missed the practice.","There’s a bruise the shape of a willow branch.")
  ],
  quilt:[
    friend("is piecing a quilt from old maps.","We put the pass near the warm end.","I still have my square of coast.","I can sleep under my home town."),
    friend("needs a border on the wedding quilt.","We stitched both family names down the sides.","I missed the sewing circle.","There’s room for another name at the foot."),
    friend("wants help stuffing a winter quilt.","We’ll be picking feathers out of our tea for weeks.","I missed the stuffing.","A feather escaped from the envelope."),
    friend("is dyeing quilt squares with onion skins.","We got every shade of soup.","The dye went cold before I got there.","A yellow square came wrapped round an onion.")
  ],
  survey:[
    exam("They’re testing us on boundary stones.","I found a marker under a goose.","I missed the boundary walk.","The goose is marked as a hazard."),
    exam("I’ve a chance at a surveyor’s chain today.","We measured the hall to within a thumb.","They rolled up the chain without me.","They’ve asked me to measure the yard."),
    exam("The survey trial is across a ravine.","I worked out the width with two sticks.","I missed the climb.","My sticks are on the examiner’s desk."),
    exam("I’m up for the night survey.","I found north with a puddle and a star.","I missed the night test.","My chart has a silver star on it."),
    exam("I need to sit the levelling paper.","I proved the floor sloped towards the clerk.","I missed the paper.","The clerk sent me a runaway pencil.")
  ],
  healing:[
    exam("I’ve a healer’s trial in bandaging.","I wrapped an egg without breaking it.","I missed the bandage trial.","They sent the egg back hard boiled."),
    exam("They’re testing healers on poisonous weeds.","I spotted the wrong root in the soup.","I missed the herb test.","The cook wants a lesson."),
    exam("My first aid trial is a stretcher carry.","I brought the examiner down three flights asleep.","I missed the carry.","I’ve been asked to teach the knots."),
    exam("They’re examining healers on pulse and fever.","I caught the examiner tapping a second beat.","I missed the fever ward round.","I’ve a little sandglass for counting now."),
    exam("I’m sitting the wound stitching test.","My pigskin purse held water.","I missed the stitching test.","The purse holds exactly six coppers.")
  ],
  clerk:[
    exam("I’ve a clerk’s trial in spotting forgeries.","I found two false seals on my own summons.","I missed the seal test.","A genuine summons arrived for work."),
    exam("I’m sitting the counting house test.","I balanced the books with a missing bead.","I missed the count.","They sent the missing bead in my pay."),
    exam("The clerks are testing shorthand.","I kept up with the auctioneer.","I missed the dictation.","He wants me at his next sale."),
    exam("I’m taking the archive exam.","I found a deed filed under the horse’s name.","I missed the archive trial.","The horse is now cross-referenced.")
  ],
  metal:[
    exam("I’ve a grading trial by sound.","I picked the cracked bell blindfolded.","I missed the ringing test.","I’ve kept the little testing hammer."),
    exam("The assay office is testing silver graders.","I found brass under a silver rim.","I missed the assay.","They paid me with a coin I tested twice."),
    exam("I need to sit the smiths’ spark test.","One yellow shower gave the steel away.","I missed the grindstone trial.","My apron is full of little stars."),
    exam("The graders are testing ore samples.","I found tin in the sweepings.","I missed the ore test.","I’ve been sent a broom with my grade on it.")
  ],
  pilot:[
    exam("My river trial is at ebb tide.","I slipped over the bar with a finger to spare.","I missed the ebb.","The pilot gave me the sounding line."),
    exam("I’ve a pilot’s trial under the low bridge.","I got the mast down just in time.","I missed the bridge run.","I’ve a splinter from the arch."),
    exam("The pilot test is a night landing.","I brought us in by the smell of malt.","I missed the dark tide.","The brewery sent a barrel."),
    exam("They’re testing pilots in the rapids.","I read the still patch behind the rock.","I missed the rapids.","They’ve named the rock after the other candidate."),
    exam("I’m taking the towboat trial.","I turned three barges in the basin.","The tow left without me.","My licence came tied with a tow hitch.")
  ],
  bells:[
    exam("The bell trial is a silent one.","I kept time with the clappers tied.","I missed the silent trial.","I’m on the wedding rota now."),
    exam("I’ve a change ringing test.","I caught the missing beat when the tenor stopped.","I missed my change.","They’ve pencilled me in for a wedding."),
    exam("The ringers want me to try the great bell.","It lifted me a foot off the boards.","I missed the great bell trial.","There’s a wedding rope cut to my height."),
    exam("I’ve a trial on the handbells.","I rang two parts with one hand.","The handbells went back in the box.","A wedding invitation came with a tiny bell.")
  ],
  dyes:[
    exam("They want a dyer who can match moss.","I matched three greens on one stone.","I missed the green test.","The guild sent me a fourth shade."),
    exam("The dye trial is a wash test.","My red stayed put in boiling water.","I missed the wash.","The examiner’s white gloves are still white."),
    exam("I’m sitting the dyers’ indigo trial.","The cloth turned blue as I lifted it.","I missed the vat opening.","My fingers are still blue too."),
    exam("I’ve a trial fixing black dye.","I matched a raven’s wing.","I missed the black vat.","A tailor wants six yards by winter.")
  ],
  interpreter:[
    exam("They’re testing interpreters at the fish auction.","I kept up through three dialects and a fight.","I missed the auction.","I know five new words for a cheat."),
    exam("I’m taking the court sign trial.","I gave the whole oath without a sound.","I missed the signing session.","My first client waved across the square."),
    exam("The interpreters want a treaty read aloud.","I caught the difference between lend and give.","I missed the reading.","The clerk sent a very careful thank you."),
    exam("I’m translating a witness account for my test.","I got the joke across and the judge laughed.","I missed the hearing.","The judge wants the joke written down."),
    exam("The guild is testing mountain speech.","I named all nine kinds of snow.","I missed the mountain test.","A guide wrote to say there’s a tenth.")
  ],
  "temple-door":[
    ["They’re replacing the Temple knocker I used to reach on tiptoe.","They let me knock one last time.","The new one was up already.","I’ve been given the brass ring."],
    ["I promised to paint the Temple door.","We left a patch of the old blue inside.","The paint dried without me.","Someone saved a flake of blue."],
    ["They found names under the Temple threshold.","Mine was spelt wrong even then.","The sill went back down.","I’ve a rubbing of the mistake."],
    ["They’re oiling the old Temple hinges.","I talked them into keeping one squeak.","I missed the last creak.","I can hear it from the steps."],
    ["The Temple children want a little door of their own.","I cut the arch to the tallest child.","I missed the fitting.","They’ve sent me a very small key."]
  ],
  "father-tally":[
    ["I want to find my father’s first shift in the rolls.","One half day. Paid in boots.","They locked the rolls away.","The clerk sent a drawing of the boots."],
    ["The mine is returning old tally discs.","I knew my father’s by the bent edge.","I missed the handout.","The disc arrived on a string."],
    ["I’m tracing my father’s crew on the pay board.","I found nine names under the chalk.","They scrubbed the board.","I have a list of nine addresses now."],
    ["They’re opening the old pay chest.","My father had left a penny unclaimed.","The chest went back into storage.","The penny is sewn into my cuff."],
    ["I’ve been asked to copy my father’s tally mark.","I had to use my left hand.","They took a stamp instead.","The stamp came back to me."]
  ],
  lantern:[
    ["It’s glowworm night in the warren.","We followed the lights home barefoot.","I missed the glowworms.","A tiny green bead came from home."],
    ["I promised the warren a lamp made of ice.","It lasted till the last dance.","The ice melted here.","They’ve saved me a winter dance."],
    ["They need a light in the old burrow entrance.","My lamp showed up a second passage.","I missed the lighting.","There’s a new map of home."],
    ["The little ones are making mushroom lamps.","Mine looked like a turnip.","I missed the carving.","I’ve been sent turnip seeds."],
    ["I want to lead the lantern crawl underground.","I took the short way and came out last.","They crawled without me.","They’ve named the long way after me."]
  ],
  pumpkin:[
    ["We’re hollowing out the biggest pumpkin.","Two of us fit inside.","They cut it up before I arrived.","I’ve got a jar of the roof."],
    ["I want to judge pumpkin pies.","I gave my vote to the burnt one.","I missed the tasting.","The winning crust was meant to be black."],
    ["They’re rolling pumpkins down the lane.","Mine turned left at the inn.","I missed the race.","The inn has soup for a week."],
    ["I’m carving a pumpkin face for the gate.","It looks just like the mayor.","The pumpkins went soft.","The mayor wants a smaller nose."]
  ],
  geese:[
    ["I’m counting geese on the marsh.","I lost count when they turned round.","I missed the flock.","The count came back as ‘plenty’."],
    ["I want to hear the first geese at dawn.","One called before the sun rose.","I slept through their arrival.","I know what wakes me now."],
    ["A goose with a brass ring is back.","I read the number through a borrowed glass.","It flew before I got there.","It came from beyond the pass."],
    ["I promised to sketch the nesting geese.","I drew very fast and ran faster.","The nests are empty now.","My best sketch is a beak."],
    ["I’m helping the goslings cross the road.","We stopped six wagons for four birds.","I missed the crossing.","The carters made a little sign."]
  ],
  daffodils:[
    ["I’m dividing bulbs by the cemetery wall.","We filled every gap but one.","I missed the planting.","A late bulb filled the gap."],
    ["I want to put flowers on unmarked graves.","We ran out and folded yellow paper.","I kept my bunch in water.","Someone left a paper flower for me."],
    ["I’m taking the first daffodil to the old sexton.","We sat in the sun and named the rows.","The bloom faded here.","The sexton sent a plan of the beds."],
    ["The burial path needs clearing before the flowers open.","I worked round every shoot.","I missed the clearing.","The path winds like a river now."]
  ],
  tutor:[
    ["My tutor{who} wants a rematch at draughts.","I won. I had to show my working.","I missed the match.","A better move arrived in red ink."],
    ["My tutor{who} found my first essay.","We read it with the door shut.","I missed the reading.","I finally got a passing mark."],
    ["I’m helping my tutor{who} move the library.","We stopped to read every third book.","I missed the book cart.","My favourite volume arrived folded open."],
    ["My tutor{who} wants me to teach a lesson.","I wrote the date wrong. They loved me.","I missed the class.","I’ve been set homework."],
    ["My tutor{who} has a new theory about tides.","We got our ankles wet disproving it.","I missed high water.","The revised theory is shorter."]
  ],
  "bells-walk":[
    ["I want to polish the hill bell.","I found a date beneath the green.","I missed the climb.","The date is older than the shrine."],
    ["I’m following the river bells by ear.","I took a wrong turn at a cow.","The bells fell silent.","Someone drew a cow on my map."],
    ["I promised to knot the wayside bell ropes.","Small hands can reach them now.","I missed the knotting.","The children rang me awake."],
    ["I want to hear the bells from the valley.","They sound like one great chord down there.","I missed the peal.","I’ve marked the listening spot."],
    ["They’re carrying a bell up the pilgrim road.","I took the last hundred steps.","I missed the procession.","The rope marks are nearly gone."]
  ],
  boats:[
    ["I’m launching a walnut fleet.","One survived the ducks.","I missed the launch.","My flagship came back in a matchbox."],
    ["They’re racing boats with paper sails.","I won with an old bill.","I missed the breeze.","My debt has sailed away."],
    ["I promised to carve a figurehead for a toy ship.","The mouse is bigger than the captain.","The ship left bare.","The mouse has been promoted."],
    ["I’m judging the longest floating boat.","We were there till midnight.","I missed the judging.","The winner is still afloat."],
    ["I want to sail a candle boat at dusk.","The reflection looked like a second boat.","I missed dusk.","A curl of wax washed ashore."]
  ],
  horse:[
    ["The company needs a voice for the stage horse.","My neigh got a curtain call.","I missed my cue.","They want me back as a mule."],
    ["I’m mending the pantomime horse.","We gave it an extra leg.","The costume went on torn.","The fifth leg got its own review."],
    ["I promised to play the front of the horse.","We bowed in opposite directions.","I missed the matinee.","The back half wants a rehearsal."],
    ["They need hoofbeats for the old company play.","I wore out two wooden spoons.","I missed the gallop.","The cook sent me a bill."],
    ["I’m training a new pair for the horse costume.","They took the stairs together.","I missed the rehearsal.","They’ve mastered backing up."]
  ],
  fiddler:[
    ["I’m taking my old fiddle to the fair.","I traded a march for a reel.","I missed the musicians.","My feet still know the reel."],
    ["The fiddler wants my marching boots for a dance.","I had to wear them too.","I missed the dance.","The heels need replacing."],
    ["I promised to turn the fiddler’s pages.","The wind did most of it.","I missed the concert.","I found a page in my hood."],
    ["I’m going to hear the midnight fiddle.","One string snapped. Nobody stopped.","I missed midnight.","The broken string is a bracelet now."],
    ["The old fiddler is teaching bow work.","I made one clean note.","I missed the lesson.","I’ve been told to practise outdoors."]
  ],
  cup:[
    ["I’m looking for the matching saucer at auction.","I found it under a plant pot.","I missed the auction.","The ring of soil came off."],
    ["I want to mend a cup from the old house.","The handle sits a little high.","I missed the pot mender.","It holds tea again."],
    ["They’ve found a cup with our crest.","The lion was really a spaniel.","I missed the viewing.","I’ve a rubbing of the dog."],
    ["I’m tracing the maker of our old silver cup.","I found the punch in a drawer.","I missed the silversmith.","The maker was an apprentice."],
    ["I’m buying back the nursery mug.","My thumb still fits the chip.","I missed the sale.","Someone knitted it a cover."]
  ],
  whistle:[
    ["I’m trying out for the dawn chorus.","A blackbird corrected me.","I missed dawn.","We’ve come to an arrangement about solos."],
    ["They’re testing whistles across the gorge.","The echo won.","I missed the test.","My score came back doubled."],
    ["I’m teaching the drovers a new whistle.","Every dog sat down at once.","I missed the herd.","The drovers have requested a standing note."],
    ["I want to whistle through an acorn cap.","I called a squirrel to my knee.","I missed the gathering.","The squirrel took my instrument."]
  ],
  "pageant-tree":[
    ["{child} is the moon in the pageant. I’m bringing silver paper.","The moon winked at me through a hole in the clouds.","I never saw the moon rise.","A silver crescent arrived{from} with a little eye cut out."],
    ["{child} plays a dragon in the pageant. I’m told to look terrified.","I ducked under the bench. The dragon checked I was all right.","The dragon had to frighten somebody else.","A paper scale arrived{from}. ‘For bravery.’"],
    ["{child} plays a baker in the pageant. I’ve been promised a bun.","The baker threw me a floury sock. I asked for another.","I missed the bakery scene.","A real bun came{from}, wrapped in a clean sock."],
    ["{child} is the sea in the pageant. I’ve got a seat in the splash zone.","The sea sent a wave of blue silk right over my head.","I missed the high tide.","A scrap of silk came{from} with a fish sewn on."],
    ["{child} is a clock in the pageant. I’ve been asked to keep time.","I tapped my wrist at noon. The clock struck thirteen and bowed.","I wasn’t there to count the hours.","A cardboard hand arrived{from} pointing to teatime."]
  ],
  skating:[
    ["I’m learning to skate backwards.","I saw exactly where I’d fallen.","I missed the lesson.","My bruises are coming up in pairs."],
    ["They’re clearing a rink on the canal.","I swept my way to the next village.","I missed the clearing.","They sent my broom back by sled."],
    ["I want to cut my name into the ice.","I ran out of pond halfway through.","I missed the frost.","Someone finished it in smaller letters."],
    ["I’m racing on borrowed skates.","I came second to the owner.","I missed the race.","I’ve been offered the slower pair."]
  ],
  portrait:[
    ["{artist} wants to paint my profile.","We chose the side with the scar.","I missed the sitting.","The scar has its own frame."],
    ["I’m sitting for {artist} in full kit.","The helmet got a better likeness than I did.","I missed the armour study.","The helmet is on display."],
    ["{artist} wants to catch me laughing.","We had to fetch a goat.","I missed the sketch session.","The goat is in the corner of the picture."],
    ["{artist} is drawing me in charcoal.","I sneezed and lost an eyebrow.","I missed the charcoal class.","I’ve been given a spare eyebrow."]
  ],
  "night-sky":[
    ["I want to chart the wandering star.","It moved a whole fingernail.","I missed the clear sky.","I’ve marked tomorrow’s guess."],
    ["I’m watching for the green lights up north.","The sky folded like a curtain.","I missed the lights.","I found the perfect green thread to remember it."],
    ["I promised to name a constellation.","We settled on the Bent Spoon.","I missed the naming.","Someone’s added a bowl."],
    ["I’m camping out for the eclipse.","The birds went quiet all at once.","I missed the shadow.","The rooster crowed twice that day."]
  ],
  "mending-day":[
    ["I’m patching a sail on the square.","We used a wedding veil for the last tear.","I missed the stitching.","The sail has a lace corner."],
    ["They’re teaching invisible darning.","I lost my own patch.","I missed the lesson on darning.","I found it by touch."],
    ["I promised to shorten six pairs of trousers.","I made twelve little bags from the ends.","I missed the hemming.","The bags sold before the trousers."],
    ["I’m helping match stray socks.","We paired them by temperament.","I missed the sorting.","My pair quarrelled in the wash."]
  ],
  footrace:[
    ["I’m carrying the baton down the ridge.","I handed over a pine cone by mistake.","I missed the relay.","They planted the baton."],
    ["I’m marking the race course in chalk.","My last arrow went through the bakery.","I missed the chalk walk.","The baker wants the same route next year."],
    ["I’m racing with a spoonful of water.","One drop made it home.","I missed the water race.","They gave me a thimble."],
    ["I’m running tied to the miller.","We learnt to count to two.","I missed the pairs race.","We’re still walking in step."]
  ],
  "story-stool":[
    ["I’m telling a ghost story at noon.","I made the landlord jump in daylight.","I missed the noon tales.","The ghost has a tab now."],
    ["I’ve a tale that needs three different voices.","I borrowed two from the crowd.","I missed my turn to speak.","We’ve been booked as a trio."],
    ["They’re swapping stories with no endings.","Mine came back with four.","I missed the exchange.","I’ve chosen the one with the whale."],
    ["I’m telling the shortest story I know.","I finished before I sat down.","I missed the short tale contest.","My prize was half a chair."]
  ],
  clock:[
    ["I want to wind the tower clock.","My arms lasted till Thursday.","I missed the winding.","I’ve been asked back on Friday."],
    ["I’m helping paint the clock face.","We put two sixes on it.","I missed the painting.","There’s twice as much supper time now."],
    ["I’m setting the clock by the sundial.","We waited all day for a patch of sun.","I missed the setting.","We’re only a minute out."],
    ["I want to see the clockwork bird.","It sang with its beak shut.","I missed the hour.","The maker sent a tiny brass feather."]
  ],
  "print-shop":[
    ["I’m helping print a broadsheet.","I got ink up both sleeves.","I missed the press run.","My handprint is on every copy."],
    ["I’m learning to set my name backwards.","The mirror says I’ve got it.","I missed the typesetter.","My first card is addressed to me."],
    ["I’m cutting a woodblock of the gate.","I left the doors open.","I missed the carving.","The print looks inviting."],
    ["We’re printing riddles on scraps.","I put the answers upside down.","I missed the riddle run.","One came back with a better answer."]
  ],
  echo:[
    ["I want to try the echo under the bridge.","It gave me the last word twice.","I missed low tide.","I’ve been banned from arguing there."],
    ["I’m timing echoes in the old well.","Three heartbeats down and back.","I missed the well test.","The rope confirms it."],
    ["I’m calling across the snowfield.","The snow swallowed every word.","I missed the fresh snow.","I know where to go for quiet."],
    ["I’m testing a horn in the tunnel.","The echo outlasted my breath.","I missed the horn trial.","The tunnel is now an honorary musician."]
  ],
  "seed-swap":[
    ["I’m trading seeds for a blue pea.","I paid three beans and a secret.","I missed the pea stall.","The first shoot is green. I’m suspicious."],
    ["I’ve a jar of mystery seeds to share.","We planted them in numbered pots.","I missed the planting table.","Number four is a turnip."],
    ["I’m hunting for the hottest pepper seed.","I had to taste the parent.","I missed the pepper grower.","I can feel my tongue again."],
    ["I’m swapping sunflower seeds by height.","We needed a ladder to judge.","I missed the measurement.","The winner grew another inch."]
  ],
  puppets:[
    ["I’m working the puppet king’s eyebrows.","One flew into the crowd.","I missed the royal scene.","The eyebrow came back on a mouse."],
    ["I promised to untangle the marionettes.","I married two of them by accident.","I missed the untangling.","They sent me a wedding invitation."],
    ["I’m playing a shadow wolf.","My fingers got cramp halfway through a howl.","I missed the wolf scene.","I’ve been recast as a rock."],
    ["I’m sewing coats for finger puppets.","I made pockets for every thumb.","I missed the costume fitting.","A tiny coin turned up in my thimble."]
  ]
};

export function paths(key:StoryId):readonly Episode[]{
  const second=alternatives[key];
  return [stories[key],...(second?[second]:[]),...additions[key]];
}

// Slot zero can come round after this same friend has already appeared.
// Keep the activity without making them a beginner again.
function newOpening(ask:string,[,home,missed,after]:Episode):Episode{
  return [ask,home,missed,after];
}
export const returning:Partial<Record<StoryId,Episode>>={
  portrait:newOpening("I’m sitting for {artist} after a night watch.",stories.portrait),
  honey:newOpening("My friend{who} needs help bottling the late honey.",stories.honey),
  flute:newOpening("My friend{who} is playing a new piece in public.",stories.flute),
  dog:newOpening("My friend{who} wants to walk the old dog by a different route.",stories.dog),
  bridge:newOpening("My friend{who} wants company on the footbridge in high wind.",stories.bridge),
  letters:["My friend{who} has a deed to sign. I promised to check the small print.","We signed both copies and kept one safe.","They had to sign alone.","I got a careful copy of the small print."],
  swim:newOpening("My friend{who} wants to try floating with eyes closed.",stories.swim),
  moving:newOpening("My friend{who} is moving the bed up another flight of stairs.",stories.moving)
};
