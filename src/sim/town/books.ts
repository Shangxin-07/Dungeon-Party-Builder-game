import type { TownState } from "./state";

// The first five volumes already exist in saves. Keep their numbers stable.
// Each later volume returns to an earlier object with a different question.
type Effect = "trust"|"gold"|"relief"|"linen"|"wood"|"help"|"feast"|"rest"|"courage";
type Book = {
  title:string;
  text:string;
  options: readonly [string,Effect,string][];
};
export const shelf: readonly Book[] = [
  {
    title:"The practice post",
    text:"The fencing pupil carved a little handprint at knee height. Every year it climbs an inch. The yard wants the post for firewood.",
    options:[
      ["Keep the handprints","trust","I oiled the wood. A thumbprint came up beside the last mark."],
      ["Turn it into a bench","rest","You can sit with your hand in the print of somebody your own age."],
      ["Salvage the sound planks","wood","I kept the top inch in my pocket. It was the only bit without a mark."]
    ]
  },{
    title:"Postage owing",
    text:"The clerk recognised the seal. A sack of letters from that street has been sitting under the sorting table for years.",
    options:[
      ["Sell the sack’s silver buckle","gold","The postman sewed on a wooden button. It works just as well."],
      ["Read the addresses at supper","feast","We found a forwarding address for every house but one."],
      ["Take the long walk to the old street","courage","I found the street. Somebody had painted a new name on every door."]
    ]
  },{
    title:"The silver backing",
    text:"An apprentice scraped the silver off a mirror. She wanted to see who was holding the other sword. There’s a garden behind it.",
    options:[
      ["Sit in the garden","relief","I sat under a pear tree and watched the rain go up."],
      ["Ask the gardener for cuttings","help","The gardener promised to send the prunings up by cart."],
      ["Give the apprentice the key","trust","She came back with mud on her knees and a perfectly ordinary pear."]
    ]
  },{
    title:"An hour off the rota",
    text:"The nurse’s rota leaves one hour blank every week. A fiddle tune is pencilled into the gap.",
    options:[
      ["Leave that hour free","rest","Nobody filled it in. For once the whole watch had time for tea."],
      ["Try the tune at supper","feast","We got the last bar wrong. Someone down the street played it back to us."],
      ["Unpick the linen music cover","linen","I copied the tune onto the back of a bill before cutting the stitches."]
    ]
  },{
    title:"The crooked stair",
    text:"The builder drew the same crooked step on every plan. I found one in the timber yard. Something rattles inside.",
    options:[
      ["Open it in front of the yard hands","gold","Ten coins, each with a little stair scratched into the rim."],
      ["Mark the step and leave it alone","trust","Every apprentice knows where to step now."],
      ["Replace it and keep the old oak","wood","There was a loose nail inside. I’d built it up into a treasure by then."]
    ]
  },{
    title:"The last measurement",
    text:"The pupil’s final entry gives a height, a date and a new occupation. Toymaker. There’s a pattern for a tiny wooden sword.",
    options:[
      ["Order the offcuts","help","The toymaker sent word that the cart is coming."],
      ["Carve one for the mantel","courage","It took four tries. The first three are excellent spoons."],
      ["Finish the puzzle in the handle","relief","I spent an afternoon fitting six little blocks together. I forgot the pit entirely."]
    ]
  },{
    title:"A door with two numbers",
    text:"Two families claim the same address. They both remember a blue door and the smell of bread.",
    options:[
      ["Bring the families together","feast","The baker had moved house and taken the door along."],
      ["Make two sets of house numbers","wood","The signwriter let us keep the spare boards."],
      ["Let the families settle the address","trust","They agreed to share the number. One has added a little loaf beside it."]
    ]
  },{
    title:"The orchard in winter",
    text:"Pressed between two sheets of silver is a pear blossom that smells of snow. The gardener has drawn a path through the frost.",
    options:[
      ["Follow the path alone","courage","At the far end I saw myself at the near end, waving me on."],
      ["Hang the blossom in the bunkroom","rest","We slept with the smell of fresh snow in the room."],
      ["Sell the silver sheets","gold","The buyer polished them until the orchard vanished."]
    ]
  },{
    title:"The fiddler’s hands",
    text:"The nurse wrote down a way to wind cloth round a stiff wrist so the fingers can still reach the strings.",
    options:[
      ["Roll spare dressings","linen","I marked where to leave room for the thumb."],
      ["Try the exercise myself","relief","By the last stretch I could touch my palms together again."],
      ["Teach the fingering at supper","feast","Half the table played the tune on imaginary fiddles."]
    ]
  },{
    title:"The builder’s signature",
    text:"At the foot of the plans there’s a row of tiny marks. Every hand that worked on the stair signed it, right down to the child who fetched water.",
    options:[
      ["Find room for the missing signatures","trust","We left a space for the people who repair it after us."],
      ["Make a rubbing for myself","courage","I can feel the dents through the paper."],
      ["Ask the yard to send the spare beams","help","The foreman put our name on the next load."]
    ]
  },{
    title:"The pencilled inch",
    text:"There’s a mark above the last measurement. Someone stood on tiptoe. The child’s grown now and wants it rubbed out.",
    options:[
      ["Hand over the eraser","trust","They kept it after all."],
      ["Mark our own heights","feast","The tallest mark belongs to a hat."],
      ["Copy the scale for the yard","wood","The joiner paid in offcuts."]
    ]
  },{
    title:"A letter for either door",
    text:"A child at the house with two numbers has written to the moon. The address is quite precise.",
    options:[
      ["Deliver it to the lookout","courage","The moon got it just before dawn."],
      ["Make a paper moon","rest","We spent the afternoon cutting out stars."],
      ["Put a reply under each door","trust","They wrote back to both moons."]
    ]
  },{
    title:"Rootstock",
    text:"Pressed between the orchard plans is a slip of pear wood. It’s still green under the bark.",
    options:[
      ["Take it to the grafter","gold","He paid for the cutting and kept the page."],
      ["Plant it by the bunks","relief","I sat with my back against the warm wall afterwards."],
      ["Find the orchard keeper","help","She offered a cart of winter pruning."]
    ]
  },{
    title:"An empty chair in the band",
    text:"The fiddler left a blank bar in the score. A note in the margin asks for a sound from home.",
    options:[
      ["Tap out the mine bell","courage","My hands remembered the all-clear."],
      ["Ask the cooks","feast","A wooden spoon on a pot. That was home for half the room."],
      ["Leave it silent","relief","I could hear the rain on the roof."]
    ]
  },{
    title:"The apprentice’s thumb",
    text:"Someone has made a rubbing of the smallest mark on the stair. Its owner wants to sign again, this time with a name.",
    options:[
      ["Hold the lamp","trust","It took all evening. Every letter is straight."],
      ["Give them the afternoon","rest","We took turns on the landing."],
      ["Trade the rubbing for supplies","linen","The archivist wrapped it in clean linen and gave us the rest."]
    ]
  }
];

export const benefit: Record<Effect,string> = {
  trust:"+1 trust",gold:"10 gold",relief:"−15 fatigue",linen:"+2 bandages",wood:"3 timber",
  help:"4 timber in two days",feast:"fit heroes at home +2 morale",rest:"fit heroes at home −5 fatigue",courage:"+5 morale"
};

export type Reading = { day:number; who:string; name:string; title:string; choice:string; words:string };
export function previousReading(t:TownState, volume:number) {
  const earlier = t.evenings?.readings?.[(volume+shelf.length)%(5+shelf.length)];
  return earlier ? "Day "+earlier.day+" · "+earlier.name+" · "+earlier.title+" · "+earlier.choice+". " : "";
}
