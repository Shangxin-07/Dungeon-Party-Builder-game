import {currentTerm,rates,titles} from "../../sim/town/bylaws";
import {Caravans} from "./Caravans";
import {sector,sectors,priceChange} from "../../sim/town/demand";
import {StoredHistory} from "./ItemHistory";
import {blockedByWill,historyKey} from "../../sim/town/itemHistory";
import {askConfirm} from "../Confirm";
import { useLayoutEffect, useRef } from "react";
/**
 * The Market: buy, sell and haggle. The store room is here too, and with a
 * Blacksmith its gear can be broken down into materials (M7.03).
 */
import { ItemIcon } from "../art/Icon";
import { Fold, showFold } from "../Fold";
import { heroSheet } from "../../sim/hero";
import {
  buy,
  buyPrice,
  fence,
  haggler,
  marketRate,
  materialWords,
  salvageOf,
  salvageStash,
  sell,
  sellPrice,
  shopStock,
  type TownState,
} from "../../sim/town";
import { ix } from "../game";
import { describeItem, tally, type Act } from "./shared";

function MarketReport({town}:{town:TownState}){
  const term=currentTerm(town);
  const {demand}=rates(term?.choice);
  return <details className="guild-plan">
    <summary>Local demand · day {town.day}</summary>
    <p>Prices hold until morning. Each purchase adds one unit of demand and each store-room sale supplies one. A completed household shift adds {demand} {demand===1?"unit":"units"}{term?.choice==="market"&&" under "+titles.market+" through night "+(term.until-1)}. One unit of yesterday’s imbalance clears each night.</p>
    <p>Each remaining unit moves the base price 5%, from 10% below to 25% above. Prices round to whole gold. Even with haggling, resale cannot beat the lowest shop price. Pit loot and food use separate rates.</p>
    {sectors.map(key=>{
      const row=town.demand?.[key];
      const change=(row?.pressure??0)*5;
      return <p key={key}><strong>{key} · {change>0?"Shortage +"+change+"%":change<0?"Surplus "+change+"%":"Balanced"}</strong>
        {row&&<><br/>At opening · carried {row.carry}, bought {row.bought}, work {row.work}, supplied {row.sold}
          {row.freight!==undefined&&<> · Caravans {row.freight>0?"+":""}{row.freight*5} percentage points</>}
          <br/>Today · bought {row.today.bought}, supplied {row.today.sold}</>}
      </p>;
    })}
  </details>;
}

export function Market({ town, act }: { town: TownState; act: Act }) {
  const lastTrade = useRef<HTMLButtonElement | null>(null);
  const balance = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const button = lastTrade.current;
    lastTrade.current = null;
    // Selling the last item removes its row. Keep keyboard users in the Market.
    if (button && (!button.isConnected || button.disabled)) balance.current?.focus();
  }, [town]);
  const stock = shopStock(ix, town);
  const haggle = haggler(ix, town);
  const stash = tally(town.stash);
  const fenced = fence(ix, town);
  return (
    <Fold id="market" title="Market" summary={`${town.stash.length} in the store room`}>
      <p className="small">
        {town.afterStone?.finish?"Base rates · ":"The Market pays "}
        <strong>
          {Math.round(marketRate(ix, ix.lib.town.haulRate + fenced / 100, haggle.bonus) * 100)}%
        </strong>{" "}
        of the value of loot from the pit (coins at face value
        {fenced ? ", with the Black Market's fence" : ""}) and{" "}
        <strong>{Math.round(marketRate(ix, ix.lib.town.sellRate, haggle.bonus) * 100)}%</strong> for
        gear from the store room.{" "}
        {haggle.hero ? (
          <>
            {haggle.hero.name} does the haggling (Appraisal{" "}
            {heroSheet(ix, haggle.hero).skills.appraisal ?? 0}, CHA{" "}
            {heroSheet(ix, haggle.hero).stats.CHA}).
          </>
        ) : (
          <span className="muted">
            Nobody in the guild can talk the price up. Appraisal and CHA help.
          </span>
        )}
      </p>
      {!town.camp && !!town.buildings.blacksmith && !town.damaged.includes("blacksmith") &&
        <button className="link" onClick={() => showFold("workshops", "reforge")}>Reforge, repair or enchant at the Blacksmith</button>}
      {town.afterStone?.finish&&<><Caravans town={town} act={act}/><MarketReport town={town}/></>}
      <p ref={balance} role="status" aria-atomic="true" tabIndex={-1}>
        Market · {town.gold} gold remaining · {town.stash.length} {town.stash.length === 1 ? "item" : "items"} in store
      </p>
      <div className="market" onClickCapture={e => {
        if (e.detail === 0 && e.target instanceof HTMLButtonElement) lastTrade.current = e.target;
      }}>
        <div>
          <h3>For sale</h3>
          <table className="shop">
            <tbody>
              {stock.map((id) => {
                const item = ix.item(id);
                const price = buyPrice(item,town);
                const change=priceChange(town,item);
                return (
                  <tr key={id}>
                    <td>
                      <ItemIcon id={id} size={24} />
                      {item.name}
                      {!!change&&<div className="small">{sector(item)} · {change>0?"+":""}{change}% · base {item.value} gold</div>}
                      <div className="muted small">{describeItem(item)}</div>
                    </td>
                    <td className="num">{price}</td>
                    <td>
                      <button
                        type="button"
                        className="btn"
                        aria-label={`Buy ${item.name} for ${price} gold`}
                        disabled={town.gold < price}
                        onClick={() => act((t) => buy(ix, t, id))}
                      >
                        Buy
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div>
          <h3 id="store-room">Store room</h3>
          {stash.length ? (
            <table className="shop">
              <tbody>
                {stash.map(([id, n]) => {
                  const item = ix.item(id);
                  const reserved=blockedByWill(town,item);
                  const salvage = salvageOf(ix, town, id);
                  const dispose=async(action:"Sell"|"Salvage")=>{
                    if(historyKey(item)&&!await askConfirm({message:action+" "+item.name+"? Its history will remain, but the guild will lose the item permanently.",danger:true,ok:action}))return;
                    act(t=>action==="Sell"?sell(ix,t,id):salvageStash(ix,t,id));
                  };
                  return (
                    <tr key={id}>
                      <td>
                        <ItemIcon id={id} size={24} />
                        {item.name}
                        {n > 1 ? ` ×${n}` : ""}
                        {town.afterStone?.finish&&sector(item)&&<div className="small">{sector(item)} · {priceChange(town,item)>0?"+":""}{priceChange(town,item)}% · base {item.value} gold</div>}
                        {reserved&&<div className="small">{reserved}</div>}
                        <StoredHistory town={town} id={id}/>
                        <div className="muted small">{describeItem(item)}</div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn"
                          aria-label={`Sell for ${sellPrice(ix, item, haggle.bonus,town)} gold · ${item.name}`}
                          disabled={!!reserved} onClick={()=>dispose("Sell")}
                        >
                          Sell for {sellPrice(ix, item, haggle.bonus,town)}
                        </button>
                        {salvage ? (
                          <>
                            {" "}
                            <button
                              type="button"
                              className="btn"
                              aria-label={`Salvage ${item.name} for ${materialWords(ix, salvage)}`}
                              title="Break it down at the Blacksmith"
                              disabled={!!reserved} onClick={()=>dispose("Salvage")}
                            >
                              Salvage: {materialWords(ix, salvage)}
                            </button>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="muted small">Empty. Gear you buy or take off heroes goes here.</p>
          )}
        </div>
      </div>
    </Fold>
  );
}
