/**
 * The endings (M8.22, DESIGN.md §20-21): once the heart of the Hearthstone is
 * shut off, and again once the guild has mended or bound the last stone
 * (M8.41), the town shows what the guild did, once, until the player says to
 * keep playing. Whether each was closed is kept in this browser
 * (localStorage), not the save.
 */
import { useState } from "react";
import { endingPage, shiftBoard } from "../../sim/town/story";
import { heartWay, renownRank, type TownState } from "../../sim/town";
import { ix } from "../game";
import { heartState } from "../../sim/dungeon";
import { readStoredJson, writeStoredJson } from "../stored";

const KEY = "dpb-ending-closed";

const closedFor = () => readStoredJson<string[]>(KEY, []);

export function EndingPanel({ town }: { town: TownState }) {
  return (
    <>
      <ActOneEnding town={town} />
      <WayEnding town={town} />
    </>
  );
}

/** Remember that this ending was closed (private windows: it shows again next time). */
const closeEnding = (id: string) => writeStoredJson(KEY, [...closedFor(), id]);

/** The guild's record, for both endings. */
function Record({ town }: { town: TownState }) {
  const fallen = town.memorial.length;
  return (
    <ul className="small">
      <li>{Object.keys(town.dungeon.stones).length} floors sealed.</li>
      <li>
        The guild is {renownRank(ix, town.renown).rank.name.toLowerCase()} (renown {town.renown}).
      </li>
      <li>
        {fallen
          ? `${fallen} ${fallen === 1 ? "hero" : "heroes"} on the memorial.`
          : "Nobody on the memorial."}
      </li>
    </ul>
  );
}

/** The end of it all (M8.41): the last stone mended or bound. */
function WayEnding({ town }: { town: TownState }) {
  const heart = ix.lib.hearts.find((h) => h.ways && heartWay(town, h));
  const way = heart ? heartWay(town, heart) : undefined;
  const day = heart ? heartState(town.dungeon, heart.id).way?.day : undefined;
  const id = way ? `${town.seed}:${heart!.id}:${way.id}:${day}` : "";
  const [closed, setClosed] = useState(() => closedFor().includes(id));
  if (!way || closed) return null;
  const last = endingPage(ix,town,heart!.id,way.id);
  return (
    <section className="ending" aria-label="The ending">
      <h2>{way.ending.title}</h2>
      <p>{way.ending.text}</p>
      <Record town={town} />
      {town.firstShift && <p>{shiftBoard(town).at(-1)}</p>}
      {last ? (
        <div className="foreman-page">
          {last.page.split(/\n\s*\n/).map((para, j) => (
            <p key={j}>{para}</p>
          ))}
        </div>
      ) : null}
      <p className="small muted">
        <strong>{way.blessing.name}</strong>: {way.blessing.text} The town is yours, for as long as
        you like.
      </p>
      <button
        type="button"
        className="btn btn-main"
        onClick={() => {
          closeEnding(id);
          setClosed(true);
        }}
      >
        Keep playing
      </button>
    </section>
  );
}

/** Act One's ending: the Hearthstone's heart (M8.22). */
function ActOneEnding({ town }: { town: TownState }) {
  // Act One's ending: the Hearthstone's heart (M8.22).
  const shut = heartState(town.dungeon, ix.lib.hearts[0]!.id).shut;
  // One game's ending: the town's own seed and the day it was shut.
  const id = shut ? `${town.seed}:${shut.day}` : "";
  const [closed, setClosed] = useState(() => closedFor().includes(id));
  if (!shut || closed) return null;
  const last = endingPage(ix,town,ix.lib.hearts[0]!.id);
  const final=town.trips.find(x=>!x.account && x.result.core?.shut && x.result.core.heart===ix.lib.hearts[0]!.id);
  const lost=final?.result.party.filter(h=>h.condition==="dead").map(h=>h.name) ?? [];
  const living=final?.result.party.filter(h=>h.condition!=="dead").map(h=>h.name) ?? [];
  const fallen = town.memorial.length;
  const close = () => {
    closeEnding(id);
    setClosed(true);
  };
  return (
    <section className="ending" aria-label="The ending">
      <h2>The heart is still</h2>
      <p>
        On day {shut.day}, {shut.by} shut off the heart of the Hearthstone. The Hearthstone breeds
        no more, and its dead will lie where they fall. Under it, the stairs go on down.
      </p>
      <ul className="small">
        <li>
          {Object.keys(town.dungeon.stones).filter(n=>Number(n)<ix.lib.hearts[0]!.floor).length} floors sealed, every shard of the Hearthstone
          found.
        </li>
        <li>
          The guild is {renownRank(ix, town.renown).rank.name.toLowerCase()} (renown {town.renown}).
        </li>
        <li>
          {fallen
            ? `${fallen} ${fallen === 1 ? "hero" : "heroes"} on the memorial.`
            : "Nobody on the memorial."}
        </li>
      </ul>
      {final && <p>{lost.length ? (living.length===1 ? living[0]+" came back alone. " : "We read the names at the gate. ")+
        "We lost "+lost.join(", ")+" on the last descent." : "Every hero who went to the heart came home."}</p>}
      {last ? (
        <div className="foreman-page">
          {last.page.split(/\n\s*\n/).map((para, j) => (
            <p key={j}>{para}</p>
          ))}
        </div>
      ) : null}
      <p className="small muted">
        The upper floors have stopped breeding. Read “The stair below” in the Foreman’s pages to see where the miners broke through.
      </p>
      <button type="button" className="btn btn-main" onClick={close}>
        Keep playing
      </button>
    </section>
  );
}
