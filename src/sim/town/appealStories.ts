export const appealKinds=["famine","refugees","conflict","aid"] as const;
export type AppealKind=typeof appealKinds[number];
export type Response="fund"|"share"|"decline";

type Story={
  title:string;
  request:string;
  outcome:Record<Response,string>;
  lines:Record<"good"|"neutral"|"evil",string>;
};

// Keep each request, debate and three possible letters together. A village
// can handle every case on its own given time, including during the Long Peace.
const stories:Record<AppealKind,Story[]>={
  famine:[
    {
      title:"The seed jar",
      request:"I’ve got the key to the seed store. Three families have asked me to open it for supper. What do we plant if I do?",
      outcome:{
        fund:"The grain merchant took the guild’s gold. Every family went home with a sack and the seed jar stayed sealed.",
        share:"The village stretched the guild’s food with garden roots. The key went back on its hook.",
        decline:"The families ate the smallest seed jar. The rest will sow all but the last few rows."
      },
      lines:{
        good:"Buy the grain. I’d like that keeper to sleep through a knock at the door.",
        neutral:"Let them count the mouths. A share from our stores could see them through.",
        evil:"That seed belongs to somebody. Let the owner decide how hungry to get."
      }
    },
    {
      title:"Flour on the stairs",
      request:"Rain came through the store roof. There’s flour paste halfway down the stairs and a queue outside for bread I can’t give them.",
      outcome:{
        fund:"The baker bought fresh flour and handed hot loaves out through the window while the roofers worked.",
        share:"With food from the guild on the tables, the bakers had time to dry the upper sacks and get a batch away.",
        decline:"The bakers pooled their private flour. A new roof went on and the queue finally got its bread."
      },
      lines:{
        good:"Pay the baker now. Nobody should have to stand there smelling that first loaf and wondering.",
        neutral:"They’ve got hands for the roof. Offer food for the queue while they fix it.",
        evil:"Where’s the bastard who laid that roof? Send the bill to him."
      }
    },
    {
      title:"Two empty panniers",
      request:"The pack train turned back at a broken culvert. We’ve boiled the last of the beans. The mules came in carrying nothing but their bells.",
      outcome:{
        fund:"Paid porters brought the beans across the gap in baskets. The sound of mule bells drew a cheer.",
        share:"The guild’s food fed a work party. They laid a narrow crossing and brought the first loads over by hand.",
        decline:"The mule drivers found a longer track. They arrived to find every cooking pot lined up at the gate."
      },
      lines:{
        good:"Hire every porter who’ll take a basket. I want those pots boiling again.",
        neutral:"Feed the repair crew if we can. They’ll want that crossing for the next load too.",
        evil:"The drovers took a fee to deliver beans. They can bloody well earn it."
      }
    },
    {
      title:"The chalk debt",
      request:"The price of meal doubled. Every name on the grocer’s slate is underlined now. Even the folk who sweep the shop have gone hungry.",
      outcome:{
        fund:"The grocer accepted the guild’s payment, wiped the slate and weighed out meal for every name on it.",
        share:"The guild’s provisions went to the families on the slate. A village buying circle secured a fair price for the next lot.",
        decline:"The debtors agreed to unload carts for the grocer. The chalk came off a name at a time."
      },
      lines:{
        good:"Clear the slate before somebody has to beg in front of their neighbours.",
        neutral:"Offer rations while they bargain. Pay that price and the next sack will cost just as much.",
        evil:"The grocer’s found a way to collect every bad debt in the village. Clever. No."
      }
    },
    {
      title:"The smallest ladle",
      request:"The kitchen’s down to one pot for the whole street. I’ve changed ladles twice to make it reach. Yesterday a boy brought a thimble for a joke.",
      outcome:{
        fund:"The cooks bought enough for a second pot. The boy came back with a mixing bowl and got a laugh.",
        share:"Neighbours added onions and peas to the guild’s food. The big ladle came off its peg again.",
        decline:"A round of the outlying houses turned up enough dried peas to open a second kitchen."
      },
      lines:{
        good:"Give the cooks the gold. Let the lad see somebody go back for seconds.",
        neutral:"Ask what the neighbours can put in. We could give them the makings of a decent stew.",
        evil:"A good joke gets you a copper from me. It doesn’t buy the whole bloody street dinner."
      }
    },
    {
      title:"Holes in the bins",
      request:"Mice have been living like lords under the grain bins. Only husks came out this morning. I’ve got a dozen households with nothing to grind.",
      outcome:{
        fund:"A dealer supplied meal in lidded crocks. The village put a bounty on mice and paid out twice before breakfast.",
        share:"The households shared the guild’s provisions and lined the repaired bins with scraps from the tinsmith.",
        decline:"The households traded two fine rugs for barley. The tinsmith finished the bins just as the sacks arrived."
      },
      lines:{
        good:"Buy them meal they can use straight away. Fixing a bin won’t fill a bowl.",
        neutral:"Send food on condition they line those bins. I’d rather feed the dozen households than the mice.",
        evil:"They’ve been keeping livestock under the floor. Tell them to get a cat."
      }
    }
  ],
  refugees:[
    {
      title:"Smoke in the blankets",
      request:"Families fled a row of burning cottages with the blankets off their beds. The hall smells of smoke. There’s nowhere dry to hang anything.",
      outcome:{
        fund:"A paid crew opened the old guest rooms. Each family found a dry quilt folded at the foot of a bed.",
        share:"The carpenter cut the guild’s planks into drying racks. Neighbours brought fresh bedding while the blankets aired.",
        decline:"House by house the village took the families in. The last blanket came down from a borrowed washing line."
      },
      lines:{
        good:"Pay for rooms. There’s a whole night between getting out of a fire and seeing what’s left.",
        neutral:"A few planks could keep the hall fit to sleep in. Ask the carpenter to do the cutting.",
        evil:"Empty rooms, paying guests and somehow we’re the ones getting the bill. Pass."
      }
    },
    {
      title:"Boots above the water",
      request:"The flood drove six families up here. They’ve tied their boots to the rafters of the store shed. The floor is wet enough to paddle in.",
      outcome:{
        fund:"The inn opened its loft for the guild’s coin. Six families climbed up to dry beds with their boots in their hands.",
        share:"The families set the guild’s planks across spare casks and laid bedding above the puddles.",
        decline:"The water fell. The families scrubbed the shed together and slept on fresh straw."
      },
      lines:{
        good:"Take the loft for them. The little ones have stood in cold water long enough.",
        neutral:"They’ve got casks. Let them build sleeping platforms with boards from here.",
        evil:"If the inn wants six families buying breakfast for a month, it can give them the loft."
      }
    },
    {
      title:"Curtains at the school",
      request:"A gale stripped the roofs off the far cottages. We’ve put the families in the schoolroom. One old fellow walks half a mile to change his shirt.",
      outcome:{
        fund:"The guild paid for canvas screens and warm quarters. The old fellow hung his spare shirt over his own door.",
        share:"Parents made screen frames from the guild’s boards. The pupils offered their painted scenery for curtains.",
        decline:"The teacher gathered enough spare sheets to divide the room. Lessons moved into the porch."
      },
      lines:{
        good:"Buy the screens. Picking up the pieces is hard enough without an audience.",
        neutral:"Offer wood for frames. A school full of families ought to manage the curtains.",
        evil:"A half-mile walk? He can take the scenic way back for all I care."
      }
    },
    {
      title:"The third step",
      request:"The ground shifted beneath a terrace of houses. We’ve found beds for everyone at the hall, but two folk have to be carried up the broken steps.",
      outcome:{
        fund:"A joiner replaced the steps and fitted a stout rail. Both guests came down to breakfast under their own steam.",
        share:"The guests used the guild’s planks to bridge the broken steps. A neighbour fixed a handrail beside them.",
        decline:"The village cleared a pair of rooms at street level. The two guests now hold court by the front door."
      },
      lines:{
        good:"Hire the joiner. Nobody ought to have to ask permission to go outside.",
        neutral:"They can make a sound approach with a few good boards and a spare pair of hands.",
        evil:"The hall had rotten steps before these folk arrived. I’m damned if we’re paying for them."
      }
    },
    {
      title:"A place for the cradle",
      request:"Lightning split the old lodging house. The guests are safe in the meeting room, but the only place for a baby’s cradle is under the clerk’s desk.",
      outcome:{
        fund:"A paid crew made a snug nursery in the side room. The clerk reclaimed the desk and promptly fell asleep at it.",
        share:"The guests made a partition from the guild’s planks. A cradle and a chair just fit behind it.",
        decline:"The clerk moved the desk into the passage. Neighbours hung quilts round the newly empty corner."
      },
      lines:{
        good:"Pay to open that side room. Whoever’s sitting up with the baby needs a quiet corner too.",
        neutral:"Give them boards for a partition. They’ve already got a roof and a cradle.",
        evil:"Move the bloody desk. I believe the clerk can manage that without a grant."
      }
    },
    {
      title:"The barrow of keys",
      request:"A landslip shut a whole lane of folk out of their homes. They’re sleeping in borrowed rooms. I’ve got their salvaged belongings heaped in a barrow.",
      outcome:{
        fund:"The guild paid a storekeeper to sort and guard the belongings. Every household got a key to its own little locker.",
        share:"The families built shelves with the guild’s planks. Each shelf bears a name and the old number of a door.",
        decline:"The hosts cleared their cupboards a shelf at a time. The last thing claimed was a ring of front door keys."
      },
      lines:{
        good:"Hire the storekeeper. Losing a home is bad enough without losing the few things you saved.",
        neutral:"Planks for shelves would do it. Let the owners sort out whose spoons are whose.",
        evil:"Take charge of that lot and every missing spoon turns out to be silver. Keep us out of it."
      }
    }
  ],
  conflict:[
    {
      title:"The crooked footpath",
      request:"The old path to the well bends across a kitchen garden. The gardener’s planted cabbages on it. Yesterday the water carriers planted them back in a straight line.",
      outcome:{
        fund:"The surveyor found the old right of way and negotiated a bend round the cabbages. Both sides signed the new map.",
        share:"The carriers cut stakes from the guild’s timber. The gardener marked a path between the beds wide enough for two buckets.",
        decline:"The gardener offered a strip along the wall in exchange for a bucket of water each morning. The carriers agreed."
      },
      lines:{
        good:"Pay for a fair survey before somebody has to choose between clean water and a winter garden.",
        neutral:"Offer timber for stakes. They can walk the path together and mark what works.",
        evil:"A gardener against a street full of thirsty neighbours? Save the gold. I know how this ends."
      }
    },
    {
      title:"The hot end of the oven",
      request:"Bread and pies share one oven. Both sets of bakers claim the first heat. This morning each waited for the other to light it.",
      outcome:{
        fund:"A paid oven keeper set the baking order by temperature. Warm pies and fresh bread reached the stalls together.",
        share:"The bakers carved turn tokens from the guild’s timber. Whoever has the first token brings the kindling.",
        decline:"After a week of cold breakfasts the two sides agreed to alternate mornings. The first loaf went to the pie maker."
      },
      lines:{
        good:"Hire a keeper. Everyone else is going hungry over an argument about crusts.",
        neutral:"Supply wood for a tally. Once they’ve agreed on turns they can manage the fire themselves.",
        evil:"I’d pay to see how long a baker can sulk on an empty stomach. Nothing for the oven, though."
      }
    },
    {
      title:"An inch of shade",
      request:"The stallholders swear the awning creeps a little further towards the cloth sellers every morning. Now the cheese seller’s measuring the shadow with a rind.",
      outcome:{
        fund:"The guild hired an awning maker to extend the cover. The cheese seller presented the cloth sellers with the measuring rind.",
        share:"New posts cut from the guild’s timber divided the shade evenly. Each trader tied a corner in full view of the rest.",
        decline:"The traders swapped pitches for a few days. The cloth sellers offered half their shade before the cheese began to run."
      },
      lines:{
        good:"Pay to extend the awning. Give them something they can all stand under.",
        neutral:"Send timber for fixed posts. They can set the line at noon with everyone there.",
        evil:"A man who sells cheese by weight can buy his own damn shade."
      }
    },
    {
      title:"The bell at dawn",
      request:"The night hands want the dawn bell stopped. The early hands say they’ll lose their wages if it falls silent. Both have brought me petitions longer than the rope.",
      outcome:{
        fund:"A paid caller took the early round, tapping only the shutters with white cords. The night hands slept on.",
        share:"The early hands made door clappers from the guild’s timber. The last night hand taps them on the way home.",
        decline:"The two shifts agreed to wake their own replacements. The bell now sounds just once at midday."
      },
      lines:{
        good:"Hire the caller. The folk coming off shift ought to get a decent sleep.",
        neutral:"They pass each other’s doors. Offer timber for clappers and let them try a quieter round.",
        evil:"I can sleep through a forge hammer. Tell the soft bastards to buy wool for their ears."
      }
    },
    {
      title:"Two ends of a rope",
      request:"The neighbours strung a washing line across the lane. Now the carters cut it down whenever it catches a load. I’ve been handed half a shirt as evidence.",
      outcome:{
        fund:"A hired rigger put the line on pulleys. The first cart passed beneath a row of shirts with room to spare.",
        share:"The neighbours set taller props made from guild timber. A carter brought the highest load in the yard to test them.",
        decline:"The carters promised to finish deliveries before the washing went out. The two halves of the shirt went home together."
      },
      lines:{
        good:"Pay the rigger. A clean shirt and a day’s wages are both worth keeping.",
        neutral:"Give them the wood. The carters know exactly how high those props need to be.",
        evil:"Half a shirt is half a rag more than they had yesterday. Let them sort it out."
      }
    },
    {
      title:"The last dry bay",
      request:"The potters and the wheelwrights both rent the same end of the drying shed. I’ve seen both leases. The clerk’s seal is beautiful on each.",
      outcome:{
        fund:"The guild paid an arbiter to rewrite both leases. The clerk gave up a storeroom to make up the missing space.",
        share:"The tradesfolk built a high rack with the guild’s timber. Pots dry overhead and wheels stand below.",
        decline:"The tenants brought both leases to the clerk’s supper table. By the end of the week each had a separate bay."
      },
      lines:{
        good:"Get them an arbiter. Neither tenant should lose a living over a clerk’s mistake.",
        neutral:"Offer beams for a rack. They’ve enough height in there for two trades.",
        evil:"One shed, twice the rent. Now there’s a clerk worth hiring. Don’t spoil it."
      }
    }
  ],
  aid:[
    {
      title:"The last blue bottle",
      request:"The healer gave out the last healing draught after a cart tipped over in the square. There are still two drivers waiting on the bench.",
      outcome:{
        fund:"A neighbouring apothecary sold the healer a case of draughts. The two drivers left the bench to argue over the reins.",
        share:"The village apothecary turned the guild’s glowcaps into healing draughts. The bench is empty again.",
        decline:"The apothecary called in a debt for a pair of draughts. Both drivers are back on their feet."
      },
      lines:{
        good:"Buy a whole case. I’d sooner see a spare bottle on a shelf than another driver on that bench.",
        neutral:"Offer glowcaps. Their own apothecary can do the brewing.",
        evil:"Who owned the cart? Start emptying that purse before you get to mine."
      }
    },
    {
      title:"The quiet round",
      request:"Our night nurse carries a smoking lamp from bed to bed. By the time the last patient gets a drink, the first is awake and coughing again.",
      outcome:{
        fund:"A lamp maker fitted clean lights along the ward. For the first time in a week the nurse heard the clock strike three.",
        share:"The nurse hung the guild’s glowcaps in little nets above the water jugs. The old lamp went out for good.",
        decline:"The nurse borrowed a pair of glass lanterns from the watch. The patients slept through the next round."
      },
      lines:{
        good:"Pay for proper lights. Sleep’s precious when you’re in pain.",
        neutral:"We could spare glowcaps for the jugs if we’ve got them. Ask the nurse to find some netting.",
        evil:"A ward full of coughing people and they blame the lamp. Keep the purse shut."
      }
    },
    {
      title:"The long way round",
      request:"Our healer is carrying a heavy case on every house call. One wheel came off the handcart. The last houses on the round have waited two days for their draughts.",
      outcome:{
        fund:"The guild paid for a sound cart and a driver. The healer began at the far end of the round this time.",
        share:"The apothecary brewed a second batch from guild glowcaps. Volunteers carried the bottles to the far houses in pairs.",
        decline:"The wheelwright fitted a spare wheel between jobs. The healer made the last call before the supper bell."
      },
      lines:{
        good:"Hire a cart and a driver. People at the end of a road hurt just as much as the rest.",
        neutral:"Offer the makings of a second batch. There must be somebody there who can carry two bottles.",
        evil:"I’ll be damned if we’re paying a driver every time a wheel comes off. Leave it."
      }
    },
    {
      title:"The cupboard latch",
      request:"The latch gave way on the infirmary cupboard. We swept up a small fortune in glass and the recovery beds are full. Can you help replace the potions?",
      outcome:{
        fund:"A merchant restocked the infirmary. The carpenter tested the new latch with a cupboard full of stones first.",
        share:"The infirmary used the guild’s glowcaps and borrowed bottles. The fresh potions are on the lowest shelf.",
        decline:"The village held a collection for replacements. The carpenter put in a new latch without charging a penny."
      },
      lines:{
        good:"Buy replacements now. The folk in those beds have done nothing to deserve a longer stay.",
        neutral:"They’ll need bottles as well as glowcaps. Let them find the glass and we can cover the rest.",
        evil:"A cupboard full of gold hanging on a penny latch. I’m happy to let them learn that lesson."
      }
    },
    {
      title:"The unmarked door",
      request:"Twice this week a family looking for the night healer has knocked at the wrong house. The doors are all alike once the street lamps go out.",
      outcome:{
        fund:"A sign painter set a lit blue hand above the healer’s door. It can be seen from either end of the street.",
        share:"The neighbours put one guild glowcap at the corner and one over the healer’s door. A little painted arrow joins the two.",
        decline:"The neighbours carved a hand on the gate and hung a bell by the latch. The next caller found the right house."
      },
      lines:{
        good:"Pay for a sign they can see from the corner. Every wrong door costs somebody time.",
        neutral:"Two glowcaps would mark the turn and the door. The neighbours can put them up.",
        evil:"Let the healer pay for the bloody sign. Who gets the fee when a patient finds the place?"
      }
    },
    {
      title:"A day off for the healer",
      request:"Our healer has worked ten nights running. This morning I caught them trying to unlock the surgery with a spoon. Could you help us find relief?",
      outcome:{
        fund:"A paid relief healer took over the night rounds. The regular healer slept till noon and asked for the spoon back.",
        share:"The local apothecary accepted the guild’s glowcaps for a turn on night duty. The healer finally got a full night’s sleep.",
        decline:"The village arranged an exchange of shifts with the next practice. The healer went home and drew the curtains."
      },
      lines:{
        good:"Pay for relief before there’s another patient and one less healer.",
        neutral:"Offer glowcaps to whoever takes a night shift. Let the village arrange the rota.",
        evil:"Ten nights? Ask how much they’ve pocketed in fees before we start passing a hat."
      }
    }
  ]
};

export const appealStoryCount=6;
export function appealStory(kind:AppealKind,index:number){
  return stories[kind][index%appealStoryCount]!;
}
