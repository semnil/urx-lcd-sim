// The submenu by real clicks: a swipe left from [<] opens it and a tap does not,
// [>] and a tap outside put it away, and [Copy] raises its message and lights
// [Paste] and [Compare] on every channel's screen of the same kind.

import { expect, test, type Page } from "@playwright/test";
import { TOUR, bank, block, button, lcd, reach, screenOf, tapInto } from "./tour";

const tab = (page: Page) => lcd(page).locator(".submenu-tab");
const menu = (page: Page) => lcd(page).getByRole("menu", { name: "Submenu" });
const item = (page: Page, name: string) => menu(page).getByRole("button", { name, exact: true });

async function swipeOpen(page: Page): Promise<void> {
  const box = (await tab(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 60, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(menu(page)).toBeVisible();
}

test("a swipe from [<] opens the submenu, a tap does not, and [>] or a tap outside puts it away", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.gate")!);
  await tab(page).click();
  await expect(menu(page)).toHaveCount(0);

  await swipeOpen(page);
  await lcd(page).getByRole("button", { name: "Close the submenu" }).click();
  await expect(menu(page)).toHaveCount(0);

  await swipeOpen(page);
  const glass = (await lcd(page).boundingBox())!;
  await page.mouse.click(glass.x + 40, glass.y + glass.height / 2);
  await expect(menu(page)).toHaveCount(0);
  await expect(tab(page)).toBeVisible();
});

// The closed [<] as p125-1 of the user guide draws it, pixel for pixel: the tab at x473..479 /
// y145..224, and its mark a chevron from x480 at y181 to its point at x475..476 on y185..186 and
// back to x480 at y190, its arms two pixels across.
test("the closed [<] stands where p125-1 draws it, its mark whole on the glass", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.gate")!);
  const box = await tab(page).evaluate((node) => {
    const glass = node.closest(".lcd")!.getBoundingClientRect();
    const k = glass.width / 480;
    const at = (r: DOMRect) => ({ x: (r.left - glass.left) / k, y: (r.top - glass.top) / k, right: (r.right - glass.left) / k, bottom: (r.bottom - glass.top) / k });
    const path = node.querySelector("path")!;
    return { tab: at(node.getBoundingClientRect()), mark: at(path.getBoundingClientRect()), stroke: getComputedStyle(path).strokeWidth };
  });
  expect(box.tab).toEqual({ x: 473, y: 145, right: 480, bottom: 225 });
  // The mark's line, without its stroke: the point at x475.5, the arms' ends past the glass's edge.
  expect(box.mark).toEqual({ x: 475.5, y: 180, right: 481.5, bottom: 192 });
  expect(box.stroke).toBe("1.5px");
});

test("[Copy] on GATE raises its message and lights [Paste] and [Compare] on every channel's GATE, not on COMP", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.gate")!);
  await swipeOpen(page);
  await expect(item(page, "Paste")).toHaveAttribute("aria-disabled", "true");
  await expect(item(page, "Compare")).toHaveAttribute("aria-disabled", "true");

  await item(page, "Copy").click();
  await expect(lcd(page).getByRole("status")).toHaveText("GATE Parameters Copied.");
  // The submenu stays open, its two buttons lit.
  await expect(item(page, "Paste")).not.toHaveAttribute("aria-disabled");
  await expect(item(page, "Compare")).not.toHaveAttribute("aria-disabled");
  // The message goes by itself.
  await expect(lcd(page).getByRole("status")).toHaveCount(0, { timeout: 4000 });

  await lcd(page).getByRole("button", { name: "Close the submenu" }).click();
  await button(page, "Next channel").click();
  await swipeOpen(page);
  await expect(item(page, "Paste")).not.toHaveAttribute("aria-disabled");
  await expect(item(page, "Compare")).not.toHaveAttribute("aria-disabled");
});

test("a copy from GATE leaves COMP's [Paste] and [Compare] dark", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.gate")!);
  await swipeOpen(page);
  await item(page, "Copy").click();
  await expect(item(page, "Paste")).not.toHaveAttribute("aria-disabled");

  await lcd(page).getByRole("button", { name: "Close the submenu" }).click();
  await tapInto(page, button(page, "Back"), "channel-view");
  await block(page, "COMP", "ch.comp");
  await swipeOpen(page);
  await expect(item(page, "Paste")).toHaveAttribute("aria-disabled", "true");
  await expect(item(page, "Compare")).toHaveAttribute("aria-disabled", "true");
});

