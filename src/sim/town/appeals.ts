import {note} from "../chronicle";
import type {Index} from "../library";
import {nudgeMorale} from "../morale";
import {appealKinds,appealStory,type AppealKind,type Response} from "./appealStories";
import {economyDay} from "./economy";
import {supplies} from "./folk";
import {book,edit,news,useMaterials} from "./internal";
import {aidGain,creditAid} from "./localTies";
import {awaySet,fullRetainers,owedTotal,readyAtHome} from "./read";
import {regionV1} from "./region";
import {TownError,type TownState} from "./state";
import {addWork} from "./villageWorks";
import {villages} from "./villages";

export const kindNames={famine:"Famine",refugees:"Refugees",conflict:"Local conflict",aid:"Medical aid"};
export const labels={fund:"Fund relief",share:"Send supplies",decline:"Decline"};
const asks={
  famine:{price:32,item:"food",units:8,goods:"food"},
  refugees:{price:48,item:"planks",units:4,goods:"planks"},
  conflict:{price:26,item:"timber",units:3,goods:"timber"},
  aid:{price:56,item:"glowcap",units:2,goods:"glowcaps"}
} as const;
export const appealInterval=14;
export const appealLimit=8;
export const sceneKey=(kind:AppealKind)=>"villageAppeal/"+kind;
export const backers={good:"fund",neutral:"share",evil:"decline"} as const;
type View={hero:string;name:string;alignment:keyof typeof backers;line:string;backs:Response};
type Plan={
  gold:number;amount:number;item?:string;cost:string;due:number;work:number;
  trust:number;reputation:number;remaining:string;block?:string;warning?:string;
};
export type AppealQuote=ReturnType<typeof appealDetails>&{
  day:number;voices:View[];plans:Record<Response,Plan>;
};
export type AppealRecord=Omit<AppealQuote,"plans">&{choice:Response;plan:Plan;outcome?:string};

// The calendar rotates the subject and village. Only an answer uses a
// pathway, even when several visits to the same type of request are skipped.
export function appealDetails(seed:number,finish:number,period:number,index:number){
  const opened=finish+period*appealInterval;
  const places=villages(regionV1(seed));
  const v=places[(seed+period)%places.length]!;
  const kind=appealKinds[period%appealKinds.length]!;
  const {title,request}=appealStory(kind,index);
  return {period,index,opened,closes:opened+appealInterval,kind,id:v.site.id,
    village:v.site.name,contact:v.contact,title,request};
}

export function terms(kind:AppealKind,day:number,choice:Response){
  const {price,item,units,goods}=asks[kind];
  if(choice==="fund")return {gold:price,amount:0,cost:price+" gold",due:day+2,work:2};
  if(choice==="share")return {gold:0,item,amount:units,cost:units+" "+goods,due:day+4,work:1};
  return {gold:0,amount:0,cost:"Free",due:day+7,work:0};
}

function plan(ix:Index,t:TownState,kind:AppealKind,id:string,choice:Response):Plan{
  const p=terms(kind,t.day,choice);
  if(choice==="decline")return {...p,trust:0,reputation:0,remaining:""};
  const change=aidGain(t,id,choice==="fund"?"aidGrant":"aidGoods");
  const {item,goods}=asks[kind];
  const cash=choice==="fund";
  const held=cash?t.gold:item==="food"?t.folk.food:t.materials[item]??0;
  const left=held-(cash?p.gold:p.amount);
  const unit=cash?"gold":goods;
  const result:Plan={...p,...change,remaining:Math.max(0,left)+" "+unit+" left"};
  if(left<0){
    result.remaining=held+" "+unit+" on hand";
    result.block="Need "+(-left)+" more "+unit+".";
  }else if(cash&&left<owedTotal(t)+7*fullRetainers(ix,t)){
    result.warning="Less than a week of full pay would remain after arrears.";
  }else if(!cash&&item==="food"){
    const {net}=supplies(ix,t);
    if(net<0&&left<7*-net)result.warning="At today’s rate the first food shortage would be on day "+(t.day+Math.floor(left/-net))+".";
  }
  return result;
}

export function appealQuote(ix:Index,t:TownState):AppealQuote|undefined{
  const finish=t.afterStone?.finish;
  if(!finish||t.camp||t.closed||t.day<finish)return;
  const period=Math.floor((t.day-finish)/appealInterval);
  if(t.appeals?.[0]?.period===period)return;
  const kind=appealKinds[period%appealKinds.length]!;
  const index=t.sceneCounts?.[sceneKey(kind)]??0;
  const details=appealDetails(t.regionSeed,finish,period,index);
  const {lines}=appealStory(kind,index);
  const away=awaySet(t);
  const voices:View[]=[];
  for(const alignment of ["good","neutral","evil"] as const){
    const eligible=t.roster.filter(h=>h.alignment===alignment&&readyAtHome(h,away));
    if(!eligible.length)continue;
    const h=eligible[period%eligible.length]!;
    voices.push({hero:h.id,name:h.name,alignment,line:lines[alignment],backs:backers[alignment]});
  }
  const offer=(choice:Response)=>plan(ix,t,kind,details.id,choice);
  return {...details,day:t.day,voices,plans:{fund:offer("fund"),share:offer("share"),decline:offer("decline")}};
}

export function pledgeText(title:string,choice:Response,cost:string){
  return title+" · The guild "+(choice==="fund"?"pledged ":"sent ")+cost+" for relief.";
}

export function respond(ix:Index,town:TownState,choice:Response,quote:AppealQuote){
  const current=appealQuote(ix,town);
  if(!current||typeof choice!=="string"||!Object.hasOwn(labels,choice)||JSON.stringify(quote)!==JSON.stringify(current))
    throw new TownError("The appeal has changed or closed. Review the village request.");
  const {plans,...heard}=current;
  const plan=plans[choice];
  if(plan.block)throw new TownError(plan.block);
  const t=edit(town);
  if(plan.gold)book(t,"relief",-plan.gold);
  if(plan.item==="food"){
    const row=economyDay(t);
    row.sent=(row.sent??0)+plan.amount;
    t.folk.food-=plan.amount;
  }else if(plan.item)useMaterials(t,{[plan.item]:plan.amount});
  if(choice!=="decline")creditAid(t,heard.id,choice==="fund"?"aidGrant":"aidGoods",pledgeText(heard.title,choice,plan.cost));
  for(const v of heard.voices){
    note(t,v.hero,heard.village+" · "+heard.title+" · “"+v.line+"” The guild chose “"+labels[choice]+"”.",false);
    if(v.backs===choice){
      const h=t.roster.find(hero=>hero.id===v.hero)!;
      if(h.morale<100)nudgeMorale(ix,h,1,"Heard on the appeal from "+heard.village,t.day);
    }
  }
  (t.sceneCounts??={})[sceneKey(heard.kind)]=heard.index+1;
  t.appeals=[{...heard,choice,plan},...t.appeals??[]].slice(0,appealLimit);
  return t;
}

// After regionalMorning creates the village accounts. A last-day answer
// can still be outstanding when the next village writes.
export function appealMorning(t:TownState){
  if(!t.appeals)return;
  for(const a of t.appeals){
    if(a.outcome||t.day!==a.plan.due)continue;
    a.outcome=appealStory(a.kind,a.index).outcome[a.choice];
    if(a.plan.work)addWork(t.regionLife!.villages[a.id]!,t.day,"player",a.plan.work,a.title+" · Village relief");
    news(t,a.village+" · "+a.outcome,"story");
  }
}
