import { orderSummary } from "./orderSummary";
import type { SavedParty, TownState } from "../../sim/town/state";
import { pickLeader } from "../../sim/leadership";
import { ix } from "../game";
import { BorrowedHair, Portrait } from "../art/Portrait";
import { Badge } from "./Alignment";

export function crewComparison(t: TownState, saved: SavedParty, next: SavedParty) {
  const hero = (id: string) => t.roster.find(h => h.id === id);
  function row(title: string, file: SavedParty, other: SavedParty, change: string) {
    const members = file.heroes.flatMap(id => hero(id) ?? []);
    const leader = pickLeader(ix, members, file.leader);
    return <section className="compare-crew">
      <strong>{title}</strong>
      <div className="compare-members">
        {members.map(h => <div key={h.id}>
          <Portrait hero={h} size={38}/>
          <b>{h.name}</b>
          <Badge hero={h} mini/>
          {!other.heroes.includes(h.id) && <strong>{change}</strong>}
        </div>)}
      </div>
      <small>Led by {leader?.name ?? "—"}
        {" · Deputy " + (members.find(h=>h.id===file.deputy && h.id!==leader?.id)?.name ?? "automatic")}
        {file.porters.length > 0 && " · Porters "+file.porters.map(id=>hero(id)?.name).join(", ")}
      </small>
      <div className="small compare-orders">{orderSummary(file.orders)}</div>
    </section>;
  }
  return <BorrowedHair.Provider value={t.evenings?.wigs?.donors}>
    {row("Saved · "+saved.name, saved, next, "Removed")}
    {row(t.restoreCrew ? "Temporary crew" : "Current draft", next, saved, "Added")}
  </BorrowedHair.Provider>;
}
