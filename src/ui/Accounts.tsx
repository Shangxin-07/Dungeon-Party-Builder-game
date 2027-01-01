import {Ventures} from "./town/Ventures";
import {TownCouncil} from "./town/TownCouncil";
import {VillageAppeals} from "./town/VillageAppeals";
import {LocalWork} from "./town/LocalWork";
import type {Act} from "./town/shared";
import {weeklyEconomy} from "../sim/town/economy";
import {useMemo,useState} from "react";
import {accounts} from "../sim/town/accounts";
import {SpendingForecast} from "./town/SpendingForecast";
import {ordersFor} from "../sim/town/delegation";
/**
 * The guild's books (M6): what the gold came from and went on over the last
 * week, and what the guild pays (M7.12: retainers at home, shares of the haul;
 * content/town.ts).
 */
import { Fold,showFold } from "./Fold";
import type { LedgerKind, TownState } from "../sim/town";
import { LEDGER_DAYS, awaySet, retainer, shareUnits } from "../sim/town";
import { ix } from "./game";

const KINDS: Record<LedgerKind, string> = {
  stakes:"Enterprise funding", receipts:"Enterprise receipts",
  charter: "Town contract",
  localWork: "Household commissions",
  relief: "Village relief",
  roadCosts:"Overland provisions",roadFees:"Overland fees, travel grants and cargo reimbursement",
  haul: "Haul coins and sales",
  sold: "Sold at the Market",
  bought: "Bought at the Market",
  hired: "Hiring",
  wages: "Retainers", settlements: "Companion agreements",
  shares: "Shares of the haul",
  operations: "Building upkeep", services: "Town services", passage: "Mine Cage", defending: "Raid preparations",
  crafting: "Workshop jobs and upgrades",
  advances: "Expedition advances", gearRepairs: "Equipment repairs",
  taxes: "Townsfolk's taxes",
  trade: "Caravans",
  contracts: "Contracts",
  petitions: "Petitions granted",
  built: "Building",
  repairs: "Repairs",
  stolen: "Stolen by raiders",
  temple: "Resurrection and vigils",
  burials: "Burials",
  gathered: "Work on the posts",
  spoils: "Spoils from raiders",
  gifts: "Thanks for good deeds",
};

const signed=(n:number)=>n>0?"+"+n:String(n);

