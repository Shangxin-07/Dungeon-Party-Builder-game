/**
 * The Foreman's pages (M8.21, DESIGN.md §20): the story so far. Each chapter
 * the guild has opened, newest first: when it turned up, and the page of the
 * Foreman's day-book that came with it. Chapters are content/story/;
 * src/sim/town/story.ts opens them.
 */
import { foremanNotes, pageCount, shiftBoard } from "../../sim/town/story";
import { storyStep } from "../../sim/town/progression";
import { Fold, showFold } from "../Fold";
import { storySoFar, type TownState } from "../../sim/town";
import { ix } from "../game";

export function ForemansPagesPanel({ town }: { town: TownState }) {
  const read = storySoFar(ix, town);
  if (!read.length) return null;
  const all = pageCount(ix);
  const step = storyStep(ix,town);
  const board = shiftBoard(town);
  const newest = [...read].reverse().sort((a,b)=>b.day-a.day);
  return (
    <Fold
      id="foremans-pages"
      title="The Foreman's pages"
      summary={`${read.length} of ${all} pages: ${newest[0]!.chapter.title}`}
    >
      <p className="small muted">
        Pages of the old mine foreman's day-book, left for the guild as it goes deeper. Whoever
        leaves them knows what the guild has done.
      </p>
      {board.length>0 && <details>
        <summary>The first shift · The watch board</summary>
        {board.map(line=><p key={line}>{line}</p>)}
      </details>}
      {foremanNotes(town).map(({day,text})=><p className="small" key={text}><strong>Day {day} · In the margin</strong> {text}</p>)}
      {read.length < all && <section className="guild-plan small">
        <strong>{step.goal}</strong><p>{step.text}</p>
        <button onClick={()=>showFold("hearthstone","hearthstone-heading")}>See the Hearthstone</button>
      </section>}
      {newest.map(({ chapter, day }, i) => (
        <details key={chapter.id} open={i === 0}>
          <summary>
            <strong>{chapter.title}</strong> <span className="muted small">day {day}</span>
          </summary>
          <div className="foreman-page">
            {chapter.page.split(/\n\s*\n/).map((para, j) => (
              <p key={j}>{para}</p>
            ))}
          </div>
        </details>
      ))}
    </Fold>
  );
}
