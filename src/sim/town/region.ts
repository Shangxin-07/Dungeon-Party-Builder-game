import {createRng,hashText} from "../rng";

// V1 is part of the save contract. Keep its draw order and word lists stable.
// Coordinates use the same north-up chart for the drawing and future routes.
export type Point={x:number;y:number};
export type Landmark=Point&{id:string;name:string;kind:"Village"|"Forest"|"Mountains"|"Ruins"|"Guild"};
export type River={id:string;name:string;kind:"River";course:Point[]};
const roots=["Ash","Alder","Barrow","Birch","Black","Briar","Copper","Crow","Dawn","Dun","Elm","Fallow","Fox","Grey","Hare","Hawk","High","Iron","Mist","Oak","Red","Rook","Thorn","White"];
const endings={
  Village:["wick","haven","mere","bury","stead","ton"],
  Mountains:[" Crags"," Spires"," Peaks"," Ridge"],
  Forest:[" Wood","pine"," Grove"," Thicket"],
  Ruins:[" Keep"," Abbey"," Tower"," Hall"],
  River:["water","wash","run"," Beck"]
};

export function regionV1(seed:number){
  const rng=createRng(hashText("region/1/"+seed));
  const words=[...roots];
  function name(kind:keyof typeof endings){
    return words.splice(rng.int(0,words.length-1),1)[0]!+rng.pick(endings[kind]);
  }
  // Rivers occupy the gutters between 120 × 112 landmark cells. The
  // tributary ends on an actual bend of the main river, even when mirrored.
  const bank=rng.pick([120,240,360,480]);
  const bend=rng.pick([112,224]);
  const main=Array.from({length:13},(_,i)=>({x:bank+rng.int(-12,12),y:i*28}));
  const junction=main[bend/28]!;
  const from=bank<300?600:0;
  const arm=Array.from({length:10},(_,i)=>({
    x:Math.round(from+(junction.x-from)*i/10),y:bend+rng.int(-7,7)
  }));
  const rivers:River[]=[
    {id:"river-1",kind:"River",name:name("River"),course:main},
    {id:"river-2",kind:"River",name:name("River"),course:[...arm,junction]}
  ];
  const sites:Landmark[]=[{id:"home",kind:"Guild",name:"Guild town",x:300,y:168}];
  const cells=Array.from({length:15},(_,i)=>i).filter(i=>i!==7);
  function place(kind:Exclude<Landmark["kind"],"Guild">,count:number){
    for(let i=1;i<=count;i++){
      const cell=rng.pick(cells.filter(n=>kind!=="Mountains"||n<5));
      cells.splice(cells.indexOf(cell),1);
      sites.push({kind,id:kind.toLowerCase()+"-"+i,name:name(kind),
        x:60+cell%5*120+rng.int(-5,5),y:56+Math.floor(cell/5)*112+rng.int(-4,4)});
    }
  }
  place("Mountains",3);
  place("Village",5);
  place("Forest",3);
  place("Ruins",3);
  return {sites,rivers};
}
