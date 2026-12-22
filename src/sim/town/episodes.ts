import type {Hero} from "../hero";
import {createRng,hashText} from "../rng";
import type {TownState} from "./state";
import {voice} from "./voice";

// Saved indices keep the invitation and the outcome together, including across deferrals.
// Append new entries so an old letter always gets the right reply.
type Episode=[request:string,home:string,missed:string,after:string];
const friend:Episode[]=[
  ["My friend’s roof came down. I promised I’d help before the next rain.",
   "We got the roof on just as the rain started. You should’ve seen us dance.",
   "My friend slept under a leaking roof. I’m the one who has to explain why I wasn’t there.",
   "A scrap of dry paper came in the post. Just two words on it. ‘Still dry.’"],
  ["A friend’s opening a bakery. I promised to build the oven.",
   "We ruined six loaves getting the heat right. Ate all six.",
   "They opened with a borrowed oven. I still have the bricks.",
   "The baker sent me a loaf with my initials cut into the crust."],
  ["My oldest friend’s getting married. They’ve asked me to stand witness.",
   "I signed the register with a shaking hand. You’d think it was my wedding.",
   "Somebody else signed the register. I couldn’t bring myself to open the letter.",
   "A pressed flower fell out of the wedding portrait. I’m keeping both."],
  ["A friend lost a cart at the ford. I know where the current takes things.",
   "We found the cart halfway up a willow. The wheels still turn.",
   "They had to hire a boatman. I’d promised to do it for free.",
   "The cart’s back on the road. I get a free ride whenever it passes."],
  ["My friend’s ferry needs a new cable. I know the splice.","We took the first crossing together. Neither of us let go of the rail.","The ferry stayed tied up. The village had to walk the long way.","The ferryman sent me the first fare. A button from a little boy."],
  ["My friend’s mill has thrown a tooth. We carved the last set together.","The wheel turned before dawn. We had flour in our hair by breakfast.","They carried the grain upriver by hand.","A warm loaf arrived wrapped in my old apron."],
  ["A friend is taking the winter sheep up the pass. One pair of eyes won’t do.","We counted them three times. The extra one was a dog.","They sold half the flock to pay a drover.","They sent socks. The left one is a bit longer."]
];
const exam:Episode[]=[
  ["The surveyors are testing apprentices. I’ve been drawing maps after watch.",
   "I passed. They pinned my map up sideways and I still spotted the fault.",
   "The surveyors left. I drew that map for nothing.",
   "The surveyors sent my first correction back in print. There’s my name, tiny as a flea."],
  ["The healers are holding their practical exam. Will you spare me for it?",
   "I passed the splint test. My examiner hopped all the way down the stairs to prove it held.",
   "The healers packed up before I could sit the practical.",
   "A trainee asked me to check a sling today. That used to be me."],
  ["There’s a test for a guild clerk’s seal. I can balance the books in my sleep.",
   "I earned the seal. The examiner counted twice when I told him he’d overpaid me.",
   "They’ve closed the clerk’s register. Another year of copying sums.",
   "My first official receipt was for the price of my own seal."],
  ["The smiths are testing metal graders. I’ve saved a pocketful of samples.",
   "I passed. They slipped in painted lead and I caught it by weight.",
   "I missed the grading test. I’ve emptied my pockets.",
   "A smith sent me a puzzle in a little box. Two identical nails, one of them silver."],
  ["The pilots want someone who can read a river. I’d like to try.","I passed in the fog. I could hear the bend before I saw it.","The last test boat sailed without me.","My chart is nailed to the wharf. Someone’s added a good fishing spot."]
];
const family:Episode[]=[
  ["My @ is dying. I need to sit with them.","I got there in time. My @ knew my voice. Thank you for that.","",
   "I caught myself humming the tune my @ used to sing. I thought I’d forgotten it."],
  ["Word from home. My @ is dying. I promised I’d read to them.",
   "My @ made me skip straight to the ending. We’d both forgotten how funny it was.","",
   "I found the page my @ marked for me. There’s a joke pencilled in the margin."],
  ["My @ is dying. There’s something I should have said years ago.",
   "My @ squeezed my fingers once. That was answer enough.","",
   "I wrote down what I told my @. I want to remember the words exactly."],
  ["My @ is dying. They want to hear the old songs.","I forgot the last verse. My @ sang it for me.","","Someone sent the sheet music. I know the last verse now."],
  ["My @ is dying. I promised to bring them outside once more.","I carried my @ out to see the stars. We stayed till it got cold.","","I still look up for the star my @ pointed out that night."],
  ["My @ is dying. They’ve asked for a game of stones.","I let my @ win. They knew and made us play again.","","I found a little white stone in my coat pocket."],
  ["My @ is dying. They want me to learn the bread recipe.","My @ measured everything by the handful. My hands are bigger.","","The first batch fed the whole watch."]
];
export const qualifications=["Surveying","First aid","Bookkeeping","Metal grading","River pilotage"];
export const episodes={family,friend,exam};
export type Scene=keyof typeof episodes;
export function rotate(t:TownState,key:string,size:number){
  const counts=t.sceneCounts??={};
  const n=counts[key]??0;
  counts[key]=n+1;
  return n%size;
}
export function line(q:{kind:Scene;scene?:number;relative?:string},i:0|1|2|3){
  return (episodes[q.kind][q.scene??0]??episodes[q.kind][0]!)[i].replaceAll("@",q.relative??"guardian");
}
/** Reconstruct a shuffled deck from a stable seed and a saved cursor.
 * Keep the last card stable within a cycle so the next shuffle can check it. */
export function draw(t:TownState,key:string,size:number){
  const counts=t.sceneCounts??={};
  const n=counts[key]??0;
  counts[key]=n+1;
  const seed=(t.advisor?.seed??t.seed)+"|"+key;
  const shuffle=(salt:string)=>{
    const rng=createRng(hashText(seed+salt));
    const deck=Array.from({length:size},(_,i)=>i);
    for(let i=size-1;i>0;i--){
      const j=Math.floor(rng.next()*(i+1));
      [deck[i],deck[j]]=[deck[j]!,deck[i]!];
    }
    return deck;
  };
  const cycle=Math.floor(n/size);
  const deck=shuffle("|"+(size===2?0:cycle));
  if(size>2&&cycle>0&&deck[0]===shuffle("|"+(cycle-1)).at(-1))
    [deck[0],deck[1]]=[deck[1]!,deck[0]!];
  return deck[n%size]!;
}
export const request=(h:Hero,i:number)=>voice(h,
  ["Could someone cover for me?","I’ll trade watches if that helps.","May I take a few days?","I can finish my chores first.","I hate leaving you short."][i]!,
  ["I’ll make up the time.","My pack’s by the door.","I can leave at first light.","I’ll be back for the next rota.","Can you spare me?"][i]!,
  ["You can manage without me.","Find another hand.","I’ve bloody earned a break.","Someone else can take my turn.","Don’t send anyone after me."][i]!);
