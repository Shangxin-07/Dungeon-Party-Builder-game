import type {Hero} from "../hero";
import {createRng,hashText} from "../rng";
import type {TownState} from "./state";
import {voice} from "./voice";

// Saved indices keep the invitation and the outcome together, including across deferrals.
// Append new entries so an old letter always gets the right reply.
type Episode=[request:string,home:string,missed:string,after:string];
// The first twelve are tied to an origin. A shared pastime can belong to anyone.
export const origins = ["temple-orphan","miners-child","goblin-raised","farmhand","hunter","grave-digger","scholar","pilgrim","smuggler","sellsword","deserter","disgraced-noble"];
const pastime:Episode[]=[
 ["They’re taking down the old Temple door. I want the strip where they marked our heights.",
 "I was the shortest for five years running. There’s a little crown beside the last mark.",
 "They’d already split the wood for kindling when I got there.",
 "The little ones have started measuring themselves on the new door. They’ve left room for me."],
 ["They’re whitewashing the old pay hut. I want a rubbing of my father’s tally before they cover it.",
 "I knew that crooked seven anywhere. I got the whole line onto paper.",
 "All white now. I can still point to where his name was.",
 "An old hand saw my rubbing. The little ticks beside the tally are days my father took me to work."],
 ["It’s lantern night in my old warren. I’ve saved up a whole jar of beetles.",
 "My lantern came last. The other goblins have learnt to feed theirs pears.",
 "I let the beetles out. No sense keeping them another year.",
 "A parcel came up from the warren. Two pears and a jar with holes in the lid."],
 ["The farm’s showing a pumpkin I planted. I want to see them weigh it.",
 "We came third. I had to help lift the winner onto the scales.",
 "Third place, apparently. I’d have liked to hear them call it.",
 "Someone posted me a seed from the winner. I’ve put it in a pot by my bed."],
 ["The geese should cross the ridge tomorrow. I’d like to watch without a bow for once.",
 "I lay in the heather all morning. You feel the wings in your chest before you see them.",
 "Heard them go over while I was pulling my boots on.",
 "Found a grey feather caught in my cuff. I’m using it to mark my page."],
 ["The daffodils are out in the old burial ground. I put those bulbs in myself.",
 "There’s a whole yellow path now. I only planted six.",
 "The wind took the last flowers before I could go.",
 "The keeper sent me six bulbs. I’ve picked a spot here."],
 ["My old tutor is giving one last lecture. I still owe them a question.",
 "They made me come up and work it out on the board. I got it wrong again.",
 "Someone copied the lecture out for me. Left out all the jokes.",
 "My tutor sent back my workings. One small tick and three pages of objections."],
 ["They’re ringing all the wayside bells in order. I’d like to walk the last mile with them.",
 "I heard the first bell from the ford. By the last one I was singing.",
 "I heard the last bell from here. It sounded very far away.",
 "One of the walkers sent the words to the verse I kept getting wrong."],
 ["They’re racing little wooden boats on the coast. I know a current nobody else does.",
 "It worked. My boat went straight past the finish and out to sea.",
 "I’d carved a perfectly good boat. It’s sitting in my washbasin.",
 "A fisher found my boat two bays over. I’ve been charged for mooring."],
 ["The old company is putting on a play. I’m the second half of the horse.",
 "We missed our entrance and got the biggest laugh of the night.",
 "The horse went on without me. Apparently it was a pony.",
 "The front half wrote to ask if I’d be willing to swap ends next year."],
 ["A travelling fiddler knows a tune we used to march to. I’d like to hear how it ends.",
 "It turns into a dance halfway through. Nobody ever played us that bit.",
 "The fiddler moved on. I’m still stuck with the first eight bars.",
 "I caught myself dancing the last part while I swept the steps."],
 ["There’s a sale of old household things. I want to see if my chipped breakfast cup is there.",
 "It was in a box of odd saucers. I’d forgotten how small it was.",
 "The whole lot sold before I got there. I hope somebody uses it.",
 "I had my tea out of that cup this morning. Still leaks down the same side."],
 ["I’ve entered a whistling contest. I can do three birds and a kettle.",
 "A real blackbird joined in. They called it a duet and disqualified me.",
 "They held it without me. I’d been practising for weeks.",
 "The judges sent a second entry form addressed to the bird."],
 ["My friend’s little one is a tree in the pageant. I promised to sit where they can see me.",
 "I waved. The tree waved back and dropped half its leaves.",
 "They kept looking for me. I wish I’d been in that seat.",
 "A pressed leaf came in a letter. It says ‘To my audience’."],
 ["They’ve opened the skating pond up in the pass. I want to try my new skates.",
 "I fell down nine times. On the tenth go I got right across.",
 "It thawed. I hadn’t even laced the skates.",
 "Someone drew my nine falls on a scrap of paper. I’ve added the crossing."],
 ["I promised to sit for a friend’s first portrait. They’ve finally got the paints.",
 "They painted me asleep. Apparently it was the only time I held still.",
 "They painted the empty chair instead. I’d promised I’d be there.",
 "They’ve hung my portrait in the window. People keep telling me I look well rested."]
];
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
friend.push(
 ["My friend’s moving into a room of their own. We’ve got to get a bed up three flights of stairs.","We took the legs off. Should’ve thought of that two flights sooner.","They slept on the floor the first night.","A little drawing came of the room. There’s a chair by the window for me."],
 ["My friend’s first batch of honey is ready. I said I’d hold the jars.","I went home sticky from the elbows down.","They bottled it alone. I still have the labels.","They named a jar after me. It’s the one with the crooked lid."],
 ["A friend is learning their letters. They want me there when they sign their own name.","They signed it twice, just because they could.","They sent their first letter to someone else.","There was a letter for me today. Every word in the same careful hand."],
 ["My friend wants to try crossing the footbridge again. Last time we only got halfway.","We made it across. Coming back was easier.","They went the long way round again.","A note came today. ‘I crossed it alone.’"]
);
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
exam.push(
 ["The bell ringers are holding trials. I’ve been learning the changes on bits of string.","I passed. They let me ring the noon bell on my own.","I missed the trials. The strings are still up.","They’ve put my name down for the first wedding next month."],
 ["The dyers are testing colour mixers. I think I can match their blue.","I got my mark. My fingertips are still blue.","They’ve closed the dye vats for the test.","They sent a strip of cloth the colour of the sky before rain."],
 ["There’s a trial for court interpreters. I’ve been practising both sides of an argument.","I passed. They said I did the angry voice particularly well.","The court has moved on. I never got to try.","My first paid translation was an apology."]
);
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
export const qualifications=["Surveying","First aid","Bookkeeping","Metal grading","River pilotage","Bell ringing","Dyeing","Interpreting"];
export const episodes={family,friend,exam,pastime};
export type Scene=keyof typeof episodes;
export function rotate(t:TownState,key:string,size:number){
  const counts=t.sceneCounts??={};
  const n=counts[key]??0;
  counts[key]=n+1;
  return n%size;
}
export function line(q:import("./people").Connection & {kind:Scene;scene?:number;relative?:string},i:0|1|2|3){
  const name=q.person?.name;
  const text=(episodes[q.kind][q.scene??0]??episodes[q.kind][0]!)[i].replaceAll("@",q.relative??"guardian");
  if(!name)return text;
  if(q.encore)return [
    q.encore==="attended" ? name+" has a speaking part this time. I’ve been asked to sit in the same seat, so the tree knows where to look." :
      "I missed "+name+"’s pageant. I’ve been sent another ticket. There’s a seat circled twice in pencil.",
    name+" forgot the line. I rustled the programme like leaves and it all came back.",
    "I sent my ticket back to "+name+". I couldn’t bear to leave the seat empty.",
    name+" sent me a copy of the programme. Under ‘prompt’ it says my name."
  ][i]!;
  if(q.kind==="family"){
    if(i===0)return text.replace("My "+q.relative+" is dying","My "+q.relative+" "+name+" is dying").replace("sit with them","sit with "+name);
    return text.replace("My "+q.relative,"My "+q.relative+" "+name).replace("my "+q.relative,"my "+q.relative+" "+name);
  }
  if(q.person?.role==="friend’s child"||q.person?.role==="daughter"){
    if(i===0)return (q.parentName?"My friend "+q.parentName+"’s little one, "+name+",":"My daughter "+name)+" is a tree in the pageant. I promised to sit where they can see me.";
    if(i===3)return "A pressed leaf came in a letter from "+name+". It says ‘To my audience’.";
  }
  if(q.person?.role==="friend"){
    if(i===0)return text.replace(/^(My oldest friend|My friend|A friend)/,"My friend "+name)
      .replace(/’s (opening|getting|moving)/," is $1").replace("for a friend’s","for "+name+"’s");
    if(i===3)return text.replace(/^They /,name+" ");
  }
  if(q.person?.role==="old tutor")return text.replace("My old tutor","My old tutor "+name).replace("My tutor",name);
  return text;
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
  ["Could someone cover for me?","I’ll trade watches if that helps.","May I take the time off?","I can finish my chores first.","I hate leaving you short."][i]!,
  ["I’ll make up the time.","My pack’s by the door.","I can leave at first light.","I’ll be back for the next rota.","Can you spare me?"][i]!,
  ["You can manage without me.","Find another hand.","I’ve bloody earned a break.","Someone else can take my turn.","Don’t send anyone after me."][i]!);