export function Accounts({ town,act }: { town: TownState;act?:Act }) {
  const [days,setDays]=useState<7|typeof LEDGER_DAYS>(7);
  const orders=useMemo(()=>ordersFor(town),[town]);
  const {first,totals:byKind,net,trips,running,other,bill,owed,full,short,nights,weekGap}=accounts(ix,town,days);
  const rows = (Object.keys(KINDS) as LedgerKind[]).filter((k) => byKind.get(k));
  const week=weeklyEconomy(town);
  const away = awaySet(town);
  for(const leave of town.personal?.away??[])away.delete(leave.id);
  const r = ix.lib.town.retainer;
  const sh = ix.lib.town.shares;
  return (
    <Fold id="accounts" title="The books" summary={`Last ${days} days ${net >= 0 ? "+" : ""}${net} gold`}>
      {town.camp ? (
        <p className="muted">
          Nobody is paid at the mining camp: the miners work for their keep. Pay starts once the
          camp is held.
        </p>
      ) : (
        <>
          {!town.closed&&<section className="guild-plan" aria-label="Payroll cover">
            <h3>Payroll cover</h3>
            <strong className={short?"bad":weekGap?"warn":"good"}>
              {short?short+" gold short tonight":weekGap?weekGap+" gold short of a full week":"A full week covered"}
            </strong>
            <p>Tonight · {bill} retainers + {owed} outstanding shares</p>
            {!!full&&<p>With everyone home · {full} gold a night · {nights} full {nights===1?"night":"nights"} after outstanding shares, before other spending or income.</p>}
            {!!town.haul.length&&<p>{town.haul.length} unsold {town.haul.length===1?"item":"items"} awaiting decisions. Only coins and completed sales count as cash.</p>}
          </section>}
          <section className="guild-plan" aria-label="Cash flow">
            <label>Cash flow{" "}
              <select className="btn" value={days} onChange={e=>setDays(e.target.value==="7"?7:LEDGER_DAYS)}>
                <option value={7}>Last 7 days</option><option value={LEDGER_DAYS}>Last {LEDGER_DAYS} days</option>
              </select>
            </label>
            <p>Days {first}–{town.day} · <strong>{signed(net)} gold</strong></p>
            <div>Expeditions · {signed(trips)}</div>
            <small>Hauls and gifts less shares, advances and cage fares</small>
            <p>Retainers, repairs and upkeep · {signed(running)}</p>
            <div>All other transactions · {signed(other)}</div>
          </section>
          {act&&!town.closed&&town.afterStone?.finish&&<Ventures town={town} act={act}/>}
          {act&&!town.closed&&town.afterStone?.finish&&<>
            <TownCouncil town={town} act={act}/>
            <VillageAppeals town={town} act={act}/>
          </>}
          {act&&!town.closed&&<LocalWork town={town} act={act}/>}
          <details className="guild-plan">
            <summary>Town economy · weekly reconciliation</summary>
            {!week?<p>Tracking starts with the next transaction or night.</p>:<>
              <p>Day {week.opening.day} to now · {town.day-week.opening.day} nights and today’s activity</p>
              <p>Treasury · {week.opening.gold} → {town.gold} ({signed(week.treasury)})</p>
              <div>Paid to heroes · {week.wages} retainers, {week.shares} shares, {week.otherPay} other pay</div>
              <div>Hero savings · {week.opening.savings} → {week.opening.savings+week.savings} ({signed(week.savings)})</div>
              <div>Personal spending · {week.kit} kit, {week.gifts} gifts, {week.housing} housing</div>
              <p>Local trade · {signed(week.trade)} gold. Traders received {week.purchases} from the guild and {week.personal} from heroes, and paid {week.sales} for goods.</p>
              <small>Trade tracks receipts and payouts only. Market receipts are separate from household commissions.</small>
              {!!week.civilianPay&&<p>Civilian earnings · {week.civilianPay} gold paid directly to veterans by outside employers</p>}
              {!!week.orders&&<p>Outside orders {week.orders} · guild fees {week.fees} · hero tips {week.tips}{week.supplies>0&&<> · shared supplies {week.supplies}</>} · household savings and tills {signed(week.businesses)}</p>}
              <p>Taxes {signed(week.tax)} · upkeep {signed(-week.upkeep)} · repairs {signed(-week.repairs)} · other treasury activity {signed(week.otherCash)}</p>
              <strong>Combined change · {signed(week.combined)} gold</strong>
              <p>Pay and local trade move gold between these accounts. Each transfer cancels out.</p>
              <div>Food · {week.opening.food} → {town.folk.food}. Grew {week.grown}, bought {week.bought}, received {week.donated}, ate {week.eaten}, lost {week.overflow} to overflow.</div>
              {!!week.sent&&<div>Sent to village relief · {week.sent} food</div>}
              {!!week.shipped&&<div>Overland deliveries · {week.shipped} food</div>}
              {!!week.short&&<p className="warn">Unmet food demand · {week.short}</p>}
              <p>Completed workshop jobs · {week.used} inputs used, {week.made} goods made including intermediate parts.</p>
              <strong className={week.reconciled?"good":"warn"}>{week.reconciled?"Gold and food reconcile":"Check the ledger · balances differ"}</strong>
            </>}
          </details>
          {!town.closed&&<>
            <SpendingForecast town={town} orders={orders}/>
            <button className="btn" onClick={()=>showFold("delegation","delegation-heading")}>Review spending limits →</button>
          </>}
          <p className="muted">
            Heroes are paid like adventurers. At home each draws a retainer of {r.base} gold a day
            plus 1 for every {r.levelsPerGold} levels; the heroes at home cost{" "}
            <strong>{bill}</strong> gold a day. A party takes {sh.percent}% of what its haul is worth when it comes home, split
            between the heroes who went (porters take {sh.porter === 0.5 ? "half" : sh.porter} a
            share), and draws no retainer while it's away. Anyone who goes unpaid takes it badly.
          </p>
          {owed ? (
            <p className="warn">
              The guild owes <strong>{owed}</strong> gold in shares it couldn't pay yet. It comes
              out of the purse first thing each day.
            </p>
          ) : null}
        </>
      )}
      {town.roster.length && !town.camp ? (
        <p className="skills">
          {town.roster.map((h) => (
            <span key={h.id}>
              {h.name}{" "}
              {away.has(h.id) ? (
                <span className="muted">{town.overland?.active.some(a=>a.crew.includes(h.id))?"overland":"below"}</span>
              ) : (
                <strong>{retainer(ix, h)}</strong>
              )}
              {shareUnits(ix, h) !== 1 ? (
                <span className="muted"> ({shareUnits(ix, h)} shares)</span>
              ) : null}
            </span>
          ))}
        </p>
      ) : null}
      {town.secrets.found || town.secrets.missed ? (
        <p className="small">
          Hidden caches: the guild has found <strong>{town.secrets.found}</strong>, worth{" "}
          <strong>{town.secrets.gold}</strong> gold, and walked past about{" "}
          <strong>{town.secrets.missed}</strong> more without noticing. A sharp scout (Scouting)
          finds more.
        </p>
      ) : null}
      {rows.length ? (
        <table className="haul">
          <caption className="muted small">Days {first}–{town.day} · Gold by category</caption>
          <thead>
            <tr>
              <th>What</th>
              <th>Gold</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((k) => (
              <tr key={k}>
                <td>{KINDS[k]}</td>
                <td className={byKind.get(k)! > 0 ? "good" : undefined}>
                  {byKind.get(k)! > 0 ? "+" : ""}
                  {byKind.get(k)}
                </td>
              </tr>
            ))}
            <tr>
              <th>Overall</th>
              <th>
                {net > 0 ? "+" : ""}
                {net}
              </th>
            </tr>
          </tbody>
        </table>
      ) : (
        <p className="muted">Nothing in the books for this period.</p>
      )}
    </Fold>
  );
}
