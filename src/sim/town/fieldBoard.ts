import {hashText} from "../rng";
import {regionV1,type Landmark} from "./region";
import {regionalGuilds,type RegionalGuild} from "./regionalGuilds";
import {planJourney,roadNetwork} from "./roads";
import {villages} from "./villages";
import {seasonAt} from "./weather";

const charters=["profit","rescue","research"] as const;
export const fieldCharter=(week:number)=>charters[Math.floor((week-1)/2)%charters.length]!;

const scouts=["Bryn Morrow","Nessa Clay","Oren Watt","Kit Hawthorn","Tilda Kerr","Aled Thorn"];
const medics=["Fenna Bell","Hugh Shaw","Nell Ashby","Tobin Frost","Ada Moss","Lew Finch"];

// Field scouts and the medics on Pit duty are separate from the guilds’ regular crews.
// Take consecutive names from each ring so two halls never claim the same helper.
export function partners(seed:number,id:RegionalGuild["id"]){
  const guild=regionalGuilds(seed,villages(regionV1(seed))).find(g=>g.id===id)!;
  const slot=charters.indexOf(id);
  const scout=scouts[(hashText("scouts/1/"+seed)+slot)%scouts.length]!;
  const medic=medics[(hashText("medics/1/"+seed)+slot)%medics.length]!;
  return {guild,scout,medic};
}

const stories={
  rescue:[
    ["A snare in the bracken","$ is stranded at a refuge inside a ring of poachers’ snares. Bring shears.",
      "Your crew cleared a path for $ and sprang the last snare with a pole."],
    ["The wrong cairn","$ has taken shelter by an unmarked fork. Find the cairn with the red scarf.",
      "Your crew spotted the scarf and led $ out past three identical cairns."],
    ["The broken buckle","A harness buckle gave way and stranded $ on a ledge below the track. Bring a winch.",
      "Your crew wound $ back up over the lip of the ledge, a foot at a time."],
    ["A light under the bank","$ is cut off by a landslip. Look for a lamp below the path.",
      "Your crew dug steps into the bank and helped $ climb to the road."],
    ["The empty spool","$ has run out of guide cord in a maze of gullies. Listen for a whistle.",
      "Your crew answered the whistle and ran a line out for $ to follow."],
    ["A plank gone rotten","$ is marooned beyond a broken footbridge. Pack a spare plank.",
      "Your crew lashed a new board across the gap and brought $ safely over."]
  ],
  joint:[
    ["The watch fires","Test the signal stations with $. Take flags in case the tinder is wet.",
      "Your crew raised the flags and $ marked which stations could see them."],
    ["A path through fog","Help $ mark a path that guides can follow in thick fog.",
      "Your crew cut notches into guide posts. $ checked the route blindfolded."],
    ["The post road","Time the mail route with $. The postmaster suspects a shortcut.",
      "Your crew timed the main path and $ took the short way. The main path won."],
    ["Water for the mules","Check the springs with $ before the next pack train sets out.",
      "Your crew measured the flow while $ counted how many mules could drink abreast."],
    ["By ear alone","Help $ test how far a distress whistle carries.",
      "Your crew sounded the whistle at each bend. $ marked two places where the sound died."],
    ["Room for a night camp","Find safe stopping places with $ for travellers caught on the road after dark.",
      "Your crew paced out the tent sites and $ tested the ground with a mallet and pegs."]
  ]
} as const;

function choose(sites:Landmark[],index:number,limit:number,duration:(site:Landmark)=>number){
  const ranked=sites.map(site=>({site,days:duration(site)})).sort((a,b)=>a.days-b.days);
  const nearby=ranked.filter(o=>o.days<=limit);
  return (nearby.length?nearby[index%nearby.length]!:ranked[0]!).site;
}

// Fix the site on opening day. Favour rescues short enough to get back for the
// follow-up posting, and leave a buffer to get both crews out before winter.
export function fieldPosting(seed:number,day:number,avoidFords=false){
  const week=Math.ceil(day/7),until=week*7,first=until-6;
  const turn=Math.floor((week-1)/2);
  const kind=week%2?"rescue":"joint";
  const {guild,scout}=partners(seed,fieldCharter(week));
  const region=regionV1(seed),roads=roadNetwork(region);
  const joint=kind==="joint";
  function openSites(from:number){
    const peaks=seasonAt(from)!=="Winter"&&seasonAt(from+30)!=="Winter";
    return region.sites.filter(s=>s.kind==="Forest"||s.kind==="Ruins"||s.kind==="Mountains"&&peaks);
  }
  function rescue(from:number,index:number){
    return choose(openSites(from),index,13,site=>{
      const out=planJourney(roads,"home",site.id,from)!;
      const back=planJourney(roads,site.id,"home",out.arrival+1)!;
      return back.arrival-from;
    });
  }
  function rendezvous(){
    const before=rescue(first-7,turn),after=rescue(first+7,turn+1);
    const sites=openSites(first).filter(site=>site!==before&&site!==after);
    return choose(sites,turn,9,site=>{
      const us=planJourney(roads,"home",site.id,first)!;
      const them=planJourney(roads,guild.home.id,site.id,first)!;
      return Math.max(us.arrival,them.arrival)-first;
    });
  }
  const site=joint?rendezvous():rescue(first,turn);
  const partnerArrival=joint?planJourney(roads,guild.home.id,site.id,day)!.arrival:day;
  const start=joint?Math.max(partnerArrival,planJourney(roads,"home",site.id,day,avoidFords)!.arrival):day;
  const partnerBack=joint?planJourney(roads,site.id,guild.home.id,start+1)!.arrival:0;

  // Shift each set by one so every guild gets all six stories over three rotations.
  const pool=stories[kind];
  const slot=(hashText("field/1/"+kind+"/"+seed)+turn+Math.floor(turn/pool.length))%pool.length;
  const [title,brief,outcome]=pool[slot]!;
  return {week,until,kind,guild,scout,job:"survey",destination:site.id,place:site.name,title,
    brief:brief.replace("$",scout),outcome:outcome.replace("$",scout),fee:joint?64:44,
    partnerArrival,partnerBack} as const;
}
