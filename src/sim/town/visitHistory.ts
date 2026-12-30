import type { TownState } from "./state";
import type { Need, Leave, Personal } from "./leave";
import { connect, pageant, revisit, type Visit } from "./people";
import { draw, line } from "./episodes";
import { returning } from "./storyPaths";
import { legacy, storyKey, type StoryId } from "./leaveStories";

// One six-bit mask per story, shared by all households. Lazy reconstruction
// also honours the original and alternate tellings from older campaigns.
function reservePath(t:TownState,key:StoryId){
  const counts=t.sceneCounts??={};
  const lock="paths/"+key;
  let used=counts[lock];
  if(used===undefined){
    used=0;
    for(const rows of [t.personal?.requests,t.visitArchive?.byHero]){
      for(const history of Object.values(rows??{}))for(const v of history){
        if(!v.encore&&!v.follow&&!v.plan&&!v.recovery&&storyKey(v)===key)
          used|=1<<(v.path??(v.alternate?1:0));
      }
    }
  }
  const last=counts[lock+"/last"];
  if(used===63)used=0;
  const pool=[0,1,2,3,4,5].filter(i=>!(used&(1<<i)) && (used!==0||i!==last));
  const path=pool[draw(t,"telling6/"+key,pool.length)]!;
  counts[lock]=used|(1<<path);
  counts[lock+"/last"]=path;
  return path;
}

// Older entries share verbatim lines. Replacing the archive root on append lets
// ordinary town edits reuse it without mutating earlier saves or undo states.
type Closed = Omit<Visit, "title" | "report" | "letter"> & {
  title?: number;
  report?: number;
  letter?: number;
};
export type Archive = {
  readonly text: readonly string[];
  readonly byHero: Readonly<Record<string, readonly Closed[]>>;
};
export function visits(t: TownState, id: string): readonly Visit[] {
  const current = t.personal?.requests?.[id] ?? [];
  const old = t.visitArchive;
  if (!old?.byHero[id]) return current;
  const read = (i?: number) => (i === undefined ? undefined : old.text[i]);
  return [
    ...old.byHero[id].map((v) => ({
      ...v,
      title: read(v.title),
      report: read(v.report),
      letter: read(v.letter),
    })),
    ...current,
  ];
}
// Leave the current tail mutable. Keep outstanding correspondence in it too.
export function archive(t: TownState, id: string) {
  const live = t.personal?.requests?.[id];
  if (!live || live.length <= 24) return;
  const pending = new Set(t.records[id]?.letters?.map((x) => x.requestDay));
  let count = 0;
  while (count < live.length - 16 && live[count]?.outcome && !pending.has(live[count]!.day))
    count++;
  if (count) {
    const text = [...(t.visitArchive?.text ?? [])];
    const index = new Map(text.map((s, i) => [s, i]));
    function intern(s?: string) {
      if (s === undefined) return;
      const known = index.get(s);
      if (known !== undefined) return known;
      index.set(s, text.length);
      return text.push(s) - 1;
    }
    const byHero = { ...t.visitArchive?.byHero };
    const rows = live.splice(0, count).map((v) => ({
      ...v,
      title: intern(v.title),
      report: intern(v.report),
      letter: intern(v.letter),
    }));
    byHero[id] = [...(byHero[id] ?? []), ...rows];
    t.visitArchive = { text, byHero };
  }
}
export function openVisit(t: TownState, p: Personal, q: Need | Leave, offered = false) {
  const id = q.id;
  const follow =
    q.kind === "pastime" && q.scene === pageant ? revisit(visits(t, id), t.day, t) : undefined;
  if (follow) Object.assign(q, follow, { storyId: "pageant-tree" });
  if (!q.recovery) connect(t, id, q);
  if (!q.recovery && q.personId && t.people?.[q.personId]?.absence && !q.relative) {
    // Keep the offered leave type. Never invent a replacement parent or child.
    delete q.personId;
    delete q.encore;
    if (q.kind === "friend") {
      const other = Object.values(t.people ?? {}).find(p => p.owner === id && p.role === "friend" && !p.absence);
      q.personId = other?.id;
    } else {
      q.scene = legacy.pastime.indexOf("boats");
      q.storyId = "boats";
    }
  }
  const { kind, scene, relative, storyId, personId, encore } = q;
  if(storyId && !q.follow && !q.encore && !q.plan && !q.recovery &&
      !(offered && kind==="family" && !relative)){
    q.path=reservePath(t,storyId);
    q.alternate=q.path===1;
    if(q.path===0 && returning[storyId] && visits(t,id).some(v=>storyKey(v)===storyId && v.personId===personId))
      q.reprise=true;
  }
  const v: Visit = {
    day: t.day,
    path:q.path,
    reprise:q.reprise,
    alternate:q.alternate,
    plan:q.plan,
    recovery: q.recovery,
    kind,
    scene: scene ?? 0,
    storyId,
    relative,
    personId,
    encore,
    follow: q.follow,
    offered: offered || undefined,
    title: q.recovery?.ask ?? (offered && kind === "family" && !relative ? "Quiet visit home" : line(q, 0, t)),
  };
  ((p.requests ??= {})[id] ??= []).push(v);
  archive(t, id);
  return v;
}

export function active(p: Personal, id: string) {
  return p.requests?.[id]?.at(-1);
}
export function closeRequest(p: Personal, id: string, outcome: NonNullable<Visit["outcome"]>) {
  const v = active(p, id);
  if (!v || v.outcome) return;
  v.outcome = outcome;
  return v;
}
export function sawPageant(t: TownState, id: string) {
  return visits(t, id).some((v) => storyKey(v) === "pageant-tree");
}
