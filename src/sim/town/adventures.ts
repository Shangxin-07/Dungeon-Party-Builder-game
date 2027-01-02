// A destination retains its v1 chart ID. A site's two rooms are separate
// journeys so the crew can return, rest and bring a different specialist.
// Permanent finds live outside the rolling road log.
import {heroSheet,type Hero} from "../hero";
import type {Index} from "../library";
import {addMaterials,news} from "./internal";
import type {Dispatch,Order,RoadBook} from "./overland";
import type {TownState} from "./state";
import type {Landmark} from "./region";

type Skill="scouting"|"leadership"|"stealth"|"appraisal"|"medicine"|"lore";
type Adventure={
  id:string;destination:string;title:string;skill:Skill;brief:string;find:string;story:string;
  depth:1|2|3;legendary?:boolean;material:string;amount:number;
};
export type AdventureOrder={id:string;careful:boolean};
export type Discovery=AdventureOrder & Pick<Dispatch,"destination"|"place"|"left"|"back"|"crew"|"names">;

function site(destination:string,depth:1|2|3,id:string,title:string,skill:Skill,brief:string,
  find:string,story:string,material:string,amount:number):Adventure{
  return {destination,depth,id,title,skill,brief,find,story,material,amount,...(depth===3?{legendary:true}:{})};
}

export const adventures:readonly Adventure[]=[
  site("forest-1",1,"thread","Follow the missing flock","scouting",
    "Track a shepherd by the wool snagged on the briars.",
    "Shepherd’s whistle","One blast brought the sheep running. The shepherd had been using the same call from the bottom of a dry well.","spider-silk",2),
  site("forest-1",2,"well","Lower a line into the well","leadership",
    "Rig a hoist and search the passage behind the loose stones.",
    "Brass plummet","The weight swung sideways in a draught. Beyond the last bend lay a row of beehives carved in stone.","iron-ore",6),
  site("forest-2",1,"fever","Trace the fever","medicine",
    "Find out why only the charcoal burners’ children have fallen ill.",
    "Split willow cup","The children filled their cups below the dye pit. The crew dug a channel from a clean spring.","glowcap",2),
  site("forest-2",2,"dyer","Restore the dye garden","lore",
    "Identify the plants that once filtered the dyers’ waste.",
    "Dyer’s herbarium","Roots began to catch the blue. The last sheet of the herbarium bore the mark of a crowned bee.","glowcap",3),
  site("forest-3",1,"tower","Reach the watch platform","stealth",
    "Slip past the roosting shrikes before the alarm call spreads.",
    "Feathered pennant","The platform was empty. Every trail below it had been cut to the shape of a honeycomb.","timber",6),
  site("forest-3",2,"smoke","Relight the fire beacons","scouting",
    "Work out which watch posts still have sight of one another.",
    "Mirror of six facets","A seventh flash came back from a hollow where the map showed only trees.","planks",4),
  site("forest-3",3,"queen","The beekeeper’s court","medicine",
    "Use the hive map and the dyer’s notes to wake a queen sealed in amber.",
    "Crown of living bees","The crown rose, circled the crew and settled on a flowering branch. A single golden comb remained inside its silver band.","glowcap",8),

  site("ruins-1",1,"list","Read the evacuation roll","lore",
    "Match the empty houses to the names written on the school wall.",
    "School slate","Every family had a tally beside its name. The last line read ‘One more boat for the dogs.’","timber",5),
  site("ruins-1",2,"ferry","Raise the ferry","leadership",
    "Haul the old ferry off the mud and recover the ferryman’s roll.",
    "Ferryman’s token","There were paw prints in the tar and a cabin full of empty collars. The ferryman had gone back.","iron-bands",3),
  site("ruins-2",1,"market","Settle the abandoned market","appraisal",
    "Identify the rightful owners of the goods still locked in the stalls.",
    "Market seal","Three claimants carried the same seal. Only one knew that it marked the baker’s loaves upside down.","planks",4),
  site("ruins-2",2,"debts","Balance the last accounts","lore",
    "Reconstruct a ledger from scraps used to pack the ovens.",
    "Book of pardons","On the last day of trade the baker had paid off every debt in the street.","bone-dust",4),
  site("ruins-3",1,"bell","Find the buried bell","scouting",
    "Trace the sound that rings beneath the abandoned square at high water.",
    "Green copper clapper","Water drove the old bell against a beam. A mason’s mark led down to a locked cellar.","iron-ore",6),
  site("ruins-3",2,"cellar","Release the cellar lock","appraisal",
    "Sort the counterweights of a vault that floods if opened by force.",
    "Set of lead weights","The lock needed the weight of a loaf and a ferry fare. Behind it stood a dry stair.","deep-silver",1),
  site("ruins-3",3,"charter","The town beneath the town","leadership",
    "Follow the builders’ stair and identify the lost settlement’s last council.",
    "Charter of the last boat","The council chamber was a boatyard. Every councillor had signed the charter with a thumbprint in tar.","deep-silver",4),

  site("mountains-1",1,"ice","Cross the glass cave","scouting",
    "Mark a path across the ice above a flooded lower chamber.",
    "Blue ice lens","The lens showed every crack in the ice. Something had scratched a ladder into the rock beneath it.","iron-ore",6),
  site("mountains-1",2,"diver","Recover the diver’s case","medicine",
    "Read the old dive tables and bring the case up through the flooded shaft.",
    "Diver’s clock","The brass hand still moved. Its face counted the breaths between tremors.","glowcap",4),
  site("mountains-2",1,"wolves","Pass the stone wolves","stealth",
    "Cross a gallery of blind stone guardians that turn at the sound of boots.",
    "Felt sandals","A second set of prints ended beside a hinged panel in the wall.","spider-silk",3),
  site("mountains-2",2,"teeth","Jam the grinding gallery","appraisal",
    "Find the one cog that stops the jaws without bringing the roof down.",
    "Tooth of the mill","The jaws opened onto a chamber full of powdered quartz. Each crystal hummed the same note.","iron-bands",4),
  site("mountains-3",1,"choir","Silence the echo vault","lore",
    "Work out which of the five stone singers keeps the doors shut.",
    "Singer’s tuning fork","A low hum silenced four singers. The fifth turned on its heel and showed a doorway in its back.","bone-dust",3),
  site("mountains-3",2,"drum","Steal past the sentries","stealth",
    "Reach the drum before the sentries can call the gallery guard.",
    "Drum of the hollow peak","One quiet tap shook dust from a stair spiralling into the heart of the mountain.","deep-silver",1),
  site("mountains-3",3,"chorus","The buried orchestra","lore",
    "Match the clock, quartz and drum to open the chamber between tremors.",
    "Score for a mountain","The last bar was a rest a hundred years long. The crew left the great instruments to their silence.","spider-silk",10)
];

