import history from "../../CHANGELOG.md?raw";

// Keep repository links and introductory material out of the game.
export const milestones = history.split(/^## /m).slice(1).map((entry) => {
  const [title, ...lines] = entry.trim().split(/\r?\n/);
  return { title, notes: lines.filter(line => line.startsWith("- ")).map(line => line.slice(2)) };
});

export function Changelog() {
  return (
    <div className="changelog">
      {milestones.map(({ title, notes }, index) => (
        <details key={title} open={index === 0}>
          <summary>{title}</summary>
          <ul>
            {notes.map(note => <li key={note}>{note}</li>)}
          </ul>
        </details>
      ))}
    </div>
  );
}
