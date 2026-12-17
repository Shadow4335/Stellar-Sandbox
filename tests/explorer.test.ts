import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync("index.html", "utf8");
const drawer = page.match(/<dialog id="explorer"[\s\S]*?<\/dialog>/)?.[0] ?? "";
const cards = [...drawer.matchAll(/<button[^>]*data-go="(\w+)"[^>]*>([\s\S]*?)<\/button>/g)];
const views = [...page.matchAll(/<main id="(\w+)"/g)].map((m) => m[1]);
const portal = (html: string) => html.match(/class="portal (\w+)"/)?.[1];

describe("the explorer drawer", () => {
  it("has a card for every view, in the order the views stand", () => {
    expect(views.length).toBeGreaterThanOrEqual(6);
    expect(cards.map((card) => card[1])).toEqual(views);
  });

  it("gives each card the art of its intro door, a name and a line", () => {
    for (const [, view, inside] of cards) {
      const door = page.match(new RegExp(`data-enter="${view}">([\\s\\S]*?)</button>`))![1];
      expect(portal(inside), view).toBe(portal(door));
      expect(inside, view).toMatch(/<b class="card-name">[^<]+<\/b>/);
      expect(inside, view).toMatch(/<span class="card-line">[^<]+<\/span>/);
    }
  });

  it("opens from a header button and replaces the tab bar", () => {
    expect(page).toMatch(/<button[^>]*id="explore"[^>]*aria-haspopup="dialog"/);
    expect(page).not.toContain('role="tab');
  });
});
