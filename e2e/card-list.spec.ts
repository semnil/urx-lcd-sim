// How the card's file list ends a name too long for its column: in `…`, the
// extension cut off with the rest, the name still centred down its row
// (SAVE/LOAD, confirmed on a URX44V). Whether `text-overflow` reaches the text
// and how the row centres it are the browser's to decide, so this runs in
// Chromium and in WebKit; the `webkit` project in playwright.config.ts names it.

import { expect, test } from "@playwright/test";
import { TOUR, button, lcd, reach } from "./tour";

const SHORT = "CARDLIST";
const LONG = "CARDLISTABCDEFGHIJKLMNOPQRSTUV";

test("a long name in SAVE/LOAD's list ends in an ellipsis, centred down its row", async ({ page }) => {
  await reach(page, TOUR.find((s) => s.id === "microsd.saveload")!);
  await button(page, "Save as", true).click();
  await lcd(page).locator(".title-field").focus();
  await page.keyboard.type(SHORT);
  await button(page, "OK", true).click();
  await button(page, "Edit", true).click();
  await lcd(page).getByRole("option", { name: `${SHORT}.urxf` }).click();
  await button(page, "Rename", true).click();
  await lcd(page).locator(".title-field").focus();
  for (let i = 0; i < SHORT.length; i++) await page.keyboard.press("Backspace");
  await page.keyboard.type(LONG);
  await button(page, "OK", true).click();

  const name = lcd(page).getByRole("option", { name: new RegExp(LONG) }).locator(".list-cell").nth(1);
  await expect(name).toHaveText(`${LONG}.urxf`);
  const drawn = await name.evaluate((cell) => {
    const style = getComputedStyle(cell);
    const range = document.createRange();
    range.selectNodeContents(cell);
    const text = range.getBoundingClientRect();
    const box = cell.getBoundingClientRect();
    return {
      // `text-overflow` takes effect on a block's own line, not on a flex item's.
      block: style.display === "block",
      ellipsis: style.textOverflow === "ellipsis" && style.overflow === "hidden",
      overflows: cell.scrollWidth > cell.clientWidth,
      // How far the middle of the line stands from the middle of the cell, in screen pixels per glass pixel.
      offCentre: Math.abs(text.top + text.height / 2 - (box.top + box.height / 2)) / (box.width / cell.offsetWidth),
    };
  });
  expect(drawn).toMatchObject({ block: true, ellipsis: true, overflows: true });
  expect(drawn.offCentre).toBeLessThanOrEqual(0.5);
});
