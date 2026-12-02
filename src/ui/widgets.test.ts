import { describe, expect, it } from "vitest";
import { scrollbar } from "./widgets";

describe("the wheel on a list with a scroll bar", () => {
  /** A list of 20 rows 20 px high, 100 px of it in view, with its bar. */
  function list(): { target: HTMLElement; row: HTMLElement; top: () => number } {
    const target = document.createElement("div");
    const row = document.createElement("div");
    target.appendChild(row);
    let scrolled = 0;
    Object.defineProperty(target, "scrollHeight", { value: 400, configurable: true });
    Object.defineProperty(target, "clientHeight", { value: 100, configurable: true });
    Object.defineProperty(target, "scrollTop", {
      configurable: true,
      get: () => scrolled,
      set: (v: number) => {
        scrolled = Math.max(0, Math.min(300, v));
      },
    });
    scrollbar(target, 100, 20);
    return { target, row, top: () => scrolled };
  }
  const wheel = (node: HTMLElement, init: WheelEventInit): boolean =>
    node.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, ...init }));

  it("steps a row a line, the list's height a page, and a pixel a pixel, taking the wheel from the page", () => {
    const { target, top } = list();
    expect(wheel(target, { deltaY: 2, deltaMode: WheelEvent.DOM_DELTA_LINE }), "taken").toBe(false);
    expect(top(), "two lines are two rows").toBe(40);
    wheel(target, { deltaY: 1, deltaMode: WheelEvent.DOM_DELTA_PAGE });
    expect(top(), "a page is the list's height").toBe(140);
    wheel(target, { deltaY: -30, deltaMode: WheelEvent.DOM_DELTA_PIXEL });
    expect(top()).toBe(110);
  });

  it("leaves the wheel to the page at the list's end, held with Ctrl, standing still or taken already", () => {
    const { target, row, top } = list();
    target.scrollTop = 300;
    expect(wheel(target, { deltaY: 10 }), "at the end").toBe(true);
    target.scrollTop = 100;
    expect(wheel(target, { deltaY: 10, ctrlKey: true }), "with Ctrl, the page zooms").toBe(true);
    // Without the check for a deltaY of 0, a sideways turn still leaves the wheel to the page: it steps the list by 0.
    expect(wheel(target, { deltaY: 0, deltaX: 10 }), "a wheel turned sideways").toBe(true);
    row.addEventListener("wheel", (ev) => ev.preventDefault());
    expect(wheel(row, { deltaY: 10 }), "taken by a control inside it").toBe(false);
    expect(top(), "and the list stays where it was").toBe(100);
  });
});
