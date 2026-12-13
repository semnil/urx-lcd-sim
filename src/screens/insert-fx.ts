// The sheet an effect-name button drops, and what decides which of the effects on
// it a channel can take (user guide, "INS FX screen" and the Appendix's effect
// list): the sampling frequency the unit is running at, whether the channel is
// carrying one stereo signal, and whether another channel is already running an
// effect of the same kind.

import type { AppContext } from "../app/context";
import type { EffectOption } from "../model/effects";
import { INPUT_INSERT_EFFECTS, NO_EFFECT, OUTPUT_INSERT_EFFECTS, effectParams } from "../model/effects";
import type { Strip } from "../model/types";
import { allStrips, carriesInsert } from "../model/types";
import { markShut, writing } from "../ui/dom";
import { pickerGrid, pickerSheet, toggle } from "../ui/widgets";
import { activeIn } from "../ui/active";
import { insertBase } from "./signal-flow";
import { carriesStereo } from "./stereo-link";

export { NO_EFFECT, carriesInsert };

/** The effects offered on a strip that carries an insert. */
function insertEffects(strip: Strip): readonly EffectOption[] {
  return strip.side === "output" ? OUTPUT_INSERT_EFFECTS : INPUT_INSERT_EFFECTS;
}

export { insertBase };

/** What is holding each kind of effect the unit runs one of at a time. */
function holders(ctx: AppContext): Map<string, string> {
  const held = new Map<string, string>();
  for (const s of allStrips(ctx.model)) {
    if (!carriesInsert(s)) continue;
    const base = insertBase(ctx, s);
    const name = ctx.store.str(`${base}.effect`, NO_EFFECT);
    const holder = insertEffects(s).find((o) => o.name === name)?.holder;
    if (holder && !held.has(holder)) held.set(holder, base);
  }
  return held;
}

/** An entry of the effect menu, and whether this channel can take it. */
export interface EffectChoice {
  name: string;
  enabled: boolean;
}

/**
 * The effects a strip is offered, and which of them it can take. An effect that
 * cannot be taken is drawn on the sheet and does nothing when touched.
 * A stereo pair keeps mono-only entries disabled in PAN and BAL.
 */
export function insertFxOptions(ctx: AppContext, strip: Strip): EffectChoice[] {
  const rate = ctx.store.num("setup.samplingFrequency", 48000);
  const stereo = carriesStereo(ctx, strip);
  const held = holders(ctx);
  const mine = insertBase(ctx, strip);
  return insertEffects(strip).map((o) => {
    const by = o.holder === undefined ? undefined : held.get(o.holder);
    const elsewhere = by !== undefined && by !== mine;
    return {
      name: o.name,
      enabled: (o.maxRate === undefined || rate <= o.maxRate) && !(o.monoOnly && stereo) && !elsewhere,
    };
  });
}

/** Every value taking `name` writes: the effect, its switch where it has one, and, where `seed`, each value the effect holds. */
export function effectWrites(base: string, namePath: string, onPath: string, name: string, seed = true): string[] {
  return [namePath, ...(onPath ? [onPath] : []), ...(seed ? effectParams(name).map((p) => `${base}.${p.key}`) : [])];
}

/** Every value the effect holds, back at what the unit comes up at. */
function seedEffect(ctx: AppContext, base: string, name: string): void {
  for (const p of effectParams(name)) {
    void ctx.store.set(`${base}.${p.key}`, p.fallback);
  }
}

/**
 * Take an effect on a channel. The unit switches the block on as it takes one and
 * fills the effect with its own settings, so selecting the same effect again
 * puts those settings back. The effect, the switch and the settings are one
 * operation of the store.
 */
export function takeEffect(ctx: AppContext, base: string, namePath: string, onPath: string, name: string, seed = true): void {
  ctx.store.operation(() => {
    void ctx.store.set(namePath, name);
    if (onPath) void ctx.store.set(onPath, name !== NO_EFFECT);
    if (seed) seedEffect(ctx, base, name);
  });
}

/** Every value taking the insert `name` on `strip` writes. */
export function insertWrites(ctx: AppContext, strip: Strip, name: string): string[] {
  const base = insertBase(ctx, strip);
  return effectWrites(base, `${base}.effect`, `${base}.on`, name, ctx.insertValuesFromPage !== true);
}

