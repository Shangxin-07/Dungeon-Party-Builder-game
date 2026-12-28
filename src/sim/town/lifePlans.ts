import {hashText} from "../rng";
import type {Hero} from "../hero";
import type {Person,Visit} from "./people";
import type {TownState} from "./state";

// Each chapter has an invitation, a return, a missed occasion and a later letter.
// Keep the civilian's story moving even when the hero cannot be there.
const plans={
  choir:{motive:"glory",title:"A voice in the choir",steps:[
    ["{n} is auditioning for the river choir. I promised to sing the low part behind the curtain.","I saw {n} start to shake. I came in a bar early and we both started laughing.","{n} sang alone. I’d learnt every bloody note.","{n} got in. They’ve asked if the low voice behind the curtain wants a place too."],
    ["{n} has a solo at the ferry landing. I want to hear it from the far bank.","I could hear {n} clear across the river. I sang back.","I got to the landing after the ferryman had put the ropes away.","The ferryman drew two little mouths on my ticket. One on each bank."],
    ["{n} is leading the choir now. They want me in the front row for the first rehearsal.","{n} gave me the first note. I held it until I ran out of breath.","The choir filled my place. It was odd hearing the tune from outside.","{n} has written my name in the score. In pencil, in case I get big ideas."]
  ]},
  stall:{motive:"gold",title:"A stall of our own",steps:[
    ["{n} has rented half a market stall. I want to paint the price board myself.","{n} let me do the lettering. We spent longer on the flourishes than the prices.","{n} chalked the prices on a crate. I still have the brush.","{n} sent a rubbing of the first coin. It’s going over my bunk."],
    ["{n} wants me at the first night market. We’ve been arguing about lantern colours for weeks.","I brought a red lamp. {n} brought a blue one. We had the only purple stall.","{n} had to close before dark. I had the spare lamp.","We’ve settled on purple. Apparently people remember it."],
    ["{n} has a whole stall now. I want to help put up the shutters.","We carved our initials where only the person locking up can see them.","{n} got the shutters up before I could get away.","{n} sent me a spare key. I keep finding it in my pocket and smiling."]
  ]},
  recipes:{motive:"knowledge",title:"A book of kitchen secrets",steps:[
    ["{n} is collecting old recipes. I want to measure what a handful actually means.","We measured six hands. {n} has given each one a page.","{n} left a blank outline where my hand should have been.","The biggest hand in the book belongs to the smallest cook."],
    ["{n} found a recipe with the last line torn off. I want to try both endings.","One loaf rose. The other held the door open while we cleared the smoke.","{n} tried one ending. Nobody will tell me which.","{n} pressed a little burnt crust into the margin."],
    ["{n} is binding the book. I’ve been saving a strip of good leather for the spine.","We put a pocket in the back for all the things we got wrong.","The book is bound. My strip of leather is still rolled up under my bed.","{n} sent the index. Under ‘disasters’ it says ‘see also bread’."]
  ]},
  walks:{motive:"comrades",title:"The slow walkers",steps:[
    ["{n} is starting a walking club for people who can’t keep up. I want to be last.","We went as far as the first stile. {n} called that a good start.","They reached the stile without me. I’d wanted to be there for that.","{n} sent a map. The only things marked are places to sit."],
    ["{n} found a path without any steps. I want to try it with the slow walkers.","We took all morning to get to the view and rather longer to leave it.","I missed the walk. {n} tried to describe the view. It wasn’t the same.","Someone named the steepest bit after me. It’s nearly flat."],
    ["{n} is putting a bench at the turn of the path. I’d like to be there when they sit down.","We tested the bench until the stars came out.","The bench is in. I saw it from the road on my way back.","{n} sent the words they carved on the back. ‘We’ll wait here.’"]
  ]},
  stage:{motive:"glory",title:"Behind the curtain",steps:[
    ["{n} has a part in a play. I want to make the thunder.","{n} gave the signal. I dropped the whole tray of spoons.","Somebody else got to do the thunder. I’m a little jealous.","The spoons have their own line in the programme."],
    ["{n} wants a storm for opening night. I’ve been practising with dried peas.","{n} said the rain was perfect until I sneezed.","The storm went ahead without me. I’m still finding peas in my boots.","The front row opened umbrellas. {n} swears it’s true."],
    ["{n} is directing the last performance. I want to take a bow with the stagehands.","They called us out from behind the curtain. I bowed so low my hat came off.","The curtain came down before I could get there.","{n} sent a little tin cloud. It rattles when I walk."]
  ]},
  fair:{motive:"gold",title:"The swap table",steps:[
    ["{n} reckons we can trade a button for a fiddle without spending a coin. I want to see the first swap.","One brass button bought us three lengths of ribbon. We’re on our way.","{n} made the first trade alone. I never even saw the ribbon.","{n} has traded the ribbon for a box of chalk."],
    ["{n} has traded up to a little clock. I want to take it to the fair.","We came home with a fiddle case. Empty, of course.","{n} took the clock to the fair. I missed the haggling.","There’s a bow sewn inside the lining. {n} found it by sitting on the case."],
    ["{n} finally has the fiddle. I promised to be the first audience.","Awful. Glorious. I made {n} play it again.","I missed the first tune. The neighbours assure me I’ll hear the next one.","{n} wants to know what we could get for two buttons."]
  ]},
  birds:{motive:"knowledge",title:"Calls at first light",steps:[
    ["{n} keeps hearing a bird before dawn. I want to find out what it is.","We lay in the wet grass until it sang. Neither of us knew the tune.","{n} heard it again. I was counting lamps.","{n} sent three notes on a scrap of paper. I can almost whistle them."],
    ["{n} has spotted a nest in the reeds. I want to sketch it from the bridge.","We drew the same nest from opposite ends of the bridge.","{n} waited at the bridge until the light went.","{n} marked the spot with a tiny feather on my map."],
    ["{n} thinks the young birds will fly today. I want to be there.","The first one landed on my sleeve. {n} hardly dared breathe.","They flew. I wish I’d seen the little one try.","{n} hears the call from both sides of the stream now."]
  ]},
  quilt:{motive:"comrades",title:"Every hand a square",steps:[
    ["{n} is making a quilt out of old work shirts. I want to cut my own square.","I chose the pocket. {n} let me leave the button on.","{n} cut my square for me. I’d have chosen the pocket.","{n} tucked a spare button in the envelope."],
    ["{n} has all the squares laid out. I want to help decide which neighbours go together.","We spent all afternoon keeping two old enemies apart, even in cloth.","{n} laid it out alone. I know how much that floor hurts the knees.","{n} sent a sketch. There’s room for one more row."],
    ["{n} is hanging the finished quilt in the meeting room. I want to see who recognises their shirt.","Everyone found their square. Two old enemies even stood together.","I missed the unveiling. {n} says everyone stayed till dark.","{n} has started a second quilt. This one’s all sleeves."]
  ]}
} as const;

