import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

export const root = realpathSync(fileURLToPath(new URL(".", import.meta.url)));

function git(dir: string, ...args: string[]): string {
  return execFileSync("git", ["-C", dir, ...args], {
    encoding: "utf8",
    env: { ...process.env, LC_ALL: "C", LANG: "C" },
  }).trim();
}

/**
 * The commit a checkout of urx-lcd-sim is at, shortened: what SETUP → Version shows as APP Version
 * (`__URX_LCD_SIM_COMMIT__`). Refuses a directory that is not the top of its own work tree, since git
 * run there would answer about whatever repository holds it.
 */
export function buildCommit(dir: string): string {
  const top = git(dir, "rev-parse", "--show-toplevel");
  // Compared by the native real path, which spells a Windows 8.3 short name (RUNNER~1) out in full
  // as git does.
  if (realpathSync.native(top) !== realpathSync.native(dir)) {
    throw new Error(`${dir} is not a git work tree of its own (git answers for ${top}), so its commit cannot be read`);
  }
  return git(dir, "rev-parse", "--short=7", "HEAD");
}

/**
 * The Content-Security-Policy the built page carries: scripts, stylesheets, fonts and images from the
 * page's own origin, and nothing for plug-ins, `<base>` or form submissions. Only the build carries it:
 * the dev server writes each stylesheet into the page as a `<style>`, which this policy refuses.
 */
export const CONTENT_SECURITY_POLICY = "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

/** Puts CONTENT_SECURITY_POLICY at the head of the built index.html, ahead of everything it loads. */
const contentSecurityPolicy = (): Plugin => ({
  name: "urx-lcd-sim:content-security-policy",
  apply: "build",
  transformIndexHtml: () => [
    { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CONTENT_SECURITY_POLICY }, injectTo: "head-prepend" },
  ],
});

// base is "./" so a build can be served from a subpath (GitHub Pages project
// site) as well as from a file:// preview.
export default defineConfig({
  base: "./",
  build: { target: "es2022", outDir: "dist" },
  define: { __URX_LCD_SIM_COMMIT__: JSON.stringify(buildCommit(root)) },
  plugins: [contentSecurityPolicy()],
});
