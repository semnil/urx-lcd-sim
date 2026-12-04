// Every screen, reached by touches alone, hands a screen reader no mark in its printed form:
// each name and description on the glass carries "CH", an a/b pair, a slash, the middle dot
// and the polarity mark in their readings (src/ui/spoken.ts). A name is read as the browser
// works it out, from a label or from the words a control holds, and no two controls of one
// role on a screen carry the same name in the same group.

import { expect, test } from "@playwright/test";
import { holdsMark } from "../src/ui/spoken";
import { TOUR, reach } from "./tour";

/** Each role and name the accessibility tree of the glass holds, with the names of the groups and rows around it. */
function namesIn(snapshot: string): { role: string; name: string; within: string }[] {
  const out: { role: string; name: string; within: string }[] = [];
  const around: { indent: number; name: string }[] = [];
  for (const line of snapshot.split("\n")) {
    const m = /^(\s*)- ([a-z]+)(?: "((?:[^"\\]|\\.)*)")?/.exec(line);
    if (!m) continue;
    const indent = (m[1] ?? "").length;
    while (around.length && (around.at(-1)?.indent ?? 0) >= indent) around.pop();
    const role = m[2] ?? "";
    const name = (m[3] ?? "").replace(/\\(.)/g, "$1");
    if (name) out.push({ role, name, within: around.map((a) => a.name).join(" > ") });
    if (["group", "row", "toolbar", "menu", "dialog", "tablist", "list", "listbox", "radiogroup"].includes(role)) around.push({ indent, name: `${role} ${name}` });
  }
  return out;
}

for (const stop of TOUR) {
  test(`${stop.id}: no name read in its printed form, and no two alike`, async ({ page }) => {
    await reach(page, stop);
    const read = await page.evaluate(() => {
      const out: string[] = [];
      for (const e of document.querySelectorAll<HTMLElement>(".lcd [aria-label], .lcd [aria-description]")) {
        if (e.closest("[aria-hidden='true']") || !e.checkVisibility({ visibilityProperty: true })) continue;
        for (const attr of ["aria-label", "aria-description"]) {
          const value = e.getAttribute(attr);
          if (value) out.push(`${e.className || e.tagName} ${attr}: ${value}`);
        }
      }
      return out;
    });
    if (stop.id === "home") expect(read.length, "HOME names its strips, so the reading reaches the names").toBeGreaterThan(0);
    expect(read.filter((line) => holdsMark(line.slice(line.indexOf(": ") + 2)))).toEqual([]);

    const names = namesIn(await page.locator(".lcd[data-screen]:not([inert])").ariaSnapshot());
    expect.soft(names.filter((n) => holdsMark(n.name)).map((n) => `${n.role} "${n.name}"`), "names the browser works out").toEqual([]);
    const seen = new Map<string, number>();
    for (const n of names) {
      if (!["button", "slider", "spinbutton", "checkbox", "switch", "tab", "menuitem", "option", "combobox"].includes(n.role)) continue;
      const key = `${n.within} | ${n.role} "${n.name}"`;
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    expect.soft([...seen].filter(([, count]) => count > 1).map(([key, count]) => `${key} x${count}`), "controls of one role and name in one group").toEqual([]);
  });
}
