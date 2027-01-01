import {beneficiary} from "./regionLife";
import {createRng,hashText} from "../rng";
import {regionV1,type Landmark} from "./region";
import {regionalGuilds} from "./regionalGuilds";
import {planJourney,roadNetwork} from "./roads";
import {villages} from "./villages";
import {seasonAt} from "./weather";

const postings=[
  {job:"escort",charter:"profit",fee:64},
  {job:"medicine",charter:"rescue",fee:56},
  {job:"survey",charter:"research",fee:52}
] as const;
type Job=typeof postings[number]["job"];
export const weeklyPosting=(week:number)=>postings[(week-1)%postings.length]!;

const briefs={
  escort:[
    ["The glass train","Lead the glaziers’ wagons at a walking pace. One cracked pane wipes out a week’s pay.","Their guards keep the rear carts clear of the lead wagon."],
    ["A bell without a tongue","Guide a bell and its clapper to the founders’ yard on separate carts.","Their guards shadow the little cart with the bronze clapper."],
    ["The queen’s wagon","Shepherd six hives to a new orchard. Keep the wagons out of the midday sun.","Their guards find shade for the last pair of hives."],
    ["A wheel too wide","Lead the millwrights’ convoy and call the turns for a cart carrying a waterwheel.","Their guards watch the far rim on tight bends."],
    ["Blue on the road","Take the dyers’ caravan through. A leaking barrel left a trail straight to their last camp.","Their guards watch the back trail for company."],
    ["The travelling kitchen","Set the pace for the bakers’ wagons. The dough is rising as they go.","Their guards bring up the rear with the heavy oven cart."]
  ],
  medicine:[
    ["Thorns in the fleece","Carry fresh dressings to the infirmary. The shearers have been pulling briars out of wool by hand.","Their dispensary supplies narrow bandages for cut fingers."],
    ["A pot boiled over","Rush clean wraps to the infirmary for a brewer’s scalded arm.","Their surgeon supplies soft bandages from the burn chest."],
    ["The long walk","Bring bandages to the infirmary. A line of limping pilgrims stretches out the door.","Their orderlies supply padded strips for blistered heels."],
    ["After the bout","Take dressings to the infirmary for the bruised knuckles of two stubborn prizefighters.","Their ringside healer supplies fresh hand wraps."],
    ["Splinters of slate","Replenish the infirmary’s bandages after a roof gave way under the tilers.","Their rescue crew supplies sealed rolls from its field kits."],
    ["A bad knot","Deliver clean dressings to the infirmary for a carter with rope burns on both palms.","Their quartermaster supplies short bandages that leave the thumbs free."]
  ],
  survey:[
    ["The missing mile","Pace out the approach and mark where the old mileposts stop agreeing with the map.","Their surveyors count paces along a second approach."],
    ["Two red arrows","Chart a way in from the fork where both signposts bear the same red arrow.","Their scouts follow the other arrow and sketch its turns."],
    ["Room for a litter","Map an approach wide enough for two bearers to carry a litter.","Their scouts measure the narrowest gap on another route."],
    ["When the lamps go out","Sketch landmarks a night patrol could recognise by silhouette on the way in.","Their draughtsman sketches the skyline from a different approach."],
    ["A rider’s wager","Chart the bends on the approach so the couriers can settle a wager over the shortest run.","Their riders measure the other way in."],
    ["The call of the horn","Mark where a guide on the approach first hears the lookout’s horn.","Their scouts chart the reach of the horn on a second path."]
  ]
} as const;

// Reconstruct one rotation at a time. Each job sees every suitable landmark
// once, independently of whether the player looked at or took the posting.
function destination(sites:Landmark[],key:string,job:Job,turn:number,first:number){
  const rng=createRng(hashText(key));
  const order=sites.filter(s=>s.kind!=="Guild"&&(job==="survey"?s.kind!=="Village":s.kind==="Village"))
    .map(site=>({site,rank:rng.next()})).sort((a,b)=>a.rank-b.rank).map(x=>x.site);
  const slot=turn%order.length;
  if(job!=="survey")return order[slot]!;

  // Allow six days to accept and another eighteen to clear the pass on return.
  // A 90-day winter plus that buffer blocks at most six of nine 21-day slots.
  const peaks=order.filter(s=>s.kind==="Mountains");
  const others=order.filter(s=>s.kind!=="Mountains");
  const rotation=order.map((_,i)=>{
    const day=first+(i-slot)*7*postings.length;
    const open=seasonAt(day)!=="Winter"&&seasonAt(day+24)!=="Winter";
    return (open&&peaks.length?peaks:others).shift()!;
  });
  return rotation[slot]!;
}

// Local contract crews bid separately from the guilds’ scheduled expeditions.
// Only travel time varies during the week, using today's actual departure.
export function commission(seed:number,day:number){
  const week=Math.ceil(day/7);
  const {job,charter,fee}=weeklyPosting(week);
  const turn=Math.floor((week-1)/postings.length);
  const key="commissions/1/"+seed+"/"+job;
  const region=regionV1(seed);
  const site=destination(region.sites,key,job,turn,week*7-6);
  const variants=briefs[job];
  const [title,brief,partnerWork]=variants[(hashText(key)+turn)%variants.length]!;
  const rival=regionalGuilds(seed,villages(region)).find(g=>g.id===charter)!;
  const rivalSkill=createRng(hashText(key+"/"+week)).int(50,80);
  const rivalArrival=planJourney(roadNetwork(region),rival.home.id,site.id,day)!.arrival;
  return {week,until:week*7,community:beneficiary(region.sites,site).name,job,destination:site.id,place:site.name,title,brief,partnerWork,fee,
    rival,rivalSkill,rivalArrival};
}