test("a copy on SSMCS's first page lights [Paste] on its EQ page", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.ssmcs")!);
  await swipeOpen(page);
  await item(page, "Copy").click();
  await expect(lcd(page).getByRole("status")).toHaveText("SSMCS Parameters Copied.");
  await lcd(page).getByRole("button", { name: "Close the submenu" }).click();
  for (const id of ["ch.ssmcs.comp", "ch.ssmcs.sc", "ch.ssmcs.eq"]) await tapInto(page, button(page, "Next SSMCS screen"), id);
  await swipeOpen(page);
  await expect(item(page, "Paste")).not.toHaveAttribute("aria-disabled");
});

test("[CH Copy] on CH 1 names the channel and lights [CH Paste] on CH 2", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "channel-view")!);
  await swipeOpen(page);
  await expect(item(page, "CH Paste")).toHaveAttribute("aria-disabled", "true");
  await item(page, "CH Copy").click();
  await expect(lcd(page).getByRole("status")).toHaveText("CH 1 Parameters Copied.");
  await lcd(page).getByRole("button", { name: "Close the submenu" }).click();
  await button(page, "Next channel").click();
  await swipeOpen(page);
  await expect(item(page, "CH Paste")).not.toHaveAttribute("aria-disabled");
});

test("[Copy] on MIX 1's SEND FROM names the bus and lights [Paste] on MIX 2's", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.sendfrom")!);
  await swipeOpen(page);
  await expect(item(page, "Paste")).toHaveAttribute("aria-disabled", "true");
  await item(page, "Copy").click();
  await expect(lcd(page).getByRole("status")).toHaveText("MIX 1 Parameters Copied.");
  await lcd(page).getByRole("button", { name: "Close the submenu" }).click();
  // MIX 1 is a pair: the first step goes to its R side, the second to MIX 2.
  await button(page, "Next channel").click();
  await button(page, "Next channel").click();
  await swipeOpen(page);
  await expect(item(page, "Paste")).not.toHaveAttribute("aria-disabled");
});

test("[Paste] on CH 2's GATE takes CH 1's GATE whole, with no question first", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.gate")!);
  const readout = () => lcd(page).locator(".knob-cell-value").allTextContents();
  const ch1 = await readout();
  await swipeOpen(page);
  await item(page, "Copy").click();
  await lcd(page).getByRole("button", { name: "Close the submenu" }).click();
  await button(page, "Next channel").click();
  // CH 2's GATE starts where the factory set it, which is CH 1's too: move its
  // Threshold so the paste has something to carry.
  const cell = lcd(page).locator(".knob-cell").first();
  await cell.hover();
  await page.mouse.wheel(0, -500);
  await expect.poll(readout).not.toEqual(ch1);
  await swipeOpen(page);
  await item(page, "Paste").click();
  await expect(lcd(page).getByRole("status")).toHaveText("GATE Parameters Pasted.");
  await expect(menu(page)).toBeVisible();
  await expect.poll(readout).toEqual(ch1);
});

test("[Compare] swaps CH 2's GATE with the copy, and a second press puts both back", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.gate")!);
  const readout = () => lcd(page).locator(".knob-cell-value").allTextContents();
  const ch1 = await readout();
  await swipeOpen(page);
  await item(page, "Copy").click();
  await lcd(page).getByRole("button", { name: "Close the submenu" }).click();
  await button(page, "Next channel").click();
  await lcd(page).locator(".knob-cell").first().hover();
  await page.mouse.wheel(0, -500);
  await expect.poll(readout).not.toEqual(ch1);
  const ch2 = await readout();

  await swipeOpen(page);
  await item(page, "Compare").click();
  await expect(lcd(page).getByRole("status")).toHaveText("GATE Parameters Swapped with Copy Buffer.");
  await expect.poll(readout).toEqual(ch1);
  await item(page, "Compare").click();
  await expect.poll(readout).toEqual(ch2);
});

test("[Default] asks on a warning dialog, and its [OK] puts GATE back, closes the submenu and says so", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.gate")!);
  const readout = () => lcd(page).locator(".knob-cell-value").allTextContents();
  const factory = await readout();
  await lcd(page).locator(".knob-cell").first().hover();
  await page.mouse.wheel(0, -500);
  await expect.poll(readout).not.toEqual(factory);

  await swipeOpen(page);
  await item(page, "Default").click();
  const ask = page.locator(".dialog.is-caution");
  await expect(ask).toContainText("Return to default GATE Setting?");
  // The submenu goes as the question comes up, and stays gone after a [Cancel].
  await expect(menu(page)).toHaveCount(0);
  await ask.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(menu(page)).toHaveCount(0);
  await expect(lcd(page).getByRole("status")).toHaveCount(0);
  await expect.poll(readout).not.toEqual(factory);

  await swipeOpen(page);
  await item(page, "Default").click();
  await page.locator(".dialog.is-caution").getByRole("button", { name: "OK", exact: true }).click();
  await expect(lcd(page).getByRole("status")).toHaveText("GATE Parameters Initialized.");
  await expect(menu(page)).toHaveCount(0);
  await expect.poll(readout).toEqual(factory);
});

