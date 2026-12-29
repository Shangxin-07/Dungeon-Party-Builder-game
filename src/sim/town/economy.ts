import type {TownState} from "./state";

const wallets=(t:TownState)=>Object.values(t.settlement?.wallets??{}).reduce((a,b)=>a+b,0);
const flows=()=>({
  wages:0,shares:0,otherPay:0,upkeep:0,repairs:0,tax:0,
  purchases:0,sales:0,kit:0,gifts:0,otherCash:0,
  made:0,used:0,grown:0,bought:0,donated:0,eaten:0,short:0,overflow:0
});
export type EconomyDay=ReturnType<typeof flows>&{
  day:number;gold:number;savings:number;food:number;prior:number;
};

const fields=["day","gold","savings","food","prior",...Object.keys(flows())] as (keyof EconomyDay)[];
export function validEconomy(t:TownState){
  const rows=t.economy;
  return rows===undefined||(Array.isArray(rows)&&rows.length<=8&&rows.every((r,i)=>
    r&&fields.every(k=>Number.isSafeInteger(r[k]))&&r.day>=1&&r.day<=t.day&&
    (i===0||r.day>rows[i-1]!.day)));
}

// Keep the last seven nights and today's activity. On an older save the
// opening ledger may already contain transactions we cannot classify.
export function economyDay(t:TownState){
  const history=t.economy??=[];
  const last=history.at(-1);
  if(last?.day===t.day)return last;
  const row:EconomyDay={day:t.day,gold:t.gold,savings:wallets(t),food:t.folk.food,
    prior:t.ledger.reduce((sum,l)=>sum+(l.day===t.day?l.amount:0),0),...flows()};
  t.economy=history.filter(d=>d.day>t.day-8&&d.day<t.day).concat(row);
  return row;
}

export function weeklyEconomy(t:TownState){
  const rows=t.economy?.filter(d=>d.day>=t.day-7&&d.day<=t.day);
  const opening=rows?.[0];
  if(!opening||!rows)return;
  const f=flows();
  for(const row of rows)for(const key of Object.keys(f) as (keyof typeof f)[])f[key]+=row[key];
  const ledger=t.ledger.reduce((sum,l)=>sum+(l.day>=opening.day&&l.day<=t.day?l.amount:0),-opening.prior);
  const treasury=t.gold-opening.gold;
  const savings=wallets(t)-opening.savings;
  const pay=f.wages+f.shares+f.otherPay;
  const personal=f.kit+f.gifts;
  const trade=f.purchases+personal-f.sales;
  const outside=f.tax+f.otherCash-f.upkeep-f.repairs;
  const combined=treasury+savings+trade;
  const food=opening.food+f.grown+f.bought+f.donated-f.eaten-f.overflow;
  return {...f,opening,treasury,savings,pay,personal,trade,outside,combined,
    reconciled:ledger===treasury&&pay-personal===savings&&combined===outside&&food===t.folk.food};
}
