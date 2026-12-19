import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { heroNames, library } from "../../content";
import { indexLibrary } from "../../sim/library";
import { autoStart, newTown } from "../../sim/town";
import { portraitFit, portraitLayers } from "./portraitFit";
import { BorrowedHair, faceOf, Portrait } from "./Portrait";

const ix = indexLibrary(library);
const heroes = autoStart(ix, newTown(ix, heroNames, 4)).roster;
it("shows the potion donor on the portrait and restores the ordinary portrait outside town",()=>{
  const [h,donor]=heroes;
  const render=()=>renderToStaticMarkup(createElement(Portrait,{hero:h!}));
  const before=render();
  const swapped=renderToStaticMarkup(createElement(BorrowedHair.Provider,{value:{[h!.id]:donor!}},
    createElement(Portrait,{hero:h!})));
  expect(swapped).toContain("has "+donor!.name+"’s hair");
  expect(render()).toBe(before);
});

describe("portraits (M8.06)", () => {
  it("fits every layer to each head and keeps full collars on the frame", () => {
    for (let head = 0; head < 8; head++) {
      for (const layer of ["hair", "beards", "extras", "injuries", "hats"] as const) {
        for (let i = 0; i < (layer === "hats" ? 16 : 8); i++) {
          const { x, width } = portraitFit(layer, i, head);
          expect(Math.abs(x + width / 2 - 48)).toBeLessThanOrEqual(4);
          if (layer === "hats" && i !== 14) {
            const pieces = portraitLayers({ head, hat: i }).filter(p => p.layer === "hats");
            const hem = portraitFit(layer, i, head, pieces[0]!.shoulders);
            expect(hem.y + hem.height).toBeGreaterThanOrEqual(96);
          }
        }
      }
    }
    expect(portraitFit("beards", 1, 5).width).toBeGreaterThan(96);
    expect(portraitFit("beards", 1, 4).width).toBeLessThan(96);
    expect(portraitFit("hats", 0, 1).y).toBeLessThan(portraitFit("hats", 0, 0).y);
  });

  it("places both moustaches below each nose and fits the goatee to the jaw", () => {
    const noseBottom = [51, 49, 53, 50, 51, 49, 52, 51];
    const jawHalfWidth = [21, 23, 21, 21, 18, 27, 19, 20];
    for (let h = 0; h < 8; h++) {
      expect(portraitFit("beards", 4, h).y + 43).toBe(noseBottom[h]! + 1);
      const { x, y, width, height } = portraitFit("beards", 5, h);
      expect(Math.round(y + 42 * height / 96)).toBe(noseBottom[h]! + 1);
      // A half-pixel boundary rounds in opposite directions on the two sides.
      expect(Math.abs(x + 30 * width / 96 - (48 - jawHalfWidth[h]!))).toBeLessThanOrEqual(0.5);
      expect(Math.abs(x + 66 * width / 96 - (48 + jawHalfWidth[h]!))).toBeLessThanOrEqual(0.5);
    }
  });

  it("seats each strap on the shoulder and ends each bruise at the chin", () => {
    const shoulders = [75, 73, 74, 77, 79, 72, 79, 77];
    const chins = [71, 71, 73, 71, 72, 74, 71, 72];
    for (let h = 0; h < 8; h++) {
      const strap = portraitFit("injuries", 4, h);
      expect(strap.y + 68 * strap.height / 96).toBeCloseTo(shoulders[h]!);
      expect(strap.y + 94 * strap.height / 96).toBeCloseTo(96);
      const bruise = portraitFit("injuries", 7, h);
      expect(bruise.y + 70 * bruise.height / 96).toBe(chins[h]);
      expect(bruise.x + 45 * bruise.width / 96).toBeLessThan(48);
    }
    expect(portraitFit("injuries", 7, 5).width).toBeGreaterThan(portraitFit("injuries", 7, 4).width);
  });

  it("fits the collar separately below the chin and behind facial hair", () => {
    for (const cell of [0, 1, 3, 9, 11, 12]) {
      for (let head = 0; head < 8; head++) {
        const pieces = portraitLayers({ head, hat: cell, beard: 5 });
        expect(pieces.map(p => p.shoulders ? "shoulders" : p.layer))
          .toEqual(["heads", "shoulders", "beards", "hats"]);
        const collar = portraitFit("hats", cell, head, true);
        const helmet = portraitFit("hats", cell, head);
        expect(collar.clipPath).toBeDefined();
        expect(collar.clipPath).not.toBe(helmet.clipPath);
        expect(collar.y).toBeGreaterThan(helmet.y);
        expect(collar.width).toBeGreaterThan(96);
      }
    }
    expect(portraitFit("hats", 15, 5).width).toBeGreaterThan(150);
    expect(portraitFit("beards", 5, 5).height).toBeGreaterThan(96);
  });

  it("keeps bruises under beards and wraps over hair, with no jewellery through helmets", () => {
    const layers = (injury: number, hat: number) =>
      portraitLayers({ head: 5, beard: 2, hair: 3, extra: 6, injury, hat }).map(p => p.layer);
    expect(layers(7, 1)).toEqual(["heads", "injuries", "hats", "beards", "hats"]);
    expect(layers(0, 14)).toEqual(["heads", "extras", "beards", "hair", "injuries", "hats"]);
  });

  it("are the same every time, and change with the hero", () => {
    const faces = heroes.map((h) => JSON.stringify(faceOf(h)));
    expect(heroes.map((h) => JSON.stringify(faceOf(h)))).toEqual(faces);
    expect(new Set(faces).size).toBeGreaterThan(1);
  });

  it("wear one of their class's hats, and porters a headband", () => {
    for (const h of heroes) {
      const cls = library.classes.find((c) => c.id === h.classId)!;
      if (cls.hats?.length) expect(cls.hats).toContain(faceOf(h).hat);
    }
    expect(faceOf({ ...heroes[0]!, porter: { watched: 0, xp: 0 } }).hat).toBe(14);
  });

  it("show an injury, and keep the face when the hero rises", () => {
    const h = heroes[0]!;
    expect(faceOf(h).injury).toBeUndefined();
    expect(faceOf({ ...h, injuries: [{ id: "broken-arm", days: 3 }] }).injury).toBeDefined();
    const risen = faceOf({ ...h, name: `${h.name}, Risen` }, true);
    expect(risen.risen).toBe(true);
    expect({ ...risen, risen: false }).toEqual(faceOf(h));
  });

  it("render as stacked layers", () => {
    const html = renderToStaticMarkup(createElement(Portrait, { hero: heroes[0]! }));
    expect(html).toContain("face-part");
    expect(html).toContain('data-layer="heads"');
    expect(html).toContain("data:image/png;base64,");
  });
});