export type PlanKey=keyof typeof plans;
export type Plan={key:PlanKey;step:number;previous?:number;attended?:boolean};
export const planTitle=(plan:Plan)=>plans[plan.key].title;
export function planLine(plan:Plan,name:string,i:0|1|2|3){
  const words=plans[plan.key].steps[plan.step]![i].replaceAll("{n}",name);
  if(i||plan.previous===undefined)return words;
  const lead=plan.attended?["","You let me go last time. ","You made time for us before. "]:
    ["","I missed the start of this. ","I couldn’t get away last time. "];
  return lead[plan.step]+words;
}

export function availableContact(t:TownState,id:string){
  const person=t.people?.[id];
  if(!person?.life||person.joined||person.absence)return false;
  const kin=t.families?.flatMap(f=>Object.values(f.kin)).find(k=>k.personId===id);
  return !kin||kin.state==="alive";
}

export function nextPlan(t:TownState,h:Hero,history:readonly Visit[]){
  const last=history.slice().reverse().find(v=>v.plan);
  if(last?.plan){
    if(!last.personId||!availableContact(t,last.personId)||(last.plan.step>=2&&last.outcome!=="cancelled"))return;
    const due=(last.returned??last.day)+36;
    if(t.day<due||(!last.returned&&last.outcome!=="missed"&&last.outcome!=="cancelled"))return;
    const plan:Plan=last.outcome==="cancelled"?last.plan:
      {key:last.plan.key,step:last.plan.step+1,previous:last.day,attended:!!last.returned};
    return {personId:last.personId,plan,due};
  }
  const keys=(Object.keys(plans) as PlanKey[]).filter(k=>plans[k].motive===h.motivation);
  if(hashText((t.advisor?.seed??t.seed)+"/"+h.name+"/ambition")%2)keys.reverse();
  const key=keys.find(k=>!t.sceneCounts?.["plan/"+k]);
  if(!key)return;
  const family=t.families?.find(f=>f.members.includes(h.id));
  const links=Object.entries(family?.kin??{}).filter(([role])=>
    family?.members.length===1||!["brother","sister"].includes(role)).map(([,k])=>k.personId);
  const known=history.slice().reverse().map(v=>v.personId);
  for(const id of [...known,...links]){
    if(!id||!availableContact(t,id))continue;
    const p=t.people![id]!;
    if(!p.life?.interest&&!p.parent&&(!p.owner||p.owner===h.id)&&
       !t.personal?.away.some(q=>q.personId===id)&&t.personal?.following?.personId!==id)
      return {personId:id,plan:{key,step:0} as Plan,due:t.day};
  }
}

export function recordPlan(person:Person,plan:Plan,day:number,attended:boolean){
  if(person.life)person.life.interest={title:planTitle(plan),day,chapter:plan.step+1,attended};
}
