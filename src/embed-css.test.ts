import { describe, expect, it } from "vitest";
import tokensCss from "./style/tokens.css?raw";
import lcdCss from "./style/lcd.css?raw";
import { embedStylesheet } from "./embed-css";

describe("the embedded stylesheet", () => {
  it("puts every style rule in the shadow tree, :root reading as the glass's root", () => {
    const { page, shadow } = embedStylesheet(":root { --text: #fff; }\n.btn { color: var(--text); }\n:root:not(.is-turning) .btn:hover { color: red; }", "glass");
    expect(page.trim()).toBe("");
    expect(shadow).toContain(".glass { --text: #fff; }");
    expect(shadow).toContain(".btn { color: var(--text); }");
    expect(shadow).toContain(".glass:not(.is-turning) .btn:hover");
    expect(shadow).not.toMatch(/:root(?![\w-])/);
  });

  it("starts the glass's root from the initial values, ahead of the rules that set its own", () => {
    const { shadow } = embedStylesheet(":root { color: white; }", "glass");
    const reset = shadow.indexOf(".glass { all: initial; display: block; }");
    expect(reset).toBe(0);
    expect(shadow.indexOf(".glass { color: white; }")).toBeGreaterThan(reset);
  });

  it("keeps a rule nested in @media and a @keyframes in the shadow tree", () => {
    const { page, shadow } = embedStylesheet("@media (prefers-reduced-motion: reduce) { .meter { transition: none; } }\n@keyframes spin { to { rotate: 1turn; } }", "glass");
    expect(shadow).toContain("@media (prefers-reduced-motion: reduce) { .meter { transition: none; } }");
    expect(shadow).toContain("@keyframes spin");
    expect(page.trim()).toBe("");
  });

  it("puts @font-face and @property on the page, a font file loading from the URL given for it", () => {
    const { page, shadow } = embedStylesheet(
      [
        '@font-face { font-family: "Plex"; src: url("/fonts/Plex-Regular.ttf") format("truetype"); }',
        "@property --turn { syntax: '<angle>'; inherits: false; initial-value: 0deg; }",
        ".spinner { color: red; }",
      ].join("\n"),
      "glass",
      { "Plex-Regular.ttf": "blob:plex" },
    );
    expect(page).toContain('src: url("blob:plex") format("truetype")');
    expect(page).toContain("@property --turn");
    expect(page).not.toContain(".spinner");
    expect(shadow).not.toContain("@font-face");
    expect(shadow).not.toContain("@property");
  });

  it("loads a font file no URL is given for from /fonts/", () => {
    const { page } = embedStylesheet('@font-face { src: url("/fonts/Other.ttf"); }', "glass", { "Plex.ttf": "x" });
    expect(page).toContain('url("/fonts/Other.ttf")');
  });

  it.each([
    ["a quote", 'x.ttf"); } body { background: url("https://attacker.example/leak'],
    ["a backslash", "x.ttf\\22 ); } body { color: red"],
    ["a line feed", "x.ttf\n} body { color: red"],
    ["a carriage return", "x.ttf\r} body { color: red"],
    ["a form feed", "x.ttf\f} body { color: red"],
  ])("refuses a font URL holding %s, which would end url(\"…\") and add rules to the page", (_what, url) => {
    expect(() => embedStylesheet('@font-face { src: url("/fonts/Plex.ttf"); }', "glass", { "Plex.ttf": url })).toThrow(
      /The URL given for the font file Plex\.ttf holds a quote, a backslash or a line break/,
    );
  });

  it("writes a font URL holding none of those as it is given", () => {
    const url = "https://cdn.example/fonts/Plex.ttf?v=1&x=%22#a'b";
    const { page } = embedStylesheet('@font-face { src: url("/fonts/Plex.ttf"); }', "glass", { "Plex.ttf": url });
    expect(page).toContain(`url("${url}")`);
  });

  it("ends a top-level statement at its semicolon, not at one inside its string, and drops a comment left open at the end", () => {
    const { page, shadow } = embedStylesheet('@import "a\\";b.css"; @font-face { font-family: "Plex"; } /* open', "glass");
    expect(shadow).toContain('@import "a\\";b.css";');
    expect(shadow, "the block after the statement is a block of its own").not.toContain("@font-face");
    expect(page).toContain('@font-face { font-family: "Plex"; }');
    expect(page).not.toContain("@import");
    expect(`${page}${shadow}`).not.toContain("open");
  });

  it("drops comments, a brace inside one included", () => {
    const { shadow } = embedStylesheet("/* { not a rule */\n.a { color: red; /* } */ }\n", "glass");
    expect(shadow).not.toContain("not a rule");
    expect(shadow).toContain(".a { color: red;");
  });

  it("leaves no :root in the simulator's own sheets and nothing but fonts and properties on the page", () => {
    const { page, shadow } = embedStylesheet(`${tokensCss}\n${lcdCss}`, "embed-glass");
    expect(shadow).not.toMatch(/:root(?![\w-])/);
    expect(page.replace(/@(font-face|property)[^{]*\{[^{}]*\}/g, "").trim()).toBe("");
  });
});
