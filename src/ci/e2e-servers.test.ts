// @vitest-environment node
import { describe, expect, it } from "vitest";
import config from "../../playwright.config";

// `pnpm test:e2e` starts its own servers beside whatever dev server the checkout already runs (AGENTS.md, port 5188).

describe("the servers pnpm test:e2e starts", () => {
  const commands = [config.webServer ?? []].flat().map((server) => server.command);

  it("include a dev server", () => {
    expect(commands.some((command) => /\bvite --port\b/.test(command))).toBe(true);
  });

  it.each(commands.filter((command) => /\bvite --port\b/.test(command)))("start the dev server `%s` past Vite's lock on a second dev server", (command) => {
    expect(command.split(/\s+/)).toContain("--bypass-lock");
  });
});
