import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "../sim/library";
import { autoStart, newTown } from "../sim/town";
import { FightTokens } from "./FightTokens";
import type { CombatEvent } from "../sim/combat";
import type { ExpeditionEvent } from "../sim/expedition";
import { type Bar, stateAt } from "./Watch";

const ix = indexLibrary(library);

describe("fight tokens (M8.05)", () => {
  it("a big fight wraps into more columns instead of growing tall (M8.12)", () => {
    const viewBox = (party: number, foes: number) => {
      const bars = (n: number, p: string): Bar[] =>
        Array.from({ length: n }, (_, i) => ({
          uid: `${p}${i}`,
          name: `Rat ${i}`,
          hp: 5,
          max: 5,
          state: "up",
        }));
      const html = renderToStaticMarkup(
        createElement(FightTokens, {
          heroes: [],
          party: bars(party, "h"),
          monsters: bars(foes, "m"),
        }),
      );
      const [, , w, h] = /viewBox="([^"]+)"/.exec(html)![1]!.split(" ").map(Number);
      return { w: w!, h: h!, tokens: html.split('<g class="token').length - 1 };
    };
    const small = viewBox(3, 3);
    expect(small).toEqual({ w: 520, h: 222, tokens: 6 });
    const big = viewBox(8, 12);
    expect(big.tokens).toBe(20);
    // Three to a column, every other column half a step lower: never taller than that.
    expect(big.h).toBe(small.h + 32);
    expect(big.w).toBeGreaterThan(small.w);
  });

  it("draws both sides, marks the dead and draws the latest blow", () => {
    const heroes = autoStart(ix, newTown(ix, heroNames, 2)).roster;
    const party: Bar[] = heroes.map((h) => ({
      uid: h.id,
      name: h.name,
      hp: 10,
      max: 20,
      state: "up",
    }));
    const monsters: Bar[] = [
      { uid: "m1", name: "Goblin", hp: 0, max: 8, state: "dead" },
      { uid: "m2", name: "Goblin Archer", hp: 6, max: 6, state: "up" },
    ];
    const html = renderToStaticMarkup(
      createElement(FightTokens, {
        heroes,
        party,
        monsters,
        blows: [{ kind: "hit", round: 2, text: "hits", actor: heroes[0]!.id, target: "m2" }],
      }),
    );
    for (const h of heroes) expect(html).toContain(h.name.split(" ")[0]!);
    expect(html).toContain("Goblin ✕");
    expect(html).toContain("tokens-blow");
    expect(html).not.toContain("token-struck");
  });

  it("a move on a whole group draws a line and a ring for each one struck", () => {
    const heroes = autoStart(ix, newTown(ix, heroNames, 3)).roster.slice(0, 1);
    const party: Bar[] = [
      { uid: heroes[0]!.id, name: heroes[0]!.name, hp: 10, max: 20, state: "up" },
    ];
    const monsters: Bar[] = ["m1", "m2", "m3"].map((uid) => ({
      uid,
      name: "Giant Rat",
      hp: 3,
      max: 8,
      state: "up" as const,
    }));
    const hit = (target: string) => ({
      kind: "hit" as const,
      round: 4,
      text: "burns",
      actor: heroes[0]!.id,
      target,
      tone: "good" as const,
    });
    const html = renderToStaticMarkup(
      createElement(FightTokens, { heroes, party, monsters, blows: ["m1", "m2", "m3"].map(hit) }),
    );
    expect(html.match(/tokens-blow group/g)).toHaveLength(3);
    expect(html.match(/token-struck tone-good/g)).toHaveLength(3);
  });
});

