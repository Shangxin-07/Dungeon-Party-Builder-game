import {monthClock,shiftMonth,turnMinute} from "../town/monthClock";
import {building,isTeam,teams,validateMine} from "./camp";
import {duties,rates,scene,stocks,terms,type Bill,type MonthlyGame,type Orders,type Stocks} from "./turn";

// A draft may be unaffordable or have only half a crew. Committed orders
// must agree with the ledger and the crew actually on the road.
export function validateMonth(g:MonthlyGame):void{
  const {town:t,orders,road,pending:p,reports,showReport}=g;
  function check(ok:unknown){
    if(!ok)throw new Error("The monthly orders, dates or accounts are inconsistent.");
  }
  const count=(n:number)=>Number.isSafeInteger(n)&&n>=0;
  const equal=(a:Stocks,b:Stocks)=>a.gold===b.gold&&a.food===b.food&&a.timber===b.timber;
  const sound=(s:Stocks)=>count(s.gold)&&count(s.food)&&count(s.timber);
  // Old daily exports support incomplete historic records. The active
  // trial needs playable people, a ledger and a working calendar.
  check(count(t.seed)&&t.seed<=0xffffffff&&t.advisor?.seed===t.regionSeed&&
    t.dungeon&&Array.isArray(t.ledger)&&t.ledger.every(row=>row&&count(row.day)&&Number.isSafeInteger(row.amount))&&
    Array.isArray(t.outings)&&Array.isArray(t.offers)&&Array.isArray(t.companions.requests));
  for(const h of t.roster){
    const record=t.records[h.id];
    check(typeof h.id==="string"&&typeof h.name==="string"&&h.name.length&&
      typeof h.classId==="string"&&h.classId.length&&typeof h.alignment==="string"&&h.alignment.length&&
      Number.isFinite(h.stats?.WIL)&&count(h.morale)&&h.morale<=100&&Array.isArray(h.moraleLog)&&
      h.moraleLog.every(n=>n&&count(n.day)&&typeof n.reason==="string")&&(record?.joined===1||!!g.mine&&record?.joined===t.guildOpened&&!!t.guildOpened));
    check(record!.diary===undefined||Array.isArray(record!.diary)&&
      record!.diary.every(e=>e&&count(e.day)&&e.day<=t.day&&typeof e.words==="string"));
    if(t.settlement)check(t.settlement.wallets&&count(t.settlement.wallets[h.id]??0));
  }
  const ids=t.roster.map(h=>h.id);
  const founders=ids.filter(id=>t.records[id]!.joined===1);
  check(founders.length===4&&(g.mine||ids.length===4&&!t.camp)&&new Set(ids).size===ids.length&&count(t.day)&&t.day>0&&sound(stocks(t)));
  function checkOrders(o:Orders,who=ids){
    check(o&&!Array.isArray(o)&&Object.keys(o).length===who.length&&
      who.every(id=>Object.hasOwn(o,id)&&typeof o[id]==="string"&&Object.hasOwn(duties,o[id])&&
        (g.mine||o[id]!=="build"&&!isTeam(o[id]!))));
  }
  function checkBill(b:Bill,o:Orders,departing:boolean){
    const clock=monthClock(b.from);
    const camp=!!g.mine&&(!t.guildOpened||b.from<=t.guildOpened);
    if(camp){
      check(!!b.build&&b.sent===undefined&&Object.values(o).every(job=>["work","build","forage","timber"].includes(job)));
      const build=b.build!;
      check((build.site==="palisade"||build.site==="guild-hall")&&count(build.progress)&&build.progress<4);
      const cost=building(build.site,build.progress,o);
      check(build.gold===cost.gold&&build.timber===cost.timber&&build.timber<=b.opening.timber&&
        build.workers===cost.workers&&cost.workers<=2);
    }else{
      check(b.build===undefined&&!Object.values(o).includes("build"));
      if(b.sent!==undefined)check(g.mine&&teams.includes(b.sent)&&Object.values(o).filter(d=>d===b.sent).length===2);
    }
    const {crew,...prices}=rates(o,departing,camp,b.sent,b.toll!==undefined);
    check(b.toll===undefined||g.mine&&!camp&&prices.toll===b.toll);
    check(b.breachRisk===undefined||g.mine&&!camp&&b.breachRisk===true&&!Object.values(o).includes("guard"));
    check(clock.dayOfMonth===1&&sound(b.opening)&&(crew.length===0||crew.length===2));
    check(Object.entries(prices).every(([key,n])=>b[key as keyof typeof prices]===n));
    check(b.opening.gold+b.advance>=b.wages+(b.build?.gold??0)&&b.rations<=b.opening.food);
    check(Array.isArray(b.events)&&b.events.every(e=>turnMinute(clock,e.day)!==undefined&&typeof e.text==="string"));
    return crew;
  }
  checkOrders(orders);
  const clock=monthClock(t.day);
  check(typeof showReport==="boolean"&&Array.isArray(reports)&&reports.length===Math.min(clock.monthIndex,12));
  check((!showReport||reports.length>0)&&(p!==undefined?!!p&&!showReport:clock.dayOfMonth===1));
  // One departure may be an escort and another a descent. Each needs
  // its own four provisions, but only an escort locks the road.
  const escortLeft=(bill:Bill)=>bill.rations>(bill.sent?terms.rations:0);
  const last=reports[0];
  if(g.mine!==undefined)validateMine(g);
  if(road!==undefined){
    const left=monthClock(road.left);
    const crew=ids.filter(id=>orders[id]==="escort");
    check(left.dayOfMonth===1&&crew.length===2&&Array.isArray(road.crew)&&road.crew.length===2&&
      crew.every((id,i)=>road.crew[i]===id)&&road.back===shiftMonth(left).through&&road.fee===terms.fee);
    check(road.left===clock.firstDay?!!p:last?.from===road.left&&escortLeft(last)&&
      crew.every(id=>last.orders[id]==="escort"));
  }
  check((!!last&&escortLeft(last))===(!!road&&road.left<clock.firstDay));
  if(p){
    const crew=checkBill(p,orders,road?.left===p.from);
    const {day,kind,variant,who}=p.incident;
    check(p.from===clock.firstDay&&day===t.day&&!!crew.length===!!road&&ids.includes(who)&&!crew.includes(who)&&!isTeam(orders[who]!));
    if(g.mine&&t.camp)check(kind==="family"&&clock.monthIndex===1&&day===clock.firstDay+9&&
      who===g.mine.family.who&&variant===g.mine.family.variant&&p.build?.progress===g.mine.progress&&p.build?.site===(t.buildings.palisade?"guild-hall":"palisade"));
    else check((kind==="personal"||kind==="raid"&&!Object.values(orders).includes("guard"))&&count(variant)&&variant<6);
    if(p.breachRisk){
      const s=g.mine!.settlement!;
      check(kind==="raid"&&s.status==="hostile"&&!s.blocked.track&&
        (s.community.routes.track.holder==="goblins")===(p.answer?.accepted===false));
    }
    const a=p.answer,story=scene(g);
    const entry=t.records[who]?.diary?.[0];
    // A missing answer must not reopen a decision already recorded, even
    // when it cost nothing (refused leave or raiders finding empty stores).
    const outcomes=[story.accepted,story.declined];
    const recorded=entry?.day===day&&outcomes.includes(entry.words);
    const logged=p.events.some(e=>e.day===day&&outcomes.some(line=>e.text===story.hero.name+" · "+line));
    check(recorded===(a!==undefined)&&logged===(a!==undefined));
    if(a!==undefined){
      check(entry?.words===a.words&&p.events.at(-1)?.day===day);
      check(typeof a.accepted==="boolean"&&a.words===(a.accepted?story.accepted:story.declined));
      check(a.cover===(kind!=="raid"&&a.accepted?terms.cover:0)&&
        a.brace===(kind==="raid"&&a.accepted?terms.brace:0)&&
        a.lost===(kind==="raid"&&!a.accepted?Math.min(terms.loss,p.opening.food-p.rations):0));
      check(Number.isInteger(a.morale)&&(kind!=="raid"?(a.accepted?a.morale>=0&&a.morale<=4:a.morale<=0):a.morale===0));
      check(p.events.at(-1)?.text===story.hero.name+" · "+a.words);
    }
    check(t.gold>=p.wages&&equal(stocks(t),{gold:p.opening.gold+p.advance-(p.build?.gold??0)-(a?.cover??0),
      food:p.opening.food-p.rations-(a?.lost??0),timber:p.opening.timber-(p.build?.timber??0)-(a?.brace??0)}));
  }
  let closing=p?.opening??stocks(t);
  for(const [i,r] of reports.entries()){
    checkOrders(r.orders,r.build?founders:ids);
    const departing=escortLeft(r);
    const crew=checkBill(r,r.orders,departing);
    check(g.mine?count(r.haul!):r.haul===undefined);
    const month=shiftMonth(clock,-1-i);
    check(r.from===month.from&&r.through===month.through&&equal(closing,r.closing));
    check([r.cover,r.brace,r.lost,r.shares].every(count)&&r.shares<=r.fee&&
      r.fee===(crew.length&&!departing?terms.fee:0)+(r.haul??0));
    check(equal(closing,{gold:r.opening.gold+r.advance+r.balance+r.fee-r.shares-r.cover-r.wages-(r.build?.gold??0),
      food:r.opening.food+r.harvest-r.rations-r.lost,timber:r.opening.timber+r.wood-r.brace-(r.build?.timber??0)}));
    closing=r.opening;
  }
}