test("[Gain Flat] on EQ asks, and its [OK] sets the band gains to 0 dB", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.eq")!);
  const gain = lcd(page).locator(".knob-cell").filter({ hasText: /Gain$/ }).first();
  const value = () => gain.locator(".knob-cell-value").textContent();
  const flat = await value();
  await gain.hover();
  await page.mouse.wheel(0, -500);
  await expect.poll(value).not.toEqual(flat);

  await swipeOpen(page);
  await item(page, "Gain Flat").click();
  await expect(menu(page)).toHaveCount(0);
  const ask = page.locator(".dialog.is-caution");
  await expect(ask).toContainText("Reset EQ Gains?");
  await ask.getByRole("button", { name: "OK", exact: true }).click();
  await expect.poll(value).toEqual(flat);
});

test("[CH Paste] on CH 2 takes CH 1's strip and names the channel pasted to", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "channel-view")!);
  const readout = () => lcd(page).locator(".knob-cell-value").allTextContents();
  const ch1 = await readout();
  await swipeOpen(page);
  await item(page, "CH Copy").click();
  await lcd(page).getByRole("button", { name: "Close the submenu" }).click();
  await button(page, "Next channel").click();
  await lcd(page).locator(".knob-cell").first().hover();
  await page.mouse.wheel(0, -500);
  await expect.poll(readout).not.toEqual(ch1);
  await swipeOpen(page);
  await item(page, "CH Paste").click();
  await expect(lcd(page).getByRole("status")).toHaveText("CH 2 Parameter Pasted.");
  await expect.poll(readout).toEqual(ch1);
});

test("SEND FROM's [All Nominal] sets every send into the bus to 0 dB and says it is done", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.sendfrom")!);
  const readout = () => lcd(page).locator(".knob-cell-value").allTextContents();
  const before = await readout();
  await swipeOpen(page);
  await item(page, "All Nominal").click();
  await expect(lcd(page).getByRole("status")).toHaveText('"All Nominal" Completed.');
  await expect.poll(readout).not.toEqual(before);
  for (const v of await readout()) expect(v).toMatch(/^0(\.0+)?(dB)?$/);
});

test("[CH Copy Incoming Sends] on MIX 1 turns MIX 2's [CH Paste] into one that pastes the sends too", async ({ page }) => {
  await page.goto("./");
  await bank(page, "MIX, ST STREAMING");
  await tapInto(page, button(page, "MIX 1 settings"), "channel-view");
  await swipeOpen(page);
  await menu(page).getByRole("button", { name: "CH Copy Incoming Sends", exact: true }).click();
  await expect(lcd(page).getByRole("status")).toHaveText("MIX 1 Parameters Copied.");
  await lcd(page).getByRole("button", { name: "Close the submenu" }).click();
  // MIX 1 is a pair: the first step goes to its R side, the second to MIX 2.
  await button(page, "Next channel").click();
  await button(page, "Next channel").click();
  await swipeOpen(page);
  const paste = menu(page).getByRole("button", { name: "CH Paste Incoming Sends", exact: true });
  await expect(paste).not.toHaveAttribute("aria-disabled");
  await paste.click();
  await expect(lcd(page).getByRole("status")).toHaveText("MIX 2 Parameters Pasted.");
});

test("[CH Default] asks to put the channel back, by its name", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "channel-view")!);
  await swipeOpen(page);
  await item(page, "CH Default").click();
  await expect(menu(page)).toHaveCount(0);
  await expect(page.locator(".dialog.is-caution")).toContainText("Return to default CH 1 Setting?");
});

test("SEND FROM's [Paste] on MIX 2 gives it the sends copied from MIX 1", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.sendfrom")!);
  const readout = () => lcd(page).locator(".knob-cell-value").allTextContents();
  await swipeOpen(page);
  await item(page, "All Nominal").click();
  const mix1 = await readout();
  await item(page, "Copy").click();
  await expect(lcd(page).getByRole("status")).toHaveText("MIX 1 Parameters Copied.");
  await lcd(page).getByRole("button", { name: "Close the submenu" }).click();
  await button(page, "Next channel").click();
  await button(page, "Next channel").click();
  await expect.poll(readout).not.toEqual(mix1);
  await swipeOpen(page);
  await item(page, "Paste").click();
  await expect(lcd(page).getByRole("status")).toHaveText("MIX 2 Parameters Pasted.");
  await expect.poll(readout).toEqual(mix1);
});