describe("the latest move in a replay (M8.09)", () => {
  const at = (combat: CombatEvent): ExpeditionEvent => ({
    kind: "combat",
    text: combat.text,
    floor: 1,
    room: 1,
    combat,
  });
  const fight: ExpeditionEvent = {
    kind: "fight",
    text: "Rats!",
    floor: 1,
    room: 1,
    monsters: ["r1", "r2", "r3"].map((uid) => ({ uid, name: "Giant Rat", hp: 8, max: 8 })),
  };

  it("gathers every hit of a fireball, and starts again on the next move", () => {
    const log = [
      fight,
      at({ kind: "action", round: 1, text: "Sela casts Fireball.", actor: "h1", target: "r1" }),
      at({ kind: "hit", round: 1, text: "burns", actor: "h1", target: "r1" }),
      at({ kind: "hit", round: 1, text: "burns", actor: "h1", target: "r2" }),
      at({ kind: "hit", round: 1, text: "burns", actor: "h1", target: "r3" }),
      at({ kind: "hit", round: 1, text: "bites", actor: "r2", target: "h1" }),
    ];
    expect(stateAt(log, 5).blows.map((b) => b.target)).toEqual(["r1", "r2", "r3"]);
    expect(stateAt(log, 6).blows.map((b) => b.target)).toEqual(["h1"]);
  });

  it("a single swing stays one line", () => {
    const log = [
      fight,
      at({
        kind: "action",
        round: 2,
        text: "Torv uses Power Strike on Rat.",
        actor: "h2",
        target: "r1",
      }),
      at({ kind: "hit", round: 2, text: "hits", actor: "h2", target: "r1" }),
      at({ kind: "killed", round: 2, text: "dies", actor: "h2", target: "r1" }),
    ];
    expect(stateAt(log, 4).blows).toHaveLength(1);
  });

  it("a slime's split-off keeps its own icon, old replays too (M9.29)", () => {
    const split = (sheet?: CombatEvent["sheet"]) =>
      at({
        kind: "summon",
        round: 1,
        text: "Little Slime A joins the fight.",
        actor: "r1",
        target: "s1",
        hp: { uid: "s1", hp: 10, max: 10 },
        name: "Little Slime A",
        ...(sheet ? { sheet } : {}),
      });
    const now = split({
      uid: "s1",
      name: "Little Slime A",
      hp: 10,
      max: 10,
      monsterId: "little-slime",
    });
    for (const e of [now, split()]) {
      const slime = stateAt([fight, e], 2).monsters?.find((m) => m.uid === "s1");
      expect(slime?.sheet?.monsterId).toBe("little-slime");
    }
  });
});

describe("encounter replay",()=>{
  const fight:ExpeditionEvent={kind:"fight",text:"A pack",floor:1,room:1,
    party:[{uid:"h",name:"Garth",hp:23,maxHp:23,mana:0,maxMana:0,condition:"ok"}],
    monsters:["a","b"].map(uid=>({uid,name:"Rat "+uid,hp:10,max:10}))};
  const line=(e:Partial<CombatEvent>):ExpeditionEvent=>({
    kind:"combat",floor:1,room:1,text:"",combat:{round:1,kind:"damage",text:"",...e}
  });
  it("keeps every target of the current spell and clears the move at the next round",()=>{
    const log=[fight,line({kind:"action",actor:"h",target:"a"}),line({actor:"h",target:"a"}),
      line({actor:"h",target:"b"}),line({kind:"round",round:2})];
    expect(stateAt(log,4).blows.map(b=>b.target)).toEqual(["a","b"]);
    expect(stateAt(log,5).blows).toEqual([]);
    expect(stateAt(log,2).blows.map(b=>b.target)).toEqual(["a"]);
  });
  it("shows the whole group as soon as the cast is declared, before damage resolves",()=>{
    const cast=line({kind:"action",actor:"h",target:"a",groupTargets:["a","b"]});
    const state=stateAt([fight,cast,line({actor:"h",target:"a",hp:{uid:"a",hp:1,max:10}})],2);
    expect(state.blows.map(b=>b.target)).toEqual(["a","b"]);
    expect(state.monsters?.[0]?.hp).toBe(10);
  });
  it("does not attribute uncredited damage to a previous attacker",()=>{
    expect(stateAt([fight,line({kind:"hit",actor:"a",target:"h"}),line({target:"b"})],3).blows).toEqual([]);
  });
  it("moves a spotted hero forward for this fight only",()=>{
    const log=[fight,line({kind:"status",actor:"a",target:"h",targetRow:"front"}),fight];
    expect(stateAt(log,2).party[0]?.row).toBe("front");
    expect(stateAt(log,3).party[0]?.row).toBeUndefined();
    expect(stateAt(log,1).party[0]?.row).toBeUndefined();
  });
  it("replaces an attack with a self heal and reflects the new HP",()=>{
    const state=stateAt([fight,line({kind:"hit",actor:"a",target:"h"}),
      line({kind:"heal",actor:"h",target:"h",hp:{uid:"h",hp:22,max:23}})],3);
    expect(state.blows.map(b=>b.target)).toEqual(["h"]);
    expect(state.party[0]?.hp).toBe(22);
  });
});
