import type {TownState} from "./state";

export const civicProjects=[
  {id:"school",name:"Trade school",gold:350,materials:{planks:6,timber:4},
    effect:"Apprentices earn two lessons per working shift with a qualified teacher."},
  {id:"hospital",name:"Hospital",gold:650,materials:{planks:8,"iron-bands":3},
    effect:"At home, each injury heals an extra half day per night, alongside existing care."},
  {id:"theatre",name:"Theatre",gold:450,materials:{planks:8,timber:6},
    effect:"Every seventh evening, heroes at home gain 3 morale."},
  {id:"aqueduct",name:"Aqueduct",gold:500,materials:{timber:10,"iron-bands":4},
    effect:"Each working kitchen gardener grows 1 extra food per day."},
  {id:"baths",name:"Public baths",gold:300,materials:{planks:4,"iron-bands":2},
    effect:"A hot bath at the Tavern costs 10 gold less. The daily service limit still applies."}
] as const;
export type CivicId=typeof civicProjects[number]["id"];
export const hasCivic=(t:TownState,id:CivicId)=>t.land?.civic?.includes(id)??false;
export const teachingRate=(t:TownState)=>hasCivic(t,"school")?2:1;

export function validCivic(t:TownState){
  const {civic=[]}=t.land??{};
  return Array.isArray(civic)&&civic.length<=(t.land?.grants??0)&&
    new Set(civic).size===civic.length&&civic.every(id=>civicProjects.some(p=>p.id===id));
}
