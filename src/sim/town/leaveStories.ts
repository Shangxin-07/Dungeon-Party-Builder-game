// Permanent save keys. Numeric indices in older saves map through this append-only order.
export const legacy = {
  family: ["last-voice", "last-chapter", "unsaid", "last-song", "stars", "stones", "bread"],
  exam: ["survey", "healing", "clerk", "metal", "pilot", "bells", "dyes", "interpreter"],
  friend: [
    "roof",
    "bakery",
    "wedding",
    "cart",
    "ferry",
    "mill",
    "sheep",
    "moving",
    "honey",
    "letters",
    "bridge",
    "kites","orchard","flute","dog","pottery","lanterns","swim","quilt",
  ],
  pastime: [
    "temple-door",
    "father-tally",
    "lantern",
    "pumpkin",
    "geese",
    "daffodils",
    "tutor",
    "bells-walk",
    "boats",
    "horse",
    "fiddler",
    "cup",
    "whistle",
    "pageant-tree",
    "skating",
    "portrait",
  ],
} as const;
export type Scene = keyof typeof legacy;
export type StoryId = (typeof legacy)[Scene][number];
type Episode = readonly [request: string, home: string, missed: string, after: string];
export const stories: Record<StoryId, Episode> = {
  "last-voice": [
    "My {kin} is dying. I need to sit with {patient}.",
    "I got there in time. My {kin} knew my voice. Thank you for that.",
    "",
    "I caught myself humming the tune my {kin} used to sing. I thought I’d forgotten it.",
  ],
  "last-chapter": [
    "Word from home. My {kin} is dying. I promised I’d read to {relativeObject}.",
    "My {kin} made me skip straight to the ending. We’d both forgotten how funny it was.",
    "",
    "I found the page my {kin} marked for me. There’s a joke pencilled in the margin.",
  ],
  unsaid: [
    "My {kin} is dying. There’s something I should have said years ago.",
    "My {kin} squeezed my fingers once. That was answer enough.",
    "",
    "I wrote down what I told my {kin}. I want to remember the words exactly.",
  ],
  "last-song": [
    "My {kin} is dying. {wants} to hear the old songs.",
    "I forgot the last verse. My {kin} sang it for me.",
    "",
    "Someone sent the sheet music. I know the last verse now.",
  ],
  stars: [
    "My {kin} is dying. I promised to bring {relativeObject} outside once more.",
    "I carried my {kin} out to see the stars. We stayed till it got cold.",
    "",
    "I still look up for the star my {kin} pointed out that night.",
  ],
  stones: [
    "My {kin} is dying. {whoAsked} asked for a game of stones.",
    "I let my {kin} win. {subject} knew and made us play again.",
    "",
    "I found a little white stone in my coat pocket.",
  ],
  bread: [
    "My {kin} is dying. {wants} me to learn the bread recipe.",
    "My {kin} measured everything by the handful. My hands are bigger.",
    "",
    "The first batch fed the whole watch.",
  ],
  roof: [
    "My friend{who}’s roof came down. I promised I’d help before the next rain.",
    "We got the roof on just as the rain started. You should’ve seen us dance.",
    "My friend slept under a leaking roof. I’m the one who has to explain why I wasn’t there.",
    "A scrap of dry paper came in the post. Just two words on it. ‘Still dry.’",
  ],
  bakery: [
    "My friend{who} is opening a bakery. I promised to build the oven.",
    "We ruined six loaves getting the heat right. Ate all six.",
    "They opened with a borrowed oven. I still have the bricks.",
    "The baker sent me a loaf with my initials cut into the crust.",
  ],
  wedding: [
    "My friend{who} is getting married. They’ve asked me to stand witness.",
    "I signed the register with a shaking hand. You’d think it was my wedding.",
    "Somebody else signed the register. I couldn’t bring myself to open the letter.",
    "A pressed flower fell out of the wedding portrait. I’m keeping both.",
  ],
  cart: [
    "My friend{who} lost a cart at the ford. I know where the current takes things.",
    "We found the cart halfway up a willow. The wheels still turn.",
    "They had to hire a boatman. I’d promised to do it for free.",
    "The cart’s back on the road. I get a free ride whenever it passes.",
  ],
  ferry: [
    "My friend{who}’s ferry needs a new cable. I know the splice.",
    "We took the first crossing together. Neither of us let go of the rail.",
    "The ferry stayed tied up. The village had to walk the long way.",
    "The ferryman sent me the first fare. A button from a little boy.",
  ],
  mill: [
    "My friend{who}’s mill has thrown a tooth. We carved the last set together.",
    "The wheel turned before dawn. We had flour in our hair by breakfast.",
    "They carried the grain upriver by hand.",
    "A warm loaf arrived wrapped in my old apron.",
  ],
  sheep: [
    "My friend{who} is taking the winter sheep up the pass. One pair of eyes won’t do.",
    "We counted them three times. The extra one was a dog.",
    "They sold half the flock to pay a drover.",
    "{sender} sent socks. The left one is a bit longer.",
  ],
  moving: [
    "My friend{who} is moving into a room of their own. We’ve got to get a bed up three flights of stairs.",
    "We took the legs off. Should’ve thought of that two flights sooner.",
    "They slept on the floor the first night.",
    "A little drawing came of the room. There’s a chair by the window for me.",
  ],
  honey: [
    "My friend{who}’s first batch of honey is ready. I said I’d hold the jars.",
    "I went home sticky from the elbows down.",
    "They bottled it alone. I still have the labels.",
    "{sender} named a jar after me. It’s the one with the crooked lid.",
  ],
  letters: [
    "My friend{who} is learning their letters. They want me there when they sign their own name.",
    "They signed it twice, just because they could.",
    "They sent their first letter to someone else.",
    "There was a letter for me today. Every word in the same careful hand.",
  ],
  bridge: [
    "My friend{who} wants to try crossing the footbridge again. Last time we only got halfway.",
    "We made it across. Coming back was easier.",
    "They went the long way round again.",
    "A note came today. ‘I crossed it alone.’",
  ],
  kites: [
    "My friend{who} built a kite big enough for two people to fly. I’ve got the other reel.",
    "We got it above the church. Coming down cost us a chimney pot.",
    "It’s still folded behind the door. The wind was perfect.",
    "A twist of red paper came today. We’re building a smaller one.",
  ],
  orchard: [
    "My friend{who} needs someone at the bottom of the apple ladder. I get all the bruised ones.",
    "We filled every basket and both our hats.",
    "They picked what they could reach. The birds got the rest.",
    "An apple arrived wrapped in a note. ‘This one grew where you carved our initials.’",
  ],
  flute: [
    "My friend{who} is playing in public for the first time. I promised to sit where they can see me.",
    "They missed the first note. I missed the start of the applause. Call it even.",
    "I heard they watched the door through the whole first piece.",
    "I’ve got a ticket for next time. Same seat.",
  ],
  dog: [
    "My friend{who} took in an old dog. We’re going to teach it the way home.",
    "It led us straight to the butcher. We tried twice.",
    "They walked the lane alone. I’d saved a bone.",
    "A muddy paw print came in the post. Apparently that means thank you.",
  ],
  pottery: [
    "My friend{who} booked us a turn at the potter’s wheel. I’ve always wanted to try.",
    "We made a very short vase. It holds a very short flower.",
    "They gave my turn to a little girl. She made a horse.",
    "The vase survived the kiln. I’m growing cress in it.",
  ],
  lanterns: [
    "My friend{who} wants to float lanterns on the river tonight. We did it every year till I came here.",
    "Ours got stuck in the reeds. We sat beside it till the light went out.",
    "I watched for lights from the hill. Too far away.",
    "They’ve sent me the frame. There’s still a snail on it.",
  ],
  swim: [
    "My friend{who} wants to learn to float. I promised I’d stay in the shallows with them.",
    "I took my hands away and they stayed up. Neither of us said a word.",
    "They sat on the bank with their feet in the water. I should’ve been there.",
    "A note came. ‘All the way to the white stone and back.’",
  ],
  quilt: [
    "My friend{who} is making a quilt out of old shirts. I’ve got a sleeve to add.",
    "My stitches wander a bit. They put my square in the middle.",
    "The quilt’s finished. My sleeve is still in my pack.",
    "A little patch arrived for my coat. It matches the quilt.",
  ],
  survey: [
    "The surveyors are testing apprentices. I’ve been drawing maps after watch.",
    "I passed. They pinned my map up sideways and I still spotted the fault.",
    "The surveyors left. I drew that map for nothing.",
    "The surveyors sent my first correction back in print. There’s my name, tiny as a flea.",
  ],
  healing: [
    "The healers are holding their practical exam. Will you spare me for it?",
    "I passed the splint test. My examiner hopped all the way down the stairs to prove it held.",
    "The healers packed up before I could sit the practical.",
    "A trainee asked me to check a sling today. That used to be me.",
  ],
  clerk: [
    "There’s a test for a guild clerk’s seal. I can balance the books in my sleep.",
    "I earned the seal. The examiner counted twice when I told him he’d overpaid me.",
    "They’ve closed the clerk’s register. Another year of copying sums.",
    "My first official receipt was for the price of my own seal.",
  ],
  metal: [
    "The smiths are testing metal graders. I’ve saved a pocketful of samples.",
    "I passed. They slipped in painted lead and I caught it by weight.",
    "I missed the grading test. I’ve emptied my pockets.",
    "A smith sent me a puzzle in a little box. Two identical nails, one of them silver.",
  ],
  pilot: [
    "The pilots want someone who can read a river. I’d like to try.",
    "I passed in the fog. I could hear the bend before I saw it.",
    "The last test boat sailed without me.",
    "My chart is nailed to the wharf. Someone’s added a good fishing spot.",
  ],
  bells: [
    "The bell ringers are holding trials. I’ve been learning the changes on bits of string.",
    "I passed. They let me ring the noon bell on my own.",
    "I missed the trials. The strings are still up.",
    "They’ve put my name down for the first wedding next month.",
  ],
  dyes: [
    "The dyers are testing colour mixers. I think I can match their blue.",
    "I got my mark. My fingertips are still blue.",
    "They’ve closed the dye vats for the test.",
    "They sent a strip of cloth the colour of the sky before rain.",
  ],
  interpreter: [
    "There’s a trial for court interpreters. I’ve been practising both sides of an argument.",
    "I passed. They said I did the angry voice particularly well.",
    "The court has moved on. I never got to try.",
    "My first paid translation was an apology.",
  ],
  "temple-door": [
    "They’re taking down the old Temple door. I want the strip where they marked our heights.",
    "I was the shortest for five years running. There’s a little crown beside the last mark.",
    "They’d already split the wood for kindling when I got there.",
    "The little ones have started measuring themselves on the new door. They’ve left room for me.",
  ],
  "father-tally": [
    "They’re whitewashing the old pay hut. I want a rubbing of my father’s tally before they cover it.",
    "I knew that crooked seven anywhere. I got the whole line onto paper.",
    "All white now. I can still point to where his name was.",
    "An old hand saw my rubbing. The little ticks beside the tally are days my father took me to work.",
  ],
  lantern: [
    "It’s lantern night in my old warren. I’ve saved up a whole jar of beetles.",
    "My lantern came last. The other goblins have learnt to feed theirs pears.",
    "I let the beetles out. No sense keeping them another year.",
    "A parcel came up from the warren. Two pears and a jar with holes in the lid.",
  ],
  pumpkin: [
    "The farm’s showing a pumpkin I planted. I want to see them weigh it.",
    "We came third. I had to help lift the winner onto the scales.",
    "Third place, apparently. I’d have liked to hear them call it.",
    "Someone posted me a seed from the winner. I’ve put it in a pot by my bed.",
  ],
  geese: [
    "The geese should cross the ridge tomorrow. I’d like to watch without a bow for once.",
    "I lay in the heather all morning. You feel the wings in your chest before you see them.",
    "Heard them go over while I was pulling my boots on.",
    "Found a grey feather caught in my cuff. I’m using it to mark my page.",
  ],
  daffodils: [
    "The daffodils are out in the old burial ground. I put those bulbs in myself.",
    "There’s a whole yellow path now. I only planted six.",
    "The wind took the last flowers before I could go.",
    "The keeper sent me six bulbs. I’ve picked a spot here.",
  ],
  tutor: [
    "My old tutor{who} is giving one last lecture. I still owe them a question.",
    "They made me come up and work it out on the board. I got it wrong again.",
    "Someone copied the lecture out for me. Left out all the jokes.",
    "{tutor} sent back my workings. One small tick and three pages of objections.",
  ],
  "bells-walk": [
    "They’re ringing all the wayside bells in order. I’d like to walk the last mile with them.",
    "I heard the first bell from the ford. By the last one I was singing.",
    "I heard the last bell from here. It sounded very far away.",
    "One of the walkers sent the words to the verse I kept getting wrong.",
  ],
  boats: [
    "They’re racing little wooden boats on the coast. I know a current nobody else does.",
    "It worked. My boat went straight past the finish and out to sea.",
    "I’d carved a perfectly good boat. It’s sitting in my washbasin.",
    "A fisher found my boat two bays over. I’ve been charged for mooring.",
  ],
  horse: [
    "The old company is putting on a play. I’m the second half of the horse.",
    "We missed our entrance and got the biggest laugh of the night.",
    "The horse went on without me. Apparently it was a pony.",
    "The front half wrote to ask if I’d be willing to swap ends next year.",
  ],
  fiddler: [
    "A travelling fiddler knows a tune we used to march to. I’d like to hear how it ends.",
    "It turns into a dance halfway through. Nobody ever played us that bit.",
    "The fiddler moved on. I’m still stuck with the first eight bars.",
    "I caught myself dancing the last part while I swept the steps.",
  ],
  cup: [
    "There’s a sale of old household things. I want to see if my chipped breakfast cup is there.",
    "It was in a box of odd saucers. I’d forgotten how small it was.",
    "The whole lot sold before I got there. I hope somebody uses it.",
    "I had my tea out of that cup this morning. Still leaks down the same side.",
  ],
  whistle: [
    "I’ve entered a whistling contest. I can do three birds and a kettle.",
    "A real blackbird joined in. They called it a duet and disqualified me.",
    "They held it without me. I’d been practising for weeks.",
    "The judges sent a second entry form addressed to the bird.",
  ],
  "pageant-tree": [
    "{child} is a tree in the pageant. I promised to sit where they can see me.",
    "I waved. The tree waved back and dropped half its leaves.",
    "They kept looking for me. I wish I’d been in that seat.",
    "A pressed leaf came in a letter{from}. It says ‘To my audience’.",
  ],
  skating: [
    "They’ve opened the skating pond up in the pass. I want to try my new skates.",
    "I fell down nine times. On the tenth go I got right across.",
    "It thawed. I hadn’t even laced the skates.",
    "Someone drew my nine falls on a scrap of paper. I’ve added the crossing.",
  ],
  portrait: [
    "I promised to sit for {artist}’s first portrait. They’ve finally got the paints.",
    "They painted me asleep. Apparently it was the only time I held still.",
    "They painted the empty chair instead. I’d promised I’d be there.",
    "They’ve hung my portrait in the window. People keep telling me I look well rested.",
  ],
};
export function storyKey(q: { kind: Scene; scene?: number; storyId?: StoryId }): StoryId {
  return q.storyId ?? legacy[q.kind][q.scene ?? 0] ?? legacy[q.kind][0];
}
export const pageant = legacy.pastime.indexOf("pageant-tree");