describe("portrait frames (M8.08)", () => {
  it("frames a hero in their alignment's colour", () => {
    const good = ix.lib.alignments.find((a) => a.id === "good")!;
    const html = renderToStaticMarkup(
      createElement(Portrait, {
        hero: { id: "h1", name: "Bram", classId: "fighter", alignment: "good" },
      }),
    );
    expect(html).toContain(`border-color:${good.frame}`);
    expect(html).toContain("Bram&#x27;s portrait, Good");
  });

  it("every alignment has a frame colour", () => {
    for (const a of ix.lib.alignments) expect(a.frame).toMatch(/^#[0-9a-f]{6}$/i);
  });
});

describe("hair under headgear (M8.10)", () => {
  it("hoods and helms leave the hair off; circlets keep it", () => {
    const html = (classId: string, i: number) =>
      renderToStaticMarkup(
        createElement(Portrait, { hero: { id: `h${i}`, name: `Hero ${i}`, classId } }),
      );
    const withHair = (classId: string) =>
      Array.from({ length: 40 }, (_, i) => i).filter((i) => {
        const f = faceOf({ id: `h${i}`, name: `Hero ${i}`, classId });
        return f.hair !== undefined;
      });
    // Scouts always wear the hood (cell 6): never any hair.
    for (const i of withHair("scout")) expect(html("scout", i)).not.toContain('data-layer="hair"');
    // A porter's headband (cell 14) shows the hair.
    const porter = (i: number) =>
      renderToStaticMarkup(
        createElement(Portrait, {
          hero: {
            id: `h${i}`,
            name: `Hero ${i}`,
            classId: "fighter",
            porter: { watched: 0, xp: 0 },
          },
        }),
      );
    expect(withHair("fighter").some((i) => porter(i).includes('data-layer="hair"'))).toBe(true);
  });
});
