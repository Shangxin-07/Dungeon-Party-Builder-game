import {note} from "../chronicle";
import type {Hero} from "../hero";
import type {Index} from "../library";
import {hashText} from "../rng";
import {tieBetween} from "../ties";
import {news} from "./internal";
import {preoccupied} from "./mood";
import {awaySet,readyAtHome} from "./read";
import {localHost} from "./social";
import type {TownState} from "./state";
import {takeLine} from "./variation";
import {yearsSince} from "./year";

export const stages={
  courting:"Courting",partners:"Partners",married:"Married",separated:"Separated",loss:"Ended after a death"
};
type Stage=keyof typeof stages;
type Event={day:number;stage:Stage;text:string};
export type Relationship={
  ids:[string,string]; names:[string,string]; events:Event[];
  strained?:number;
};
export const latest=(r:Relationship)=>r.events[r.events.length-1]!;
export const ongoing=(r:Relationship)=>!["loss","separated"].includes(latest(r).stage);
export const relationshipsOf=(t:TownState,id:string)=>t.relationships?.filter(r=>r.ids.includes(id))??[];

// A trained guild hire signs as an adult. A recorded birth always takes
// precedence. A civilian or next-generation applicant needs a real date.
function adult(t:TownState,h:Hero){
  if(h.untrained||h.porter||!t.records[h.id])return false;
  const p=t.people?.[h.id];
  if(!h.civilian&&!p&&!h.roots)return true;
  const dates=[h.civilian,p?.life].filter(l=>l!==undefined);
  return dates.length>0&&dates.every(l=>Number.isSafeInteger(l.born)&&yearsSince(l.born,t.day)>=18);
}

export function families(t:TownState,heroes:Map<string,Hero>){
  // Link relatives across households without treating a friend or employer
  // as kin. Keep parent and sponsor links after someone changes address.
  const parent=new Map<string,string>();
  function root(id:string){
    while(parent.has(id))id=parent.get(id)!;
    return id;
  }
  function link(a:string,b?:string){
    if(b&&root(a)!==root(b))parent.set(root(a),root(b));
  }
  for(const f of t.families??[]){
    for(const id of f.members)link(id,f.members[0]);
    for(const k of Object.values(f.kin))if(f.members[0])link(f.members[0],k.personId);
  }
  for(const p of Object.values(t.people??{})){
    if(!p.parents)link(p.id,p.parent);
    if(!p.parents&&p.role==="daughter")link(p.id,p.owner);
  }
  for(const h of heroes.values()){
    for(const [id,relation] of Object.entries(h.contacts??{}))if(relation==="cousin")link(h.id,id);
  }
  // A godchild belongs to two circles. Their sponsor and their parent
  // don't become blood relatives when the pageant introduces the child.
  function circles(id:string){
    const p=t.people?.[id];
    const sponsor=heroes.get(id)?.roots?.sponsor??(p?.role==="friend’s child"?p.owner:undefined);
    const result=[root(id)];
    const pending=[...(p?.parents??[])],seen=new Set<string>();
    while(pending.length){
      const ancestor=pending.pop()!;
      if(seen.has(ancestor))continue;
      seen.add(ancestor);
      result.push(root(ancestor));
      pending.push(...(t.people?.[ancestor]?.parents??[]));
    }
    if(sponsor)result.push(root(sponsor));
    // Include the child's former carers without making the adults related.
    for(const e of p?.care??[])if(e.kind==="guardian"&&e.carer)result.push(root(e.carer));
    if(p?.parent){
      const parents=p.parents??(p.care?.some(e=>e.kind==="adopted")?[p.parent,p.owner]:[p.parent]);
      for(const r of t.relationships??[]){
        if(r.events.some(e=>e.stage==="married")&&r.ids.some(x=>parents.includes(x)))
          for(const x of r.ids)result.push(root(x));
      }
    }
    return result;
  }
  return (a:string,b:string)=>circles(a).some(id=>circles(b).includes(id));
}

