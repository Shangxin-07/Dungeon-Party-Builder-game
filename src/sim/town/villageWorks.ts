import type {Charter} from "./guildTies";
import type {Village,VillageKind} from "./villages";

type Source="local"|"player"|Charter;
export type VillageWorks={
  local:number;
  guilds:Partial<Record<Charter,number>>;
  player:number;
  built:{day:number;by:Source;detail?:string}[];
};

export const reliefPerProject=2;
export const localInterval=30;
const goals=[6,18,36] as const;
type Project=[title:string,description:string];
const projects={
  fishing:[
    ["Fish tables","The catch goes straight from the boats onto stone slabs. Even the smallest perch gets a buyer."],
    ["Riverside awning","The fish tables stay in shade. Carters pull their benches under the canvas too."],
    ["Spring house","Cold water runs beneath the slabs. The last cart of the day can still take fresh fish."]
  ],
  stronghold:[
    ["Sorting yard","Miners break the dull rock off the ore before anyone has to carry it down the slope."],
    ["Ore chutes","Ore rattles down timber chutes to the yard. The old pack trail is quiet enough for a nap."],
    ["Weigh house","A wagon can roll onto the scales fully laden. The porters have retired their counting stones."]
  ],
  logging:[
    ["Log pond","A boom catches the best trunks at the bend before the current can dash them against the rocks."],
    ["Timber rollers","A row of rollers carries logs from the pond to the saw. One hand can turn a whole pine."],
    ["Seasoning sheds","Air moves between the boards under a high roof. The sawyer keeps the straightest stack for long journeys."]
  ],
  hospice:[
    ["Moss trays","The herbalist tends young glowcaps on damp moss. The first tray is bright enough to read by."],
    ["Rain cistern","Rain from the chapel roof feeds the trays. The water carriers finally get a morning off."],
    ["Glowcap cellars","Shelves fill the cool vaults under the chapel. Pickers find the ripe caps by their light."]
  ],
  farming:[
    ["Mill porch","Grain sacks stay dry in the queue for the mill. So do the people waiting with them."],
    ["Sack hoist","The miller lifts a sack to the upper window in the time it takes to climb the stairs empty."],
    ["Drying loft","Louvres catch the wind above the mill. Even grain cut after a shower keeps through winter."]
  ]
} satisfies Record<VillageKind,[Project,Project,Project]>;

export function newWorks():VillageWorks{
  return {local:0,guilds:{},player:0,built:[]};
}

export function workTotal(w:VillageWorks){
  return Object.values(w.guilds).reduce((n,value)=>n+value,w.local+w.player);
}

// Keep the source that finished each stage, even after later contributors arrive.
export function addWork(w:VillageWorks,day:number,by:Source,amount:number,detail?:string){
  if(by==="local"||by==="player")w[by]+=amount;
  else w.guilds[by]=(w.guilds[by]??0)+amount;
  const total=workTotal(w);
  while(w.built.length<goals.length&&total>=goals[w.built.length]!){
    w.built.push({day,by,...(detail?{detail}:{})});
  }
}

// A journey in progress keeps the facilities available on its departure day.
export function worksLevel(w:VillageWorks|undefined,day:number){
  return w?.built.filter(stage=>stage.day<=day).length??0;
}

export function worksReport(v:Village,w?:VillageWorks){
  return goals.map((goal,i)=>{
    const [title,description]=projects[v.kind][i]!;
    return {...w?.built[i],title,description,goal};
  });
}

const count=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function validWorks(w:VillageWorks,since:number,through:number){
  if(!w||!count(w.local)||!count(w.player)||!w.guilds||typeof w.guilds!=="object"||
    Array.isArray(w.guilds)||!Array.isArray(w.built)||w.built.length>goals.length)return false;
  for(const [id,n] of Object.entries(w.guilds)){
    if(!["rescue","profit","research"].includes(id)||!count(n))return false;
  }
  const total=workTotal(w);
  if(!count(total)||w.built.length!==goals.filter(goal=>goal<=total).length)return false;
  let earliest=since;
  for(const stage of w.built){
    if(!stage||!Number.isSafeInteger(stage.day)||stage.day<earliest||stage.day>through)return false;
    if(stage.detail!==undefined&&(typeof stage.detail!=="string"||!stage.detail.trim()))return false;
    const by=stage.by;
    if(typeof by!=="string")return false;
    if(by==="local"||by==="player"){
      if(!w[by])return false;
    }else if(!Object.hasOwn(w.guilds,by)||!w.guilds[by])return false;
    earliest=stage.day;
  }
  return true;
}