export function adventureFor(id?:string){
  return adventures.find(a=>a.id===id);
}
export function siteAdventures(destination:string){
  return adventures.filter(a=>a.destination===destination);
}

// A legendary route opens once all six finds in the same terrain are home.
// The departure date matters when checking the provenance of an old save.
export function requiredFinds(a:Adventure){
  return adventures.filter(other=>other.depth<a.depth&&(a.legendary?
    other.destination.split("-")[0]===a.destination.split("-")[0]:other.destination===a.destination));
}
export function missingFinds(a:Adventure,found:Discovery[]=[],day=Infinity){
  return requiredFinds(a).filter(p=>!found.some(d=>d?.id===p.id&&d.back<=day));
}

export function expeditionLead(ix:Index,h:Hero,a:Adventure){
  const skill=heroSheet(ix,h).skills[a.skill]??0;
  const experience=Math.min(20,2*(h.level-1));
  return {skill,experience,value:skill+experience};
}

export function adventureTerms(a:Adventure,careful:boolean,rating:number,size:number){
  const help=5*Math.max(0,Math.min(4,size-1));
  const score=rating+help+(careful?15:0);
  const target=a.legendary?105:a.depth===2?75:50;
  const swift=score>=target+15;
  const days=a.depth*2+(careful?2:0)-(swift?1:0);
  const fee=a.legendary?440:a.depth===2?160:90;
  return {score,help,target,swift,days,fee};
}

export function matchesAdventure(o:Order){
  const a=adventureFor(o.adventure?.id);
  return !!a&&o.destination===a.destination&&o.job==="survey"&&
    typeof o.adventure?.careful==="boolean"&&o.commission===undefined&&o.field===undefined&&o.local===undefined;
}

// Discoveries are unique and ordered by return date, even after their reports roll off.
export function finalFind(found?:Discovery[]){
  return found?.length===adventures.length?found.at(-1):undefined;
}
export const collectionTitle="Beyond the valley · All "+adventures.length+" finds home";

export function discover(t:TownState,log:RoadBook,trip:Dispatch){
  if(!trip.adventure)return;
  const spec=adventureFor(trip.adventure.id)!;
  const {destination,place,crew,names,left,back}=trip;
  (log.discoveries??=[]).push({...trip.adventure,destination,place,crew:[...crew],names:[...names],left,back});
  addMaterials(t,{[spec.material]:spec.amount});
  if(finalFind(log.discoveries))
    news(t,collectionTitle+". The curator slid the last card into place and threw the doors open to the town.","story");
}

export function validDiscoveries(log:RoadBook,sites:Landmark[],t:TownState){
  const found=log.discoveries;
  if(found!==undefined&&(!Array.isArray(found)||found.length>adventures.length))return false;
  const done=new Set<string>();
  const backByHero=new Map<string,number>();
  let last=0;
  for(const d of found??[]){
    const spec=adventureFor(d?.id);
    if(!spec||done.has(spec.id)||d.destination!==spec.destination||typeof d.careful!=="boolean"||
      !sites.some(s=>s.id===d.destination&&s.name===d.place)||
      !Number.isSafeInteger(d.left)||d.left<1||!Number.isSafeInteger(d.back)||d.back>t.day||d.back<last||
      d.back<d.left+2+spec.depth*2-1+(d.careful?2:0)||
      !Array.isArray(d.crew)||!d.crew.length||new Set(d.crew).size!==d.crew.length||
      !Array.isArray(d.names)||d.names.length!==d.crew.length||![...d.crew,...d.names].every(s=>typeof s==="string"&&s.trim())||
      !log.visits.some(v=>v.destination===d.destination&&v.back>=d.back)||
      missingFinds(spec,found,d.left).length)return false;
    // The same hero may depart again the morning they return, never earlier.
    for(const id of d.crew){
      if(!Object.hasOwn(t.records,id)||t.records[id]!.joined>d.left||(backByHero.get(id)??0)>d.left)return false;
      backByHero.set(id,d.back);
    }
    last=d.back;
    done.add(spec.id);
  }
  return true;
}
