import {createRng,hashText} from "../rng";
import type {Landmark} from "./region";
import {planJourney,type Road} from "./roads";
import type {Village} from "./villages";

const charters={
  rescue:{
    title:"Rescue",interval:12,
    names:["The Last Lantern","The Bell Ringers","The Spare Rope"],
    leaders:["Tamsin Vale","Edric Moss","Mara Flint"],
    origins:[
      "Three quarry hands kept a bell ringing for two nights until the men under the slate answered. The bell still hangs over the door.",
      "A widow paid six strangers to find her son. When they brought him home, she bought them a hall with the reward."
    ],
    rule:"Take the call where the most people can still be reached in time."
  },
  profit:{
    title:"Profit",interval:14,
    names:["The Brass Scales","The Copper Compact","The Gilt Wheel"],
    leaders:["Hester Pike","Rolf Tanner","Bessa Quill"],
    origins:[
      "Four carters bought the wagons their employer abandoned to cover a gambling debt. Their first ledger is scratched into a tailboard.",
      "The toll collectors lost their posts when the bridge washed out. They pooled their last wages and bought a mule train."
    ],
    rule:"Take the largest fee left after feeding the crew."
  },
  research:{
    title:"Research",interval:16,
    names:["The Ink Society","The Ninth Archive","The Glass Compass"],
    leaders:["Ivo Reed","Sabine Cole","Wyn Ashby"],
    origins:[
      "Two surveyors brought back different maps of the same valley. The argument lasted a winter and paid for the first expedition.",
      "A fire took the abbey library. The surviving copyists began collecting the stories behind the missing books."
    ],
    rule:"Bring back the most evidence, even when the trip costs money."
  }
} as const;

type Priority=keyof typeof charters;
export const guildInterval=(id:Priority)=>charters[id].interval;
export type RegionalGuild={
  id:Priority;name:string;leader:string;history:string;home:Landmark;
  title:string;rule:string;interval:number;seed:number;
};

// V1 identity depends only on the region. Use the charter id within a campaign
// for later relationships, never a translated name or the order on screen.
export function regionalGuilds(seed:number,villages:Village[]):RegionalGuild[]{
  const homes=villages.map(v=>v.site);
  return (["rescue","profit","research"] as const).map(id=>{
    const charter=charters[id];
    const key=hashText("guilds/1/"+seed+"/"+id);
    const rng=createRng(key);
    return {id,seed:key,home:homes.splice(rng.int(0,homes.length-1),1)[0]!,
      name:rng.pick(charter.names),leader:rng.pick(charter.leaders),history:rng.pick(charter.origins),
      title:charter.title,rule:charter.rule,interval:charter.interval};
  });
}

// A guild works through every incident in its own set before reusing one.
const calls={
  rescue:[
    ["Find missing shepherds","The dogs heard a whistle and led the searchers straight to the flock."],
    ["Reach a stranded coach","The drivers rigged a sling from the luggage straps."],
    ["Evacuate injured masons","The crew turned two ladders into stretchers."],
    ["Locate overdue couriers","A trail of red sealing wax led to their shelter."],
    ["Bring out lost pilgrims","A travelling singer recognised the hymn the search party sang."],
    ["Free trapped diggers","The crew shored up the shaft with timbers from the winding gear."]
  ],
  profit:[
    ["Guard a gem shipment","The jeweller counted every stone twice before paying."],
    ["Carry a payroll","The paymaster signed for the chest with both seals intact."],
    ["Convoy a spice wagon","The merchant weighed the pepper at the door and paid in silver."],
    ["Escort a silk trader","The last bolt sold while the porters were still unloading."],
    ["Move a barrel of lamp oil","The chandlers paid up when they saw the dry wagon bed."],
    ["Deliver a masterwork lock","The locksmith tested all three keys before settling the account."]
  ],
  research:[
    ["Copy old boundary marks","The marks match a parish that vanished from the tax rolls."],
    ["Trace an old road","The paving stones carry two different sets of wheel ruts."],
    ["Collect medicinal lichens","A crushed sample turned the apothecary’s copper spoon blue."],
    ["Read the mason signs","The same crooked star appears on both sides of a broken arch."],
    ["Survey a buried spring","A line of cold stones gave away the original watercourse."],
    ["Record the local dialect","The oldest guide knew three words for a road cut through rock."]
  ]
} as const;

