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

/**
 * The square controls whose rounded face lies on a layer under them but that still
 * paint a background, a border or a shadow of their own, which shows square round
 * the face (a button's own background is the browser's grey).
 */
const paintedUnderFace = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll(".lcd *")]
      .filter((n): n is HTMLElement => n instanceof HTMLElement)
      .filter((n) =>
        (["::before", "::after"] as const).some((pseudo) => {
          const face = getComputedStyle(n, pseudo);
          return face.content !== "none" && face.content !== "normal" && face.zIndex === "-1" && face.borderRadius.split(/\s+/).some((v) => parseFloat(v) > 0);
        }),
      )
      .filter((n) => {
        const own = getComputedStyle(n);
        const edges = ["Top", "Right", "Bottom", "Left"] as const;
        const border = edges.some((e) => parseFloat(own[`border${e}Width`]) > 0 && own[`border${e}Style`] !== "none" && own[`border${e}Color`] !== "rgba(0, 0, 0, 0)");
        return own.backgroundColor !== "rgba(0, 0, 0, 0)" || own.backgroundImage !== "none" || border || own.boxShadow !== "none";
      })
      .map((n) => `${n.tagName.toLowerCase()}.${[...n.classList].join(".")}`),
  );

/** Neither a rounded control a screen reader reaches nor a square one painting round its face. */
const check = async (page: Page): Promise<void> => {
  expect(await roundedControls(page), "rounded controls").toEqual([]);
  expect(await paintedUnderFace(page), "controls painting round the face under them").toEqual([]);
};

const go = (page: Page, id: string): Promise<void> => reach(page, TOUR.find((s) => s.id === id)!);

for (const stop of TOUR) {
  test(`${stop.id}: no control has rounded corners`, async ({ page }) => {
    await reach(page, stop);
    await check(page);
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
  await check(page);
  await menu.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(lcd(page).locator(".lcd-message")).toBeVisible();
  await check(page);

  await go(page, "setup.power");
  await button(page, "Enable", true).click();
  await expect(lcd(page).getByRole("button", { name: "Cancel" })).toBeVisible();
  await check(page);

  await go(page, "monitor.level");
  await button(page, "CUE", true).click();
  await expect(lcd(page).locator(".active-cue")).toBeVisible();
  await check(page);
});

test("RECALL SAFE's framed row, its Others page and a linked pair have no rounded controls", async ({ page }) => {
  await go(page, "ch.setting");
  await lcd(page).locator(".chs-name").focus();
  await check(page);
  await button(page, "Signal Type").click();
  await lcd(page).getByRole("option", { name: "STEREO", exact: true }).click();
  await tapInto(page, button(page, "HOME", true), "home");
  await check(page);
  await tapInto(page, button(page, "Initial Data"), "scene");
  await tapInto(page, button(page, "Recall Safe"), "scene.safe");
  await lcd(page).getByRole("button", { name: "C H 3", exact: true }).click();
  await expect(lcd(page).locator(".safe-row-name.is-selected")).toHaveCount(1);
  await check(page);
  await button(page, "Others", true).click();
  await lcd(page).getByRole("button", { name: "BUS TYPE MIX1", exact: true }).click();
  await check(page);
});

/** How a held control and the face under it are drawn while it is down. */
const held = (control: ReturnType<typeof lcd>): Promise<string[]> =>
  control.evaluate((n) => {
    const own = getComputedStyle(n);
    const face = getComputedStyle(n, "::before");
    return [own.borderRadius, own.boxShadow, own.clipPath.includes("round") ? "round" : "square", face.boxShadow, face.clipPath.includes("round") ? "round" : "square", (n as HTMLElement).style.getPropertyValue("--press")];
  });

test("a square control sinks the depth of the band its face draws, under a key and under a pointer", async ({ page }) => {
  await go(page, "setup.consoleLock");
  const tile = lcd(page).locator(".console-lock-tile");
  await tile.focus();
  await page.keyboard.down("Enter");
  await expect(tile).toHaveClass(/\bis-pressed-layer\b/);
  expect(await held(tile), "the control square, the face cut round its corners").toEqual(["0px", "none", "square", "none", "round", "3px"]);
  await page.keyboard.up("Enter");
  await expect(tile).not.toHaveClass(/\bis-pressed\b/);

  await go(page, "setup.power");
  await button(page, "Enable", true).click();
  const cancel = lcd(page).getByRole("button", { name: "Cancel" });
  const box = (await cancel.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(cancel).toHaveClass(/\bis-pressed-layer\b/);
  expect(await held(cancel)).toEqual(["0px", "none", "square", "none", "round", "3px"]);
  // Let go away from it, so the dialog stays unanswered.
  await page.mouse.move(box.x - 200, box.y + box.height / 2, { steps: 3 });
  await page.mouse.up();
  await expect(cancel).not.toHaveClass(/\bis-pressed\b/);
});
