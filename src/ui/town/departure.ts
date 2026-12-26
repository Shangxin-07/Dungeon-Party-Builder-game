import { crewComparison } from "./CrewComparison";
import { rescueTiming } from "./overviewStatus";
import { benchWarnings, coverBench } from "../../sim/town/workshops";
import { stoneOrder } from "../../sim/expedition";
import { shardPlace } from "../../sim/shards";
import {
  addParty,
  fileDrift,
  fileGap,
  filedCrew,
  freePartyName,
  saveParty,
} from "../../sim/town/parties";
import { equipParty } from "../../sim/town/gear";
import { nextCommand, launch, packSupplies, type TownState } from "../../sim/town";
import { departureRisks } from "../../sim/town/career";
import { askConfirm } from "../Confirm";
import { campaignNames as heroNames } from "../../content/names";
import { sameIds } from "./Party";
import { ix } from "../game";
import { showFold } from "../Fold";

export async function confirmDeparture(
  town: TownState,
  setTown: (t: TownState) => void,
  offeredSave: Set<string>,
  prep?: (t: TownState) => TownState,
  fromSlot?: number,
) {
  const picked = prep ? prep(town) : town;
  const slot = fromSlot ?? town.parties.findIndex((p) => sameIds(p.heroes, picked.party));
  const file = slot >= 0 ? town.parties[slot]! : undefined;
  // The same crew is picked with other orders or porters than its card:
  // a send from file would quietly drop them, a plain send leaves the card behind.
  const selected = sameIds(town.party, picked.party);
  const explicit = !prep || sameIds(town.editedFor ?? [], picked.party);
  const changed =
    file && selected && explicit && !town.orders.rescue
      ? fileDrift(ix, town, file)
      : [];
  let edited = changed.length > 0;
  let keep = false;
  const base = () => (edited ? town : picked);
  // A crew that would go with empty or weak slots the store room or the
  // Market can fill (playtest 2026-12-20: a resurrected cleric went back
  // down with no armour) gets Kit out as a ticked box, like the supplies.
  let kit = true;
  const kitted = equipParty(ix, base());
  const kitLines = base().party.flatMap((id) => {
    const before = base().roster.find((h) => h.id === id)!;
    const after = kitted.roster.find((h) => h.id === id)!;
    const items = Object.entries(after.equipment)
      .filter(([slot, item]) => before.equipment[slot as keyof typeof before.equipment] !== item)
      .map(([, item]) => ix.item(item).name);
    return items.length ? [before.name + " · " + items.join(", ")] : [];
  });
  const kitCost = base().gold - kitted.gold;
  const gap = file && !town.orders.rescue ? fileGap(ix, town, slot) : undefined;
  let pack = true;
  // Gear gets first use of the purse. Quote the remaining supplies again
  // when the player unticks gear, including free stock in either case.
  const supplies = (start:TownState) => {
    const packed=packSupplies(ix,start);
    const counts=new Map<string,number>();
    for(const h of packed.roster){
      const before=start.roster.find(x=>x.id===h.id)!;
      for(const id of h.pack.slice(before.pack.length))counts.set(id,(counts.get(id)??0)+1);
    }
    const cost=start.gold-packed.gold;
    const items=[...counts].map(([id,n])=>ix.item(id).name+(n>1?" ×"+n:"")).join(", ");
    return {packed,items,label:items
      ? "Pack supplies: "+items+" ("+(cost?cost+" gold":"from the store room")+")"
      : "No supplies available after equipment. Untick kit to prioritise supplies."};
  };
  const alone=supplies(base());
  const together=kitLines.length?supplies(kitted):alone;
  const quote=()=>kit?together:alone;
  const risks = departureRisks(ix, together.packed);
  let save = false;
  const crewKey = [...picked.party].sort().join(",");
  const unsaved = !prep && picked.party.length > 0 && !filedCrew(picked) && !picked.orders.mission;
  const checks = [];
  const canWalk = () => base().orders.targetFloor === 1 && !base().orders.rescue;
  let walk = canWalk();
  if (
    picked.buildings["mine-cage"] &&
    (canWalk() ||
      (prep && changed.length > 0 && picked.orders.targetFloor === 1 && !picked.orders.rescue))
  ) {
    checks.push({
      label: "Walk on floor 1 · no floors skipped, no fare or winch wear",
      checked: walk,
      disabled: () => !canWalk(),
      onChange: (v: boolean) => {
        walk = v;
      },
    });
  }
  if (changed.length) {
    if (prep)
      checks.push({
        label:
          "Use edited " +
          changed.join(" and ") +
          " (floor " +
          town.orders.targetFloor +
          ") instead of saved floor " +
          picked.orders.targetFloor,
        checked: true,
        onChange: (v: boolean) => {
          edited = v;
        },
      });
    checks.push({
      label: "Save these edits to " + file!.name + " for future trips" + (town.orders.stone || town.orders.bearer ? " (seal and challenge orders apply once)" : ""),
      disabled: () => !edited,
      onChange: (v: boolean) => {
        keep = v;
      },
    });
  }
  if (kitLines.length)
    checks.push({
      label: `Kit out first: ${kitLines.join("; ")} (${kitCost ? kitCost + " gold" : "from the store room"})`,
      checked: true,
      onChange: (v: boolean) => {
        kit = v;
      },
    });
  if (alone.items || together.items) {
    checks.push({
      get label(){ return quote().label; },
      disabled:()=>!quote().items,
      checked:true,
      onChange:(v:boolean)=>{pack=v;},
    });
  }
  const offerSave = unsaved && !offeredSave.has(crewKey);
  if (offerSave)
    checks.push({
      label: "Save this crew as " + freePartyName(picked) + " before departure",
      onChange: (v: boolean) => {
        save = v;
      },
    });
  if (unsaved) offeredSave.add(crewKey);
  const cover=new Set<ReturnType<typeof benchWarnings>[number]>();
  for(const plan of benchWarnings(ix,base())){
    if(!plan.replacement)continue;
    checks.push({
      label:"Reassign the "+ix.building(plan.id).name+" bench to "+plan.replacement.name+" until changed",
      disabled:()=>!benchWarnings(ix,base()).some(x=>x.id===plan.id&&x.worker===plan.worker&&x.replacement?.id===plan.replacement?.id),
      onChange:(v:boolean)=>{if(v)cover.add(plan);else cover.delete(plan);}
    });
  }
  const prepare = () => {
    let crew = edited && keep ? saveParty(ix, town, slot) : base();
    for(const plan of cover)crew=coverBench(ix,crew,plan);
    if (kit && kitLines.length) crew = equipParty(ix, crew);
    return pack && quote().items ? packSupplies(ix, crew) : crew;
  };
  if (base().orders.rescue || gap || risks.length || checks.length || stoneOrder(base().orders) || base().orders.bearer || base().orders.core) {
    const preview = () => {
      const ready = prepare();
      const notes = [...(gap ? [gap] : []), ...departureRisks(ix, ready, walk && canWalk())];
      const cmd = nextCommand(ix,ready);
      if(ready.orders.mission==="rescue"){
        const timing=rescueTiming(ready);
        notes.unshift(timing?.text??"The crew’s condition is unknown. A search may find no survivors.");
      }
      const stone=stoneOrder(ready.orders);
      const heart=ready.orders.core && ix.lib.hearts.find(h=>h.floor===ready.orders.targetFloor);
      if(heart) notes.unshift("Shut off the "+heart.stone+" · "+ready.party.length+" heroes. After walking the floor, face "+ix.monster(heart.guardian).name+" and its escort. HP retreat orders cannot interrupt this fight. Check healing and supplies before leaving.");
      const {bearer}=ready.orders;
      const source=bearer && shardPlace(ix,bearer).source;
      if(stone)notes.unshift("Set the "+ix.item(stone).name+" on the stairs. Expect a surge from below. A new gateway starts Shut and can breach under pressure.");
      if(source && source.kind==="bearer")notes.unshift("Challenge "+ix.monster(source.monster).name+" after walking the floor. The crew needs "+source.stand+" conscious levels to fight.");
      const danger = !!notes.length;
      if(kitLines.length||alone.items||together.items)
        notes.push("Gear and supplies · "+(base().gold-ready.gold)+" gold · "+ready.gold+" left before departure");
      if (cmd.leader && (!cmd.over || ready.party.length === 1))
        notes.push(cmd.leader.name + " · Command " + cmd.used + "/" + cmd.command);
      const mode = ready.orders.rescue
        ? " · " + (ready.orders.mission ?? "rescue")
        : edited
          ? keep
            ? " · update file"
            : " · this trip only"
          : "";
      return {
        message:
          "Send " + (file?.name ?? "this crew") + " to floor " + ready.orders.targetFloor + mode + "?",
        detail: file && edited && keep ? crewComparison(town,file,ready.parties[slot]!) : undefined,
        notes,
        danger: danger || (edited && keep),
        ok: danger ? "Send anyway" : "Send party",
      };
    };
    const yes = await askConfirm({ ...preview(), preview, checks, cancel: "Review party" });
    if (!yes) {
      // "Review party" loads the crew it was about (playtest 2026-12-20:
      // from a party on file it used to leave the builder empty).
      const draft = base();
      const reviewCommand = nextCommand(ix,draft).over > 0 && draft.party.length > 1;
      if (prep && (!selected || reviewCommand)) setTown(draft);
      showFold("party", reviewCommand ? "party-heading" : "party-check");
      return;
    }
  }
  let ready = prepare();
  if (save) ready = addParty(ix, ready);
  setTown(launch(ix, ready, heroNames, undefined, walk && canWalk()));
  return true;
}
