import type {Hero} from "../hero";
import type {TownState} from "../town/state";
import {voice} from "../town/voice";

// Keep the request and both diary entries together. Looking at a choice must
// never draw another scene, even if the guild saves before answering.
type Lines=[words:string,accepted:string,declined:string];
type Scene=[title:string,good:Lines,neutral:Lines,evil:Lines];

const personal:Scene[]=[
  ["The apprentice’s mark",
    ["A smith’s apprentice needs a witness today. May I go? Someone ought to cheer when that first stamp goes down.",
      "I cheered so loudly the smith dropped the tongs.","I saw the new mark on a nail. I wish I’d seen it struck."],
    ["They’re testing an apprentice at the forge today. I’ve been asked to judge the hinges. Can I take the day?",
      "I swung that little door a hundred times. Never heard a squeak.","I spent the day listening to our own door squeak."],
    ["Half the forge reckons the apprentice will fail today. I want a front seat when the little bastard proves them wrong. Can I go?",
      "I watched every last smirk vanish at the first stroke.","I missed the test. I’d have loved to see their faces."],
  ],
  ["The last lamp",
    ["The lamplighter retires tonight. I’d like to walk the whole round with them. Can you spare me today?",
      "I carried the ladder. We took the long way back.","I watched the last light come on from here."],
    ["It’s the lamplighter’s last round. I want to learn how they reach the one over the stream. Can I go along today?",
      "I got my answer. There’s a hinge halfway up the post.","I’m still wondering how they got to that lamp."],
    ["The lamplighter’s packing it in. I want to hear what they saw on those bloody night rounds. Let me go along today?",
      "I heard enough to keep three respectable folk awake tonight.","I missed the last round and all the good dirt with it."],
  ],
  ["A part behind the curtain",
    ["The puppet players are short a pair of hands today. Could I help? The little ones have been waiting all morning.",
      "I made the dragon sneeze. They asked for it four times.","I heard the children laughing as I worked. I wanted to be there."],
    ["The puppets go on today. They need someone under the stage to work the sea. Can I take the day?",
      "I turned a crank for two hours and sank a fleet.","I missed the show. I still want to know how the ships sink."],
    ["The puppet man’s lost his villain. Can I take the day? I’ve got a bloody splendid cackle.",
      "I got booed before I’d even opened the trapdoor. Glorious.","I tried the cackle out here. Nobody even looked up."],
  ],
  ["A seat at the board",
    ["There’s a draughts match today. The last player picked has nobody to pair with. May I take the empty seat?",
      "I lost in six moves. We played till the light went.","I kept looking over to see if anyone took that seat."],
    ["A travelling player is taking on ten boards at once today. I’ve got a place if you can spare me. May I go?",
      "I was the last board standing. We shook hands on a draw.","I played both sides in my head. Unsatisfying."],
    ["That smug draughts champion is offering a game to anyone today. Can I go and make the bastard think for once?",
      "I lost, but I made the bastard sit down for the endgame.","I missed my chance. That grin’s going to haunt me."],
  ],
  ["A page in the book",
    ["A scribe is collecting the miners’ songs today. I want to help the ones who can’t write get a verse in. May I go?",
      "I wrote till my hand cramped. Every singer got a line.","I heard a verse on duty that should have made the book."],
    ["The scribe leaves tonight with a book of pit songs. I want to compare the endings while I can. May I take today?",
      "I counted nine endings. In one the mule gets the gold.","I missed the reading. I’ll have to settle for the tune."],
    ["They’re cleaning up the pit songs for a book today. Can I go? I know where the bloody rude verses belong.",
      "I got the dirtiest verse into the margin in tiny letters.","I stayed on duty. I bet they left out the bit about the priest."],
  ],
  ["A likeness in charcoal",
    ["A travelling artist is drawing folk in pairs today. Someone’s sitting alone. Can I go and sit beside them?",
      "I barely knew my partner. We look like old friends in the drawing.","I missed the sitting. I hope someone else pulled up a chair."],
    ["A charcoal artist has one sitting left before leaving tonight. I’d like to see what a stranger sees in my face. Can I go?",
      "I thought I was smiling. Apparently that’s my thinking face.","I made do with my reflection in a spoon."],
    ["The artist leaves tonight. I want a portrait that makes me look dangerous as hell. Can I have the day?",
      "I looked magnificent until the artist added the dimples.","I missed the artist. I’d even practised the scowl."],
  ],
];

