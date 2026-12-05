// How the channel box at the top of a channel's screens, and a row's box on
// RECALL SAFE, draw a name too long for them (confirmed on a URX44V): the wide
// box draws every letter, starting right of the icon; the narrow box ends the
// name in `…` at its edge; RECALL SAFE's row shows four `W`s and `…`. Where a
// `safe` alignment and `text-overflow` take effect is the browser's to decide,
// so this runs in Chromium and in WebKit; the `webkit` project in
// playwright.config.ts names it.

import { expect, test, type Page } from "@playwright/test";
import { TOUR, bank, block, button, lcd, reach, tapInto } from "./tour";

const LONG = "WWWWWWWW";
const SHORT = "ch 1";

type Box = { left: number; right: number; top: number; bottom: number };

/** Name CH 1 `name` in CH SETTING's name field and come back to CH 1's screen. */
async function rename(page: Page, name: string): Promise<void> {
  await tapInto(page, lcd(page).locator(".ch-chip"), "ch.setting");
  const field = lcd(page).getByRole("textbox", { name: "Channel name" });
  await field.fill(name);
  await field.press("Enter");
  await tapInto(page, button(page, "Back", true), "channel-view");
  await expect(lcd(page).locator(".ch-chip-name")).toHaveText(name);
}

/** Where the box's parts stand, in glass pixels. */
async function measure(page: Page) {
  return lcd(page)
    .locator(".ch-chip")
    .first()
    .evaluate((chip) => {
      const line = chip.querySelector<HTMLElement>(".ch-chip-name")!;
      const glass = chip.closest(".lcd")!.getBoundingClientRect();
      const k = glass.width / 480;
      const at = (r: DOMRect): Box => ({ left: (r.left - glass.left) / k, right: (r.right - glass.left) / k, top: (r.top - glass.top) / k, bottom: (r.bottom - glass.top) / k });
      const range = document.createRange();
      range.selectNodeContents(line);
      return {
        chip: at(chip.getBoundingClientRect()),
        icon: at(chip.querySelector(".ch-chip-icon")!.getBoundingClientRect()),
        id: at(chip.querySelector(".ch-chip-id")!.getBoundingClientRect()),
        text: at(range.getBoundingClientRect()),
        line: at(line.getBoundingClientRect()),
        ellipsis: getComputedStyle(line).textOverflow === "ellipsis",
        cut: line.scrollWidth > line.clientWidth,
      };
    });
}

test("the wide box draws every letter of a long name, right of the icon", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "channel-view")!);
  await rename(page, SHORT);
  const short = await measure(page);
  await rename(page, LONG);
  const long = await measure(page);
  expect(long.ellipsis, "no `…` on the wide box").toBe(false);
  expect(long.text.left, "the name starts right of the icon").toBeGreaterThan(long.icon.right);
  expect(long.text.right, "and ends inside the box").toBeLessThanOrEqual(long.chip.right);
  // A long name moves neither the box, its icon nor the channel's number above it.
  expect([long.chip, long.icon, long.id]).toEqual([short.chip, short.icon, short.id]);
  // A name that fits still ends under the number, at the right of the lines.
  expect(Math.abs(short.text.right - short.id.right)).toBeLessThanOrEqual(1.5);
});

test("the narrow box ends a long name in `…` at its edge", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "channel-view")!);
  await rename(page, SHORT);
  await block(page, "COMP", "ch.comp");
  const short = await measure(page);
  await tapInto(page, button(page, "Back", true), "channel-view");
  await rename(page, LONG);
  await block(page, "COMP", "ch.comp");
  const long = await measure(page);
  expect([long.ellipsis, long.cut], "cut, and in `…`").toEqual([true, true]);
  // The line is held to the box's width and drawn 1 px right of its place
  // (`translate: 1px 0`), a column the box itself cuts off.
  expect(long.line.left).toBeGreaterThanOrEqual(long.chip.left);
  expect(long.line.right).toBeLessThanOrEqual(long.chip.right + 1);
  expect([long.chip, long.icon, long.id]).toEqual([short.chip, short.icon, short.id]);
});