// Each person has an independent, stable preference about the other.
// 0 stays friends, 1 tries courtship, 2 prefers partnership, 3 welcomes marriage.
export function preference(t:TownState,id:string,other:string){
  const roll=hashText(JSON.stringify([t.advisor?.seed??0,"future",id,other]))%100;
  return roll<30?0:roll<42?1:roll<58?2:3;
}

function record(t:TownState,r:Relationship,stage:Stage,text:string){
  r.events.push({day:t.day,stage,text});
  delete r.strained;
  const line=r.names.join(" and ")+" · "+stages[stage]+" · "+text;
  for(const id of r.ids)note(t,id,line);
  news(t,line,"story");
}

function lost(t:TownState,id:string){
  return t.memorial.some(m=>m.heroId===id&&m.fate==="dead")||t.people?.[id]?.absence?.state==="deceased"||
    t.families?.some(f=>Object.values(f.kin).some(k=>k.personId===id&&k.state==="deceased"));
}

export function recordRelationshipLosses(t:TownState){
  for(const r of t.relationships??[])if(ongoing(r)){
    const names=r.ids.flatMap((id,i)=>lost(t,id)?[r.names[i]]:[]);
    if(names.length)record(t,r,"loss",names.join(" and ")+(names.length===1?" has":" have")+" died. "+takeLine(t,"loss",[
      "The family kept the letters.","Two names were carved into the foot of the bench.",
      "There was a small bundle of keepsakes to collect.","Someone put fresh flowers beside the gate.",
      "The clerk pressed a sprig of rosemary between the pages.","A friend brought back the last drawing of them together."
    ]));
  }
}

