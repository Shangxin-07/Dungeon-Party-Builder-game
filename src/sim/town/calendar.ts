import {ageing,birthDay} from "./ageing";
import {conditions} from "./weather";
import {note} from "../chronicle";
import {fragment} from "./episodes";
import {edit,news} from "./internal";
import {availableContact} from "./lifePlans";
import {preoccupied} from "./mood";
import {awaySet,readyAtHome} from "./read";
import {TownError,type TownState} from "./state";
import {visits} from "./visitHistory";
import {voice} from "./voice";
import {residents} from "./civilians";
import {DAYS_PER_YEAR,nextBirthday,nextOccurrence,yearsSince} from "./year";

export const customs={
  lamp:"Light a lamp for every crew still below",
  bell:"Let the newest hand ring the bell",
  roll:"Read the names on the first shift",
} as const;
type Custom=keyof typeof customs;
const feasts=[
  {first:46,title:"Seed Fair",scene:"traded seeds in folded scraps of old maps",lines:[
    "I saved the biggest beans for the smallest garden.","I came home with six sorts of onion.","I’ve got the bloody mayor growing nettles."]},
  {first:137,title:"River Lights",scene:"set little rush boats afloat on the river",lines:[
    "I stayed until the last light was round the bend.","Mine went round in circles under the bridge.","I put a second sail on mine. Beat the ferryman by a mile."]},
  {first:228,title:"Long Table",scene:"laid a table all the way down the lane",lines:[
    "We found a place for every late arrival.","I was halfway through supper before I found my own plate.","Someone pinched my chair. I pinched their pie."]},
  {first:319,title:"Night of Mending",scene:"stitched bright patches over worn elbows",lines:[
    "I mended a coat for someone who’ll never know my name.","My left sleeve now has a pocket for chalk.","I sewed a copper into the lining. Let the pickpockets work for it."]},
] as const;

type Entry={day:number;due:number;title:string;text:string;who?:string;custom?:Custom};
export type GuildCalendar={custom?:Custom;entries:Entry[];checked?:number};
export function setCustom(town:TownState,custom:Custom){
  if(town.closed||town.camp||!Object.hasOwn(customs,custom))throw new TownError("Choose a guild tradition.");
  const t=edit(town);
  (t.calendar??={entries:[]}).custom=custom;
  return t;
}

// Skipping the opening starts with a working hall on day one.
export const opening=(t:TownState)=>t.guildOpened??1;
export function upcoming(t:TownState){
  const from=t.day+1;
  const dates:{title:string;day:number}[]=feasts.map(f=>({title:f.title,day:nextOccurrence(f.first,from)}));
  dates.push({title:"Founding Day",day:nextOccurrence(opening(t)+DAYS_PER_YEAR,from)});
  return dates.sort((a,b)=>a.day-b.day);
}

// Use known birth dates only. A civilian can later have the same ID on the roster.
export function birthdays(t:TownState,from:number,through:number){
  const dates=new Map<string,{day:number;name:string;age:number}>();
  function add(id:string,name:string,born:number){
    const day=nextBirthday(born,from);
    if(day<=through)dates.set(id,{day,name,age:yearsSince(born,day)});
  }
  for(const p of residents(t)){
    if(p.status!=="alive"||t.people?.[p.id]?.absence||t.people?.[p.id]?.joined)continue;
    add(p.id,p.name,p.life.born);
  }
  for(const h of [...t.roster,...(t.settlement?.retired??[]).map(r=>r.hero)]){
    const born=birthDay(t,h);
    if(born!==undefined&&h.condition!=="dead")add(h.id,h.name,born);
  }
  return [...dates.values()].sort((a,b)=>a.day-b.day);
}

export function personalDates(t:TownState){
  const from=t.day+1, through=t.day+30;
  const dates=birthdays(t,from,through).map(b=>({day:b.day,text:b.name+" turns "+b.age}));
  for(const h of t.roster){
    const joined=t.records[h.id]?.joined;
    if(joined===undefined||h.untrained)continue;
    const day=nextOccurrence(joined+DAYS_PER_YEAR,from);
    const years=yearsSince(joined,day);
    if(day<=through)dates.push({day,text:h.name+" · "+years+(years===1?" year":" years")+" of service"});
  }
  return dates.sort((a,b)=>a.day-b.day);
}