test("the wide box keeps the channel's number on one line, the widest one too", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "channel-view")!);
  const ch1 = await measure(page);
  await tapInto(page, button(page, "HOME", true), "home");
  await bank(page, "MIX, ST STREAMING");
  await tapInto(page, button(page, "STREAMING settings"), "channel-view");
  for (const side of ["L", "R"]) {
    if (side === "R") await lcd(page).getByRole("button", { name: "Next channel" }).click();
    await expect(lcd(page).locator(".ch-chip-id")).toHaveText(`STREAMING ${side}`);
    // The channel view, then CH SETTING, whose box is as wide.
    for (const screen of ["channel-view", "ch.setting"]) {
      if (screen === "ch.setting") await tapInto(page, lcd(page).locator(".ch-chip"), "ch.setting");
      const box = await measure(page);
      expect([box.id.top, box.id.bottom, box.text.top], `STREAMING ${side} on ${screen}`).toEqual([ch1.id.top, ch1.id.bottom, ch1.text.top]);
      if (screen === "ch.setting") await tapInto(page, button(page, "Back", true), "channel-view");
    }
  }
});

test("RECALL SAFE's row ends a long name in `…` after four `W`s", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "channel-view")!);
  const read = async (name: string) => {
    await rename(page, name);
    await tapInto(page, button(page, "HOME", true), "home");
    await tapInto(page, button(page, "Initial Data"), "scene");
    await tapInto(page, button(page, "Recall Safe"), "scene.safe");
    const row = lcd(page).locator(".safe-row-name").first();
    await expect(row.locator(".safe-row-id")).toHaveText("CH 1");
    await expect(row.locator(".safe-row-user")).toHaveText(name);
    return row.evaluate((box) => {
      const line = box.querySelector<HTMLElement>(".safe-row-user")!;
      const glass = box.closest(".lcd")!.getBoundingClientRect();
      const k = glass.width / 480;
      const at = (r: DOMRect): Box => ({ left: (r.left - glass.left) / k, right: (r.right - glass.left) / k, top: (r.top - glass.top) / k, bottom: (r.bottom - glass.top) / k });
      const measured = {
        box: at(box.getBoundingClientRect()),
        id: at(box.querySelector(".safe-row-id")!.getBoundingClientRect()),
        line: at(line.getBoundingClientRect()),
        ellipsis: getComputedStyle(line).textOverflow === "ellipsis",
        cut: line.scrollWidth > line.clientWidth,
      };
      // How wide a string is, laid out as the line lays out its own text.
      const width = (s: string): number => {
        const probe = line.cloneNode() as HTMLElement;
        probe.style.maxWidth = "none";
        probe.style.position = "absolute";
        probe.textContent = s;
        box.append(probe);
        const w = probe.getBoundingClientRect().width / k;
        probe.remove();
        return w;
      };
      return { ...measured, widths: [width("WWWW…"), width("WWWWW…")] };
    });
  };
  const short = await read(SHORT);
  await tapInto(page, button(page, "HOME", true), "home");
  await tapInto(page, button(page, "CH 1 settings"), "channel-view");
  const long = await read(LONG);
  expect([long.ellipsis, long.cut], "cut, and in `…`").toEqual([true, true]);
  // CH 1 named eight `W`s showed as four and `…` on a URX44V's Input tab.
  const [four, five] = long.widths;
  const room = long.line.right - long.line.left;
  expect([four <= room, five <= room], `room for four \`W\`s and \`…\` (${four}), not five (${five}), in ${room}`).toEqual([true, false]);
  expect(long.line.left).toBeGreaterThanOrEqual(long.box.left);
  expect(long.line.right).toBeLessThanOrEqual(long.box.right);
  // A long name moves neither the box nor the channel's fixed name above it.
  expect([long.box, long.id]).toEqual([short.box, short.id]);
});
