import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Changelog, milestones } from "./Changelog";
import { GAME_VERSION } from "../version";

it("opens the current milestone and keeps earlier notes readable offline", () => {
  const html = renderToStaticMarkup(createElement(Changelog));
  const [major, minor] = GAME_VERSION.split(".");
  const current = milestones[0]!.title!.split(" · ")[0]!;
  expect(current.split(".")[0]).toBe(major);
  expect(current.split(/[.–]/).at(-1)).toBe(minor);
  expect(html).toContain('<details open=""><summary>' + milestones[0]!.title);
  expect(html).toContain("<details><summary>M0");
  expect(html).not.toContain("github.com");
  for (const entry of milestones) {
    expect(entry.notes.length).toBeGreaterThan(0);
    expect(new Set(entry.notes).size).toBe(entry.notes.length);
  }
});