export function calendarMorning(t:TownState){
  if(t.camp||t.closed||t.calendar?.checked===t.day)return;
  const c=t.calendar??={entries:[]};
  c.checked=t.day;
  const day=t.day;
  const {fair}=conditions(day);
  if(fair)news(t,fair.title+" · "+fair.story+" Today only · "+fair.benefit+".","story");
  // Keep a week of birthdays separately from the 24 guild events. They
  // must never evict a delayed feast, change its speaker or interrupt travel.
  const recent=c.entries.filter(e=>e.title==="Birthdays"&&day-e.day<7);
  const today=birthdays(t,day,day);
  if(today.length)recent.unshift({day,due:day,title:"Birthdays",
    text:today.map(b=>b.name+" turned "+b.age).join(" · ")});
  if(today.length)for(const h of t.roster){
    const a=ageing(t,h);
    if(a?.sign&&h.condition!=="dead"&&nextBirthday(a.born,day)===day&&
       (a.age===a.paceAt||a.age===a.paceAt+6))note(t,h.id,a.sign);
  }
  const guild=c.entries.filter(e=>e.title!=="Birthdays");
  c.entries=[...recent,...guild].sort((a,b)=>b.day-a.day);
  const away=awaySet(t);
  const home=t.roster.filter(h=>!h.untrained&&readyAtHome(h,away)&&!preoccupied(t,h));
  const quiet=t.memorial.some(m=>day-m.day<4)||t.civilianLosses?.some(l=>day-l.day<4)||t.raids.some(r=>r.day>=day-1&&r.leftover>0);
  function record(e:Entry){
    guild.unshift(e);
    c.entries=[...guild.slice(0,24),...recent].sort((a,b)=>b.day-a.day);
    news(t,e.title+" · "+e.text,"story");
  }

  // Give those still out a week to come home. Never claim a celebration below.
  const served=home.filter(h=>{
    const r=t.records[h.id];
    if(!r)return false;
    const since=day-r.joined;
    return since>=DAYS_PER_YEAR&&since%DAYS_PER_YEAR<7&&r.serviceYear!==yearsSince(r.joined,day);
  });
  if(!quiet&&served.length){
    const names=served.map(h=>{
      const r=t.records[h.id]!;
      const years=r.serviceYear=yearsSince(r.joined,day);
      const term=years+(years===1?" year":" years");
      const line=fragment(t,"service-year/"+h.alignment,voice(h,
        ["I put another stitch in my cuff for the people who got me here.","I left a note for the next new hand.",
          "I baked a loaf to share on watch.","I thanked the cook. Nobody ever thinks of the cook.","I spent the morning helping a new hand fit a pack."],
        ["I cut another notch in the handle of my mug.","I tried on my first pair of boots. Still too tight.",
          "I found my first pay slip under the mattress.","I know every squeaky board in the hall by now.","I could tie that pack in my sleep."],
        ["Another bloody year and they still haven’t learnt to cheat at cards.","I won a bet on how long I’d last.",
          "I finally got the bunk by the fire. Try moving me.","Someone put a ribbon on my mug. I’m keeping the damn thing.","I’m charging for advice from now on."]));
      note(t,h.id,term+" since I joined on day "+r.joined+". "+line);
      return h.name+" · "+term;
    });
    record({day,due:day,title:"Years of service",text:names.join(", ")});
  }

  const age=day-opening(t);
  if(age>0&&age%DAYS_PER_YEAR===0){
    const custom=c.custom??"bell";
    const newest=home.slice().sort((a,b)=>(t.records[b.id]?.joined??0)-(t.records[a.id]?.joined??0))[0];
    const names=t.firstShift?.map(h=>h.name).join(", ");
    const vigil=quiet||(custom==="bell"&&!newest);
    const text=vigil?"The hall kept a quiet watch. The clerk marked the date in the ledger.":
      custom==="bell"?newest!.name+", the newest hand at home fit for duty, rang the hall bell.":
      custom==="roll"?names?"The clerk read the first shift aloud. "+names+".":"The clerk read the first page of the guild ledger.":
      t.outings.length?"A lamp burned in the window for "+t.outings.map(o=>o.name).join(", ")+".":"No crew was below. One lamp burned for the road home.";
    record({day,due:day,custom:vigil?undefined:custom,title:"Founding Day · "+age/DAYS_PER_YEAR,text});
    return;
  }
  if(quiet||!home.length)return;
  for(const f of feasts){
    const due=nextOccurrence(f.first,day-6);
    if(due>day||due<opening(t)||c.entries.some(e=>e.due===due&&e.title===f.title))continue;
    const last=c.entries.find(e=>e.title===f.title);
    const speakers=new Set(guild.slice(0,3).map(e=>e.who));
    const speaker=home.find(h=>!speakers.has(h.id)&&h.id!==last?.who)??home.find(h=>h.id!==last?.who)??home[0]!;
    const history=visits(t,speaker.id);
    const link=history.slice().reverse().find(v=>v.plan&&v.returned&&v.personId&&availableContact(t,v.personId)
      &&t.homes?.[t.people![v.personId]!.life!.home]?.local);
    const friend=link?.personId&&t.people?.[link.personId];
    const year=Math.floor((due-f.first)/DAYS_PER_YEAR);
    const words=year===0?voice(speaker,f.lines[0],f.lines[1],f.lines[2]):
      fragment(t,"festival/"+speaker.alignment,voice(speaker,
        ["I brought an extra stool. Somebody always needs one.","I took the last shift clearing up. We sang all the way home.",
          "A little lad asked if he could help. He ran the whole thing.","We took turns so the watch could come too.","I saved a place for the latecomers."],
        ["I remember when this all fitted on one cart.","We finished just as the lamps came on.","I could hear the fiddles all the way home.",
          "The clerk wore the same hat again.","I saw the ferryman dance for the first time."],
        ["I got the best spot. Getting up at dawn had better be bloody well worth it.","They asked me to behave. I promised nothing.",
          "I took bets on when it would rain.","The clerk owes me a drink. Ask anyone.","I sang the rude verse. Twice."]));

    const text=speaker.name+(friend?" and "+friend.name:"")+" "+f.scene+". “"+words+"”";
    note(t,speaker.id,f.title+" · "+words);
    record({day,due,title:f.title,text,who:speaker.id});
    break;
  }
}