export function relationshipDay(ix:Index,t:TownState){
  recordRelationshipLosses(t);
  if(t.camp||t.closed||t.day<35||t.day%7!==0)return;
  const heroes=new Map(t.roster.map(h=>[h.id,h]));
  for(const r of t.settlement?.retired??[])heroes.set(r.hero.id,r.hero);
  const away=awaySet(t);
  const kin=families(t,heroes);
  const free=(h:Hero)=>adult(t,h)&&!lost(t,h.id)&&readyAtHome(h,away)&&!preoccupied(t,h);
  const bond=(a:string,b:string)=>t.companions.bonds[a]?.find(x=>x.id===b);
  const known=(a:string,b:string)=>t.records[a]?.contacts?.find(c=>c.id===b);
  function ready(a:string,b:string){
    const h=heroes.get(a),x=heroes.get(b);
    if(!h||!free(h)||kin(a,b))return false;
    if(x){
      const tie=tieBetween(ix,h,x)?.tie.id;
      return free(x)&&tie!=="siblings"&&tie!=="family"&&
        !t.companions.requests.some(q=>!q.answered&&[a,b].includes(q.who)&&[a,b].includes(q.friend));
    }
    const p=t.people?.[b];
    // The second friend slot has its own wedding story.
    return p&&Number.isSafeInteger(p.life?.born)&&["friend","brother","sister"].includes(p.role)&&!b.endsWith("/friend-2")&&localHost(t,b);
  }
  const busy=new Set<string>();
  for(const r of t.relationships??[]){
    const {day,stage}=latest(r);
    if(ongoing(r)||t.day-day<90)for(const id of r.ids)busy.add(id);
    const [a,b]=r.ids;
    if(!ongoing(r)||day===t.day||!ready(a,b))continue;
    const strained=heroes.has(b)&&[bond(a,b),bond(b,a)].some(x=>x?.abandoned||x?.relationship==="estranged"||x?.relationship==="rivals");
    if(strained){
      r.strained=(r.strained??0)+1;
      if(r.strained>=4)record(t,r,"separated",r.names[hashText(a+b)%2]+takeLine(t,"break",[
        " asked to part. “We keep coming home ready for the next argument.”",
        " laid a key on the table. “I’d like you to have this back.”",
        " came to collect a coat. By evening the second peg was empty.",
        " ended it on the walk home. “I dread the last turn in the road now.”",
        " brought a list of the things they owned together. It took all afternoon to divide them.",
        " sat down on the doorstep. “I can’t do another winter like this.”"
      ]));
      continue;
    }
    if(r.strained){
      // A repaired bond can settle a quarrel. It cannot revive an ended
      // relationship or reset the date from which either partner can move on.
      delete r.strained;
      const words=r.names.join(" and ")+" · Made peace · "+takeLine(t,"repair",[
        "They took the long watch together and each let the other finish.",
        "A note slid under the door. A second one slid back. At dawn they opened the door.",
        "They talked it out on the riverbank. The ducks got both their lunches.",
        "Each had practised an apology. They started at exactly the same time.",
        "They agreed to leave work at the gate and walked home hand in hand.",
        "They went back to the place they’d quarrelled. This time they sat on the same side."
      ]);
      for(const id of r.ids)note(t,id,words);
      news(t,words,"story");
    }
    const first=preference(t,a,b),second=preference(t,b,a);
    const choice=Math.min(first,second);
    if(stage==="courting"&&t.day-day>=28){
      if(choice<2)record(t,r,"separated",r.names[first<=second?0:1]+takeLine(t,"part",[
        " spoke first. “I’m glad we tried. I’d like to leave it here.”",
        " returned a borrowed scarf. “I miss being friends. Could we try that again?”",
        " broke the news over breakfast. They agreed to sit apart for a while.",
        " stopped at the bridge. “We keep making plans for two different lives.”",
        " wrote a letter, thought better of it and went to say goodbye in person.",
        " took the flowers out of the buttonhole. “I don’t want to promise you more than I can give.”"
      ]));
      else record(t,r,"partners",takeLine(t,"partners",[
        "They left two keys on the same hook. Neither could remember who put the hook there.",
        "“Tell them we’re together,” they agreed. The cook had already set two places.",
        "They took the long way back from market and introduced each other as partners at every stall.",
        "They settled the question of whose mother to tell first by writing two letters before bed.",
        "They opened a jar for a place of their own. So far it holds a shirt button and two cherry stones.",
        "They asked the clerk to send for each other first if anything went wrong.",
        "They went round the yard telling everyone. The dogs were particularly pleased.",
        "“Are we partners, then?” The answer came stitched into a pair of matching caps."
      ]));
    }else if(stage==="partners"&&choice===3&&t.day-day>=56){
      record(t,r,"married",takeLine(t,"married",[
        "They signed the register before breakfast. There was jam on the second signature.",
        "They exchanged vows in the rain. The witnesses held a coat above the register.",
        "They asked for a quiet wedding. Half the street came to whisper congratulations.",
        "They spoke their vows at the gate so the watch could be witnesses.",
        "They exchanged plain copper rings. The smith had stamped the date inside by hand.",
        "The wedding party carried the table out to the orchard. The bees found the cake first.",
        "Their wedding dance started in the street. By the third turn the neighbours had joined in.",
        "They married at first light and took the rest of the day to walk up to the ridge."
      ]));
    }
  }

  // One new story per week. Use IDs for ordering so changing crews can't
  // reroll a decision or give the first roster slot permanent priority.
  if(t.relationships?.some(r=>r.events[0]?.day===t.day))return;
  const candidates:{h:Hero;other:string;name:string;score:number}[]=[];
  for(const h of t.roster){
    const a=h.id;
    if(busy.has(a)||!free(h)||t.day-t.records[a]!.joined<28)continue;
    function consider(b:string,name:string){
      if(busy.has(b)||!ready(a,b)||!preference(t,a,b)||!preference(t,b,a))return;
      if(t.relationships?.some(r=>r.ids.includes(a)&&r.ids.includes(b)))return;
      candidates.push({h,other:b,name,score:hashText(a+"/"+b+"/"+t.day)});
    }
    for(const x of t.companions.bonds[a]??[]){
      const other=heroes.get(x.id),reverse=bond(x.id,a);
      if(!other||!t.roster.includes(other)||x.id<=a||!reverse||t.day-(t.records[x.id]?.joined??t.day)<28)continue;
      if([x,reverse].some(b=>b.relationship!=="friends"||b.abandoned||b.returns<4&&(b.social?.tables??0)<2))continue;
      if(h.grudges?.includes(x.id)||other.grudges?.includes(a))continue;
      consider(x.id,other.name);
    }
    for(const c of t.records[a]!.contacts??[]){
      if(heroes.has(c.id)||c.days<3||t.day-c.first<28||t.day-c.last>35)continue;
      consider(c.id,t.people?.[c.id]?.name??c.name);
    }
  }
  const pick=candidates.sort((a,b)=>a.score-b.score)[0];
  if(!pick)return;
  const {h,other,name}=pick;
  const r:Relationship={ids:[h.id,other],names:[h.name,name],events:[]};
  (t.relationships??=[]).push(r);
  const contact=known(h.id,other);
  const words=takeLine(t,"courting",[
    contact?"They got talking about "+contact.firstEvent+". This time they made plans for just the two of them.":
      bond(h.id,other)?.social?.tables?"They stayed behind after supper. This time they asked each other out.":
      "They met at the gate on their day off. “Where are we going?” “Anywhere above ground.”",
    "They went looking for a quiet spot to fish. Neither had thought to bring a line.",
    "Two invitations crossed on the road. They decided to keep both dates.",
    "One asked for a dance lesson. The other confessed to having two left feet. They tried anyway.",
    "They went for a walk to see the sunset. They were still talking when the watch changed.",
    "A posy turned up in a boot. The answer came tied to the other lace.",
    "They shared a warm bun in the market and agreed to meet at the same stall tomorrow.",
    "A request for help with a love letter ended halfway through the first sentence. “Oh. You mean me?”",
    "They came to watch the boats and left holding hands.",
    "They agreed on a picnic. Each brought enough food for two and a spare blanket.",
    "They wagered a kiss on the next throw of the dice. Nobody noticed which way the dice fell.",
    "They took turns reading a tale aloud. At the last page they made a date to start another."
  ]);
  record(t,r,"courting",words);
}

