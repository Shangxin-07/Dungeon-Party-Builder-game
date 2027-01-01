import {campaignNames} from "../../content/names";
import {rest,type TownState} from "../../sim/town";
import {answerRaise,eveningPay,raiseWords} from "../../sim/town/days";
import {ordersFor} from "../../sim/town/delegation";
import {edit} from "../../sim/town/internal";
import {grant,trips} from "../../sim/town/leave";
import {payReserve} from "../../sim/town/read";
import {warning} from "../../sim/town/safety";
import {upkeep} from "../../sim/town/services";
import {ix} from "../game";
import {mailbox,preserveMail} from "../tutorial/mail";
import {applyPlans,planChoice} from "./trainingPlans";

// Preview the same actions that Next day will take. No lookahead at tomorrow's
// rolls, no standing orders for emergencies, no automatic refusal.
export function reviewRequests(t:TownState){
  const policy=t.administration;
  const handled=new Set<string>(),notes:string[]=[];
  let town=t,hold:string|undefined;
  if(!t.camp&&!t.closed&&(policy?.grantLeave||policy?.raisePay||policy?.raiseShares)){
    // A hero can ask for leave and a raise on the same morning. Settle pay
    // while everyone is still home, then check leave against the new bill.
    // Keep deadline order within each group and leave the inbox untouched.
    const {tasks}=mailbox(ix,t);
    const requests=[...tasks.filter(d=>d.m.payroll),...tasks.filter(d=>d.m.leave)];
    for(const {key,m} of requests){
      const h=m.hero;
      if(!h)continue;
      const q=m.leave,ask=h.raiseAsk;
      if(q&&q.kind!=="family"&&policy.grantLeave){
        const next=grant(town,h.id,q.kind);
        if(next===town||t.dungeon.pressure?.pending||warning(ix,next).gap>0||
          (next.gold<payReserve(ix,next)&&eveningPay(ix,edit(next),true).short)){
          hold??="Review leave for "+h.name+" · unavailable or needed at home.";
          continue;
        }
        town=next;
        notes.push(h.name+" · "+trips[q.kind].name);
        handled.add(key);
      }else if(m.payroll&&ask&&(ask.kind==="share"?policy.raiseShares:policy.raisePay)){
        const next=answerRaise(ix,town,h.id,true);
        const reserve=Math.max(ordersFor(t)?.reserve??0,
          payReserve(ix,next,Math.max(7,t.reserveDays??0),true)+7*upkeep(next));
        if(next.gold<reserve){
          hold??="Review "+h.name+"’s raise · keep "+reserve+" gold for the reserve.";
          continue;
        }
        town=next;
        notes.push(h.name+" · "+raiseWords(ask));
        handled.add(key);
      }
    }
  }
  return {town,handled,notes,hold};
}

// A normal night and a skipped night have exactly the same side effects.
// Archive approvals before the date changes so letters retain their replies.
export function nextMorning(before:TownState){
  const review=reviewRequests(before);
  const {notes}=review;
  let t=preserveMail(ix,before,review.town);
  if(t.administration?.train&&!t.closed&&!t.camp){
    const enrolled=t.roster.flatMap(h=>{
      const choice=planChoice(t,h,t.trainingPlans?.[h.id]);
      return choice?[h.name+" · "+choice.text]:[];
    });
    if(enrolled.length){
      t=preserveMail(ix,t,applyPlans(t));
      notes.push(...enrolled);
    }
  }
  const town=preserveMail(ix,t,rest(ix,t,campaignNames));
  return {town,notes};
}
