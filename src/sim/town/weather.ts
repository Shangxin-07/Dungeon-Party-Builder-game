import {createRng,hashText} from "../rng";
import {calendarDate,nextOccurrence} from "./year";

// The public trading calendar runs independently of the guild's celebrations.
// These are fixed dates, even if a vigil delays a feast.
const fairs=[
  {first:60,season:"Spring",title:"Drovers’ Fair",benefit:"Market food 25% off",food:-25,stories:[
    "The drovers have opened their wagons. Every stall has a chalkboard and a set of scales.",
    "A bell cow has led the first carts into the Market.","Drovers are taking payment in cheese for the trip home.",
    "There are baskets of early greens on every wagon.","A shepherd is weighing out butter by the gate.",
    "The best sheepdog in the valley is asleep under the milk cart."]},
  {first:152,season:"Summer",title:"Winch Day",benefit:"2 gold off each surface cage booking",cage:2,stories:[
    "The winch crews pass a brass token from shift to shift. The guild pays less for every ride booked today.",
    "The crew have tied blue ribbons to the cage.","The winding house is open for tours between rides.",
    "A retired winch hand is calling the first descent.","The keeper has fitted a fresh rope for the occasion.",
    "The apprentices have polished the brass until it hurts to look at."]},
  {first:244,season:"Autumn",title:"Harvest Exchange",benefit:"Market food 25% off",food:-25,stories:[
    "Farmers have brought the last carts straight to the Market. The cobbles are ankle deep in straw.",
    "A pumpkin too big for the scales is blocking the lane.","Farmers are passing out slices of apple by the gate.",
    "The last sheaf has pride of place on the Market steps.","Sacks of new flour are arriving faster than the porters can stack them.",
    "The miller’s cart smells of fresh bread."]},
  {first:335,season:"Winter",title:"Lantern Relay",benefit:"Hand freight takes 2 days",hand:2,stories:[
    "Fresh hands wait under each lantern on the stairs. Nobody carries a crate for more than one landing.",
    "Porters have strung a line of lights down the stair.","The first team up has hot broth ready for the next.",
    "A bright red lantern marks each handover.","A whistle from below sends the next crew down with empty baskets.",
    "The porters are calling out the landing numbers in time with their steps."]},
] as const;

export function tradeDates(from:number){
  return fairs.map(f=>({...f,day:nextOccurrence(f.first,from)})).sort((a,b)=>a.day-b.day);
}

// Each row has a difficult spell, a favourable spell and four ordinary ones.
// Weather belongs to the world date. Never draw from the guild or combat RNG.
const skies={
  Spring:["Flood rain","Dry breeze","Drizzle","Mist","Bright cloud","Soft rain"],
  Summer:["Heatwave","Cool breeze","High cloud","Sunshine","Warm rain","Clear skies"],
  Autumn:["Gale","Clear skies","Low cloud","Showers","Mist","Light wind"],
  Winter:["Blizzard","Dry cold","Flurries","Overcast","Frost","Low cloud"],
};

export function seasonAt(day:number){
  const {ordinal}=calendarDate(day);
  let season:keyof typeof skies="Winter";
  for(const f of fairs)if(f.first<=ordinal)season=f.season;
  return season;
}

export function conditions(day:number){
  const {ordinal}=calendarDate(day);
  const season=seasonAt(day);
  const fair=fairs.find(f=>f.first===ordinal);
  const spell=Math.floor((day-1)/3);
  const roll=createRng(hashText("weather/"+spell)).int(0,5);
  const weather=skies[season][roll]!;
  const change=roll===0?1:roll===1?-1:0;
  const handFair=fair&&"hand" in fair?fair:undefined;
  const foodFair=fair&&"food" in fair?fair:undefined;
  const handDays=handFair?.hand??3+change;
  const foodPercent=foodFair?.food??10*change;
  const cageDiscount=fair&&"cage" in fair?fair.cage:0;
  return {day,season,weather,fair,handDays,foodPercent,cageDiscount,
    handNote:(handFair?.title??weather)+" · hand freight "+handDays+" days"+(handDays===3?"":" instead of 3"),
    foodNote:(foodFair?.title??weather)+" · Market food "+(foodPercent===0?"at normal prices":
      foodPercent<0?-foodPercent+"% off":"+"+foodPercent+"%"),
    cageNote:cageDiscount?fair!.title+" · "+fair!.benefit:undefined};
}