// A second telling stays attached to the request, even across a reload.
export const alternatives:Partial<Record<StoryId,Episode>>={
  "last-voice":[
    "My {kin} is dying. {keeps} asking for the story about the goose.",
    "I barely got to the gate falling off before my {kin} started laughing.",
    "",
    "I wrote the goose story down. I left a space where my {kin} always interrupted."
  ],
  "last-chapter":[
    "My {kin} is dying. I promised we’d finish the book together.",
    "My {kin} had pencilled a different ending inside the cover. We liked it better.",
    "",
    "I’ve copied that ending into my own book, right down to the spelling."
  ],
  "last-song":[
    "My {kin} is dying. I want to play the tune {relativeSubject} taught me.",
    "My {kin} tapped the beat on my wrist. Slower, just like when I was learning.",
    "",
    "I played it again last night. I finally got the pace right."
  ],
  bread:[
    "My {kin} is dying. I need to ask how to keep the bread starter alive.",
    "My {kin} had me feed it there by the bed. It rose before I left.",
    "",
    "The first loaf came out crooked. I kept the heel, just as my {kin} used to."
  ],
  dyes:[
    "The dyers want a green that won’t fade in the sun. I’ve been saving onion skins.",
    "They washed my sample three times. Still green. They put my name in the register.",
    "They hung the samples on the line today. Mine would have been the only green.",
    "A little hank of wool arrived. They’ve named the colour after the valley."
  ],
  clerk:[
    "There’s one place at the records desk. I have to read a page that’s been through a flood.",
    "I found the missing name in the blotting paper. They let me stamp the page.",
    "They gave the place to the next reader. I still wonder whose name was missing.",
    "My seal arrived wrapped in the page I rescued."
  ],
  metal:[
    "The graders want us to sort ore by the sound it makes. I’ve been tapping stones all week.",
    "I shut my eyes for the last sample. Pure copper. I’m a grader now.",
    "They held the test without me. Everything in my pockets still rings.",
    "They sent my first sample back with a little brass tick on it."
  ],
  skating:[
    "They’re lighting the pond with lanterns tonight. I want to skate right through the reflections.",
    "For one turn I had a little moon under each foot.",
    "I got there after the lanterns went out. Just circles of wax on the ice.",
    "I found a ribbon from the lanterns caught in my skate."
  ],
  pumpkin:[
    "My pumpkin’s too wide for the garden gate. I want to be there when they weigh it.",
    "We took the gate off its hinges. Third place. First for the size of the hole we left.",
    "They cut it into quarters to get it out. You can’t enter a quarter.",
    "They sent me a paper twist of seeds. I’ll plant outside the gate this time."
  ],
  honey:[
    "My friend{who} needs someone steady to carry the first comb down the hill.",
    "We walked sideways the whole way. Didn’t lose a drop.",
    "They carried it alone. There’s a sticky trail halfway down the lane.",
    "{sender} made me a candle from the wax. It smells of clover."
  ],
  daffodils:[
    "My patch of daffodils is coming up. I want to clear the weeds round the old stones.",
    "I found a name under the moss. I said it aloud before I went home.",
    "The weeds got away from me. I hope the flowers found the light.",
    "Someone’s cleaned the stone beside mine. The whole row is coming back."
  ],
  roof:[
    "My friend{who} has a leak right over the bed. I said I’d bring my ladder.",
    "We found the hole by daylight. You could see the sky through it from the pillow.",
    "They moved the bed into the kitchen. I still have their ladder.",
    "A note came folded round a rusty nail. ‘Found the culprit.’"
  ],
  bakery:[
    "My friend{who} opens the bakery tomorrow. I promised to mind the counter.",
    "I sold the first bun to the baker’s mum. She queued twice.",
    "They had to close the counter every time a batch came out.",
    "They’ve framed the first copper. I can see my thumbprint on it."
  ],
  ferry:[
    "My friend{who} needs a hand painting the ferry before the river rises.",
    "We painted right over the old name. We kept the little bird beside it.",
    "They got one side painted. It depends which bank you’re on now.",
    "There’s a blue feather in the envelope. They’ve named the ferry after the bird."
  ],
  bells:[
    "The ringers are testing us in pairs. My partner’s been counting aloud in their sleep.",
    "We passed. Halfway through we both stopped counting and just listened.",
    "My partner rang with a stranger. I owe them an apology.",
    "I’ve been given the market bell on Fridays. I’m practising with a saucepan."
  ]
};
