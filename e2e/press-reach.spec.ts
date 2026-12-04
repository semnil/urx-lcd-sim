// A sunk control's face slides down out of the box it had at rest, and a mouse
// let go anywhere in that box lands on it: the strip the face left at the top
// included, the press held as long as a person holds a click, and the slide
// instant where the browser asks for less motion. Let go outside the box, it
// does nothing, in every engine.

import { expect, test, type Locator, type Page } from "@playwright/test";

/** HOME's [ON] on CH 2. */
const on = (page: Page): Locator => page.locator(".lcd .strip").nth(1).getByRole("button", { name: "ON", exact: true });

/** Press the mouse at `dy` CSS pixels below the top of `node` for 150 ms, then let go at `to`, or where it went down. */
async function hold(page: Page, node: Locator, dy: number, to?: (box: { x: number; y: number; width: number; height: number }) => { x: number; y: number }): Promise<void> {
  const box = (await node.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + dy);
  await page.mouse.down();
  await page.waitForTimeout(150);
  if (to) {
    const end = to(box);
    await page.mouse.move(end.x, end.y, { steps: 5 });
  }
  await page.mouse.up();
}

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test.describe(`with ${reducedMotion} motion`, () => {
    test.use({ reducedMotion });

    for (const dy of [2, 5]) {
      test(`a press held ${dy}px below a control's top and let go there switches it`, async ({ page }) => {
        await page.goto("./");
        await expect(on(page)).toHaveAttribute("aria-pressed", "true");
        await hold(page, on(page), dy);
        await expect(on(page)).toHaveAttribute("aria-pressed", "false");
      });
    }

    test("a press near a control's top let go below it, or beside it, does nothing", async ({ page }) => {
      await page.goto("./");
      await hold(page, on(page), 2, (box) => ({ x: box.x + box.width / 2, y: box.y + box.height + 60 }));
      await page.waitForTimeout(100);
      await expect(on(page), "let go below").toHaveAttribute("aria-pressed", "true");
      await hold(page, on(page), 2, (box) => ({ x: box.x + box.width * 1.5 + 20, y: box.y + 20 }));
      await page.waitForTimeout(100);
      await expect(on(page), "let go beside").toHaveAttribute("aria-pressed", "true");
    });

    test("a press near a control's top taken out of it and back, then let go there, switches it", async ({ page }) => {
      await page.goto("./");
      const box = (await on(page).boundingBox())!;
      const x = box.x + box.width / 2;
      await page.mouse.move(x, box.y + 2);
      await page.mouse.down();
      await page.waitForTimeout(150);
      await page.mouse.move(x, box.y + box.height + 60, { steps: 5 });
      await page.mouse.move(x, box.y + 2, { steps: 5 });
      await page.mouse.up();
      await expect(on(page)).toHaveAttribute("aria-pressed", "false");
    });
  });
}