const raid:Scene[]=[
  ["Hooks in the stack",
    ["I see goblin hooks in the timber stack. Can I brace it before they open a way to the food?",
      "I pinned the stack in place. Everyone’s supper stayed put.","I watched the hooks come through and counted the provisions again."],
    ["Goblins have hooked the bottom log. I can wedge it before they pull. Shall I?",
      "I wedged the log. The hooks slipped free and the stores held.","I had a clear view of the hooks all the way to the ration bins."],
    ["The little bastards have hooks in our timber. Can I wedge the logs and give those goblins a nasty surprise?",
      "I braced the stack. They pulled so hard they sat down in the mud.","I let them through. I could hear the goblins laughing by the food bins."],
  ],
  ["The false whistle",
    ["That whistle by the timber is a goblin signal. I want to keep the food safe for the next shift. May I brace the gap?",
      "I barred the gap. The next shift got the lot.","I left the gap open. I had to check what we could serve."],
    ["I counted three whistles. Goblins on both sides of the timber yard. Shall I bar the way into stores?",
      "I barred the way. After the fourth whistle they went home.","I heard a fourth whistle from inside the stores."],
    ["Goblins at the timber pile, trying our whistle. I know that bloody tune, and they’re flat. Let me bar the stores?",
      "I barred the way and whistled them a rude little tune.","I heard that damned whistle again, right by the food."],
  ],
  ["The handcart",
    ["I’ve spotted goblins rolling a cart up to our timber. Can I brace the entrance while there’s time to save the provisions?",
      "I held the entrance with two props. The cart left empty.","I kept thinking about how much supper would fit in that cart."],
    ["The goblins brought a handcart for the timber. I can block the narrow end of the yard. Shall I?",
      "I blocked the narrow end. They couldn’t get the cart around it.","I traced the wheel ruts right up to the food bins."],
    ["The cheeky bastards brought a cart for our timber. Shall I give those goblins a proper barrier to swear at?",
      "I put up the brace. They had to drag the cart backwards all the way.","I let the cart roll through. The damn thing squeaks."],
  ],
  ["Under the fence",
    ["There’s a goblin digging under the timber fence. I can shore it up and keep them out of the food. May I?",
      "I drove in the props. Nobody had to go short on my account.","I found a little trail of earth all the way to the food."],
    ["I can see goblin ears under the fence by the timber. Shall I brace the bottom rail?",
      "I braced the rail. The ears disappeared.","I measured the gap afterwards. A sack would fit."],
    ["I’ve got goblins burrowing under the timber fence. Can I brace it and leave the bastards digging all night?",
      "I propped the rail and enjoyed the muffled swearing.","I left it open. Bloody muddy tracks everywhere by the rations."],
  ],
  ["A ladder in the dark",
    ["I’ve seen a goblin ladder against the timber rack. Can I brace the shutters before they reach the food?",
      "I held the shutters fast. The cooks can take what they need.","I listened to their feet on the roof above the provisions."],
    ["The goblins have a ladder up the timber rack. I can bar both shutters from here. Shall I?",
      "I barred both shutters. They tried each one twice.","I counted the rungs from inside the stores."],
    ["The goblins are climbing our own timber rack. Shall I brace those shutters and make the bastards climb back down?",
      "I barred the shutters. Long way down on a wobbly ladder.","I left the shutters alone. I hate hearing goblins over my head."],
  ],
  ["The loose pin",
    ["A goblin’s working the pin out of the timber gate. May I prop it shut? We need every bit of food we have.",
      "I propped the gate and stayed till the last goblin left. The food’s safe.","I checked the stores twice before I faced the cook."],
    ["I saw a goblin testing the hinge by the timber pile. Shall I brace the gate while the pin’s still in?",
      "I braced it just in time. The gate held.","I left the gate as it was. The goblins went straight for the stores."],
    ["Goblins at the timber gate. I know that bloody trick with the hinge pin. Can I jam it shut?",
      "I jammed it good and tight. They can whistle for that damned pin.","I left it alone. I could smell goblin breath in the pantry."],
  ],
];

export function emergency(t:TownState,hero:Hero,kind:"personal"|"raid",variant:number){
  const scene=(kind==="personal"?personal:raid)[variant];
  if(!scene)throw new RangeError("Unknown emergency scene");
  const [subject,good,neutral,evil]=scene;
  const [words,accepted,declined]=voice(hero,good,neutral,evil);
  const title=kind==="personal"?subject:(t.camp?"Camp raid · ":"Guild raid · ")+subject;
  const yes=kind==="personal"?"Grant one day · 4 gold":"Brace the stores · 2 timber";
  const no=kind==="personal"?"Refuse leave":"Leave unbraced · lose up to 4 provisions";
  return {title,words,yes,no,accepted,declined};
}
