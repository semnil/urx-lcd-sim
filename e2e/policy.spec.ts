// The guards the built page leaves to the browser: the Content-Security-Policy it
// carries, and nothing drawn inside another page's frame.

import { expect, test } from "@playwright/test";
import { CONTENT_SECURITY_POLICY } from "../vite.config";
import { keepRefusals, refusals } from "./policy";
import { TOUR, reach } from "./tour";

test("the built page carries its policy and loads everything it draws with under it", async ({ page }) => {
  await keepRefusals(page);
  await reach(page, TOUR.find((s) => s.id === "home")!);
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute("content", CONTENT_SECURITY_POLICY);
  expect(await page.evaluate(async () => (await document.fonts.ready, [...document.fonts].map((f) => f.status)))).not.toContain("error");
  expect(await refusals(page)).toEqual([]);
  // The policy is in force: a style written into the page as a `<style>` is refused.
  await page.evaluate(() => document.head.append(Object.assign(document.createElement("style"), { textContent: "body { color: red; }" })));
  await expect.poll(() => refusals(page)).toEqual(["style-src-elem inline"]);
});

test("draws nothing inside another page's frame", async ({ page, baseURL }) => {
  // The page draws once the browser has read what it keeps, after its load event: how long that takes
  // standing alone sets how long the framed page is watched for.
  const start = Date.now();
  await page.goto("./");
  await expect(page.locator(".lcd[data-screen]")).toBeVisible();
  const drawn = Date.now() - start;
  await page.setContent(`<iframe src="${baseURL}" width="800" height="600"></iframe>`);
  const frame = (await (await page.locator("iframe").elementHandle())!.contentFrame())!;
  await frame.waitForLoadState("load");
  await page.waitForTimeout(Math.max(1_000, 5 * drawn));
  expect(await frame.evaluate(() => [window.parent !== window, document.getElementById("app")?.childElementCount])).toEqual([true, 0]);
});