/**
 * Take an insert on a channel, which is the pair's where the pair is linked. Where the page the glass
 * is embedded in gives an insert's values, the effect and its switch are written and the values are
 * left to what the page answers.
 */
export function takeInsert(ctx: AppContext, strip: Strip, name: string): void {
  const base = insertBase(ctx, strip);
  takeEffect(ctx, base, `${base}.effect`, `${base}.on`, name, ctx.insertValuesFromPage !== true);
}

/**
 * Drop every insert the unit can no longer run. Raising the sampling frequency
 * past an effect's ceiling takes the effect off the channel, and lowering it
 * again leaves the channel with none.
 */
export function dropInsertsOverRate(ctx: AppContext, rate: number): void {
  for (const s of allStrips(ctx.model)) {
    if (!carriesInsert(s)) continue;
    const base = insertBase(ctx, s);
    const name = ctx.store.str(`${base}.effect`, NO_EFFECT);
    const option = insertEffects(s).find((o) => o.name === name);
    if (option?.maxRate === undefined || rate <= option.maxRate) continue;
    void ctx.store.set(`${base}.effect`, NO_EFFECT);
    void ctx.store.set(`${base}.on`, false);
  }
}

/** The band across the top of the list the effect-name button drops, the same on every channel. */
export const EFFECT_SHEET_TITLE = "EFFECT TYPE";

export function effectSheet(
  ctx: AppContext,
  spec: {
    /** The effect being run, read as the sheet is drawn. */
    current: () => string;
    /** What the sheet offers, read as it is drawn. */
    choices: () => EffectChoice[];
    perRow: number;
    onPick: (name: string) => void;
    writes: (name: string) => readonly string[];
  },
): HTMLElement {
  // The unit can move what the channel runs and what it can take while the sheet is up: link the pair, change
  // the sampling frequency, take an effect on another channel. The tiles are drawn again as the store moves,
  // before anything can touch the old ones.
  let off = (): void => undefined;
  return pickerSheet(ctx, {
    title: EFFECT_SHEET_TITLE,
    label: EFFECT_SHEET_TITLE,
    onClose: () => off(),
    build: (close) => {
      // Where an effect is taken turns on whether the pair is linked, so what a tile writes is named as it is drawn.
      const tile = (o: EffectChoice, current: string): HTMLElement =>
        markShut(toggle(o.name, o.name === current, writing(() => spec.writes(o.name), () => {
          if (!o.enabled) return;
          spec.onPick(o.name);
          close();
          ctx.repaint();
        }), "source-btn"), !o.enabled);
      const pad = (row: HTMLElement[]): (HTMLElement | null)[] => [
        ...row,
        ...Array<null>(Math.max(0, spec.perRow - row.length)).fill(null),
      ];
      const rowsOf = (choices: EffectChoice[], current: string): (HTMLElement | null)[][] => {
        const rows: (HTMLElement | null)[][] = [];
        // Taking the effect off stands alone at the head of the list; the effects
        // themselves start at the left of the row under it.
        const empty = choices.filter((o) => o.name === NO_EFFECT);
        if (empty.length > 0) rows.push(pad(empty.map((o) => tile(o, current))));
        const rest = choices.filter((o) => o.name !== NO_EFFECT);
        for (let i = 0; i < rest.length; i += spec.perRow) rows.push(pad(rest.slice(i, i + spec.perRow).map((o) => tile(o, current))));
        return rows;
      };
      const face = (): { choices: EffectChoice[]; current: string; key: string } => {
        const choices = spec.choices();
        const current = spec.current();
        return { choices, current, key: JSON.stringify([current, choices]) };
      };
      let drawn = face();
      const grid = pickerGrid(rowsOf(drawn.choices, drawn.current));
      off = ctx.store.onChange(() => {
        const now = face();
        if (now.key === drawn.key) return;
        drawn = now;
        const focused = activeIn(grid);
        const name = focused !== null && grid.contains(focused) ? focused.textContent : null;
        grid.replaceChildren(...pickerGrid(rowsOf(now.choices, now.current)).childNodes);
        if (name !== null) [...grid.querySelectorAll<HTMLElement>(".source-btn")].find((b) => b.textContent === name)?.focus();
      });
      return grid;
    },
  });
}