const next:Record<Stage,Stage[]>={
  courting:["partners","separated","loss"],partners:["married","separated","loss"],
  married:["separated","loss"],separated:[],loss:[]
};

// Rows are appended when courtship starts. Check both people's timelines,
// including ended relationships, before letting a save back into play.
export function validRelationships(t:TownState){
  if(t.relationships===undefined)return true;
  if(!Array.isArray(t.relationships))return false;
  const until=new Map<string,number>(),pairs=new Set<string>();
  const pair=(v:unknown)=>Array.isArray(v)&&v.length===2&&v.every(x=>typeof x==="string"&&x.trim());
  const heroes=new Map(t.roster.map(h=>[h.id,h]));
  for(const r of t.relationships){
    if(!r||!pair(r.ids)||!pair(r.names)||!Array.isArray(r.events)||r.events[0]?.stage!=="courting")return false;
    const [a,b]=r.ids,key=JSON.stringify([...r.ids].sort());
    if(a===b||pairs.has(key)||!Object.hasOwn(t.records,a))return false;
    pairs.add(key);
    let prev:Event|undefined;
    for(const e of r.events){
      if(!e||!Number.isSafeInteger(e.day)||e.day<1||e.day>t.day||typeof e.text!=="string"||!e.text.trim())return false;
      if(prev&&(prev.day>e.day||!next[prev.stage].includes(e.stage)))return false;
      prev=e;
    }
    if(r.strained!==undefined&&(!Number.isInteger(r.strained)||r.strained<1||r.strained>3||!ongoing(r)))return false;
    const start=r.events[0].day;
    for(const id of r.ids){
      if(!Object.hasOwn(t.records,id)&&!Object.hasOwn(t.people??{},id))return false;
      if(start<=(until.get(id)??0))return false;
      for(const life of [heroes.get(id)?.civilian,t.people?.[id]?.life])
        if(life&&(!Number.isSafeInteger(life.born)||yearsSince(life.born,start)<18))return false;
      until.set(id,ongoing(r)?Infinity:latest(r).day);
    }
  }
  return true;
}
