// WebKit hands VoiceOver the outline of a control with rounded corners and draws
// it without the glass's scale, so VoiceOver's frame came out smaller than the
// control and off it. Every element a screen reader reaches inside the glass keeps
// square corners; its rounded face is a layer under it (lcd.css, "Square controls").

import { expect, test, type Page } from "@playwright/test";
import { TOUR, button, lcd, reach, tapInto } from "./tour";

/** The elements a screen reader reaches inside the glass that are drawn with a rounded outline. */
const roundedControls = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll(".lcd *")]
      .filter((n): n is HTMLElement => n instanceof HTMLElement)
      .filter((n) => {
        const reached =
          n.hasAttribute("role") ||
          n.hasAttribute("aria-label") ||
          n.hasAttribute("tabindex") ||
          ["BUTTON", "INPUT", "SELECT", "TEXTAREA", "A"].includes(n.tagName);
        if (!reached || n.closest("[aria-hidden='true'], [inert]") || n.getClientRects().length === 0) return false;
        const style = getComputedStyle(n);
        const rounded = style.borderRadius.split(/\s+/).some((v) => parseFloat(v) > 0);
        return rounded || (style.clipPath !== "none" && style.clipPath.includes("round"));
      })
      .map((n) => `${n.tagName.toLowerCase()}.${[...n.classList].join(".")} ${getComputedStyle(n).borderRadius}`),
  );

const go = (page: Page, id: string): Promise<void> => reach(page, TOUR.find((s) => s.id === id)!);

for (const stop of TOUR) {
  test(`${stop.id}: no control has rounded corners`, async ({ page }) => {
    await reach(page, stop);
    expect(await roundedControls(page)).toEqual([]);
  });
}

test("the open submenu, its message, a dialog and Active CUE have no rounded controls", async ({ page }) => {
  await go(page, "ch.gate");
  const tab = lcd(page).locator(".submenu-tab");
  const box = (await tab.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 60, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  const menu = lcd(page).getByRole("menu", { name: "Submenu" });
  await expect(menu).toBeVisible();
  expect(await roundedControls(page)).toEqual([]);
  await menu.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(lcd(page).locator(".lcd-message")).toBeVisible();
  expect(await roundedControls(page)).toEqual([]);

  await go(page, "setup.power");
  await button(page, "Enable", true).click();
  await expect(lcd(page).getByRole("button", { name: "Cancel" })).toBeVisible();
  expect(await roundedControls(page)).toEqual([]);

  await go(page, "monitor.level");
  await button(page, "CUE", true).click();
  await expect(lcd(page).locator(".active-cue")).toBeVisible();
  expect(await roundedControls(page)).toEqual([]);
});

test("RECALL SAFE's framed row, its Others page and a linked pair have no rounded controls", async ({ page }) => {
  await go(page, "ch.setting");
  await lcd(page).locator(".chs-name").focus();
  expect(await roundedControls(page)).toEqual([]);
  await button(page, "Signal Type").click();
  await lcd(page).getByRole("option", { name: "STEREO", exact: true }).click();
  await tapInto(page, button(page, "HOME", true), "home");
  expect(await roundedControls(page)).toEqual([]);
  await tapInto(page, button(page, "Initial Data"), "scene");
  await tapInto(page, button(page, "Recall Safe"), "scene.safe");
  await lcd(page).getByRole("button", { name: "C H 3", exact: true }).click();
  await expect(lcd(page).locator(".safe-row-name.is-selected")).toHaveCount(1);
  expect(await roundedControls(page)).toEqual([]);
  await button(page, "Others", true).click();
  await lcd(page).getByRole("button", { name: "BUS TYPE MIX1", exact: true }).click();
  expect(await roundedControls(page)).toEqual([]);
});