test("the keyboard's ring stands over the submenu's buttons", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.gate")!);
  await tab(page).focus();
  await page.keyboard.press("Enter");
  await expect(menu(page)).toBeVisible();
  await item(page, "Copy").focus();
  await page.keyboard.press("Tab");
  const ring = lcd(page).locator(".focus-ring");
  await expect(ring).toBeVisible();
  // The ring takes no touch, so a probe at its place would pass through it: compare the stacking instead.
  const above = await page.evaluate(() => {
    const z = (sel: string) => Number(getComputedStyle(document.querySelector(sel)!).zIndex);
    return z(".lcd .focus-ring") > z(".lcd .submenu");
  });
  expect(above).toBe(true);
});

test("Enter on [<] opens the submenu onto its first button, and Escape puts it away onto [<], the screen staying", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.gate")!);
  await tab(page).focus();
  await page.keyboard.press("Enter");
  await expect(menu(page)).toBeVisible();
  await expect(item(page, "Copy")).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await expect(menu(page)).toHaveCount(0);
  expect(await screenOf(page)).toBe("ch.gate");
  await expect(tab(page)).toBeFocused();

  // Enter held down on [<] opens the submenu once it is let go, and presses nothing in it.
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await expect(menu(page)).toHaveCount(0);
  await page.keyboard.up("Enter");
  await expect(item(page, "Copy")).toBeFocused();
  await page.waitForTimeout(100);
  await expect(lcd(page).getByRole("status")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(tab(page)).toBeFocused();

  // [>] from the keys hands the focus back to [<] as well.
  await page.keyboard.press("Enter");
  await lcd(page).getByRole("button", { name: "Close the submenu" }).focus();
  await page.keyboard.press("Enter");
  await expect(menu(page)).toHaveCount(0);
  await expect(tab(page)).toBeFocused();
});

for (const answer of ["Escape", "Cancel", "OK"] as const) {
  test(`a question the submenu raises, answered from the keys with ${answer}, hands the focus to [<]`, async ({ page }) => {
    await reach(page, TOUR.find((s) => s.id === "ch.gate")!);
    await tab(page).focus();
    await page.keyboard.press("Enter");
    await item(page, "Default").focus();
    await page.keyboard.press("Enter");
    const ask = page.locator(".dialog.is-caution");
    await expect(ask).toBeVisible();
    if (answer === "Escape") await page.keyboard.press("Escape");
    else {
      await ask.getByRole("button", { name: answer, exact: true }).focus();
      await page.keyboard.press("Enter");
    }
    await expect(ask).toHaveCount(0);
    await expect(tab(page)).toBeFocused();
  });
}

test("EQ's [Gain Flat] question, taken back from the keys, hands the focus to [<]", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.eq")!);
  await tab(page).focus();
  await page.keyboard.press("Enter");
  await item(page, "Gain Flat").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".dialog.is-caution")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".dialog.is-caution")).toHaveCount(0);
  await expect(tab(page)).toBeFocused();
});

test("[<] takes a touch over 18 screen pixels in from the glass's edge, and a swipe from there opens the submenu", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "ch.gate")!);
  const reachOf = await tab(page).evaluate((node) => {
    const glass = node.closest(".lcd")!.getBoundingClientRect();
    const k = glass.width / 480;
    const r = node.getBoundingClientRect();
    const root = node.getRootNode() as Document | ShadowRoot;
    // Each screen pixel in from the glass's right edge, at the top, middle and foot of the tab.
    const hits = [];
    for (let px = 1; px <= 18; px++) {
      for (const y of [r.top + k / 2, (r.top + r.bottom) / 2, r.bottom - k / 2]) hits.push(root.elementFromPoint(glass.right - (px - 0.5) * k, y)?.closest(".submenu-tab") === node);
    }
    return { all: hits.every(Boolean), beyond: root.elementFromPoint(glass.right - 19.5 * k, (r.top + r.bottom) / 2)?.closest(".submenu-tab") === node, k };
  });
  expect(reachOf.all, "every point 18 screen pixels in").toBe(true);
  expect(reachOf.beyond, "the 19th is what lies under it").toBe(false);

  const glass = (await lcd(page).boundingBox())!;
  const box = (await tab(page).boundingBox())!;
  await page.mouse.move(glass.x + glass.width - 16 * reachOf.k, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(glass.x + glass.width - 60 * reachOf.k, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(menu(page)).toBeVisible();
});
