// What the browser refuses under the page's Content-Security-Policy.

import type { Page } from "@playwright/test";

/** Starts keeping, from the next page `page` opens, each load or inline style the policy refuses there. */
export async function keepRefusals(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const kept: string[] = [];
    (window as unknown as { __refused: string[] }).__refused = kept;
    document.addEventListener("securitypolicyviolation", (ev) => kept.push(`${ev.effectiveDirective} ${ev.blockedURI}`));
  });
}

/** Each refusal kept on the page `page` stands on since it opened. */
export const refusals = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __refused: string[] }).__refused);