type Offer={kind:Priority;target:Landmark;arrival:number;back:number;net:number;
  people:number;evidence:number;task:string;outcome:string};

export function valueOfOffer(id:Priority,o:Pick<Offer,"people"|"net"|"evidence">){
  return id==="rescue"?o.people:id==="profit"?o.net:o.evidence;
}

export function guildDecision(g:RegionalGuild,roads:Road[],sites:Landmark[],round:number){
  const left=1+round*g.interval;
  const rng=createRng(hashText(g.seed+"/orders/"+round));
  const available=sites.filter(s=>s.kind!=="Guild"&&s.id!==g.home.id);
  const choices:Offer[]=[];
  // Search in seeded order. Return by the next muster, including one day on site.
  // A local call is always possible, even when all roads out are closed.
  for(const kind of ["rescue","profit","research"] as const){
    const stories=calls[kind];
    const [task,outcome]=stories[(round+g.seed)%stories.length]!;
    function offer(target:Landmark,arrival:number,back:number):Offer{
      const fee=kind==="profit"?rng.int(48,70):rng.int(4,14);
      return {kind,target,arrival,back,task,outcome,net:fee-2*(back-left),
        people:kind==="rescue"?rng.int(2,8):0,evidence:kind==="research"?rng.int(3,9):0};
    }
    const candidates=[...available];
    const leads:Offer[]=[];
    while(candidates.length&&leads.length<2){
      const site=candidates.splice(rng.int(0,candidates.length-1),1)[0]!;
      const out=planJourney(roads,g.home.id,site.id,left);
      if(!out||out.arrival+1>=left+g.interval)continue;
      if(kind==="rescue"&&out.arrival-left>3)continue;
      const home=planJourney(roads,site.id,g.home.id,out.arrival+1);
      if(!home||home.arrival>left+g.interval)continue;
      leads.push(offer(site,out.arrival,home.arrival));
    }
    leads.sort((a,b)=>valueOfOffer(kind,b)-valueOfOffer(kind,a)||a.arrival-b.arrival);
    choices.push(leads[0]??offer(g.home,left,left+1));
  }
  choices.sort((a,b)=>valueOfOffer(g.id,b)-valueOfOffer(g.id,a));
  const order=choices[0]!;
  const declined=choices.slice(1).sort((a,b)=>b.net-a.net)[0]!;
  return {left,order,declined};
}

// Reconstruct only the current muster and the last three completed ones.
// No daily town rolls, save growth or future results in the public reports.
export function guildActivity(g:RegionalGuild,roads:Road[],sites:Landmark[],day:number){
  const round=Math.floor((day-1)/g.interval);
  const {left,order,declined}=guildDecision(g,roads,sites,round);
  const status=day<order.arrival?"Outbound":day===order.arrival?"On site":day<order.back?"Homeward":"Home";
  const reports=[];
  for(let i=round;i>=0&&reports.length<3;i--){
    const o=i===round?order:guildDecision(g,roads,sites,i).order;
    if(o.back>day)continue;
    const result=o.kind==="rescue"?o.people+" people brought home.":
      o.kind==="profit"?o.net+" gold after provisions.":o.evidence+" new records filed.";
    reports.push({day:o.back,target:o.target,task:o.task,text:o.outcome+" "+result});
  }
  return {left,status,arrival:order.arrival,back:order.back,next:left+g.interval,
    target:order.target,task:order.task,net:order.net,people:order.people,evidence:order.evidence,
    declined:{task:declined.task,target:declined.target,net:declined.net,people:declined.people,evidence:declined.evidence},reports};
}
