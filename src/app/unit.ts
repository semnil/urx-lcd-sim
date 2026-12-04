// Hand the unit's meters and clock to the parts of the glass that read them.
//
// The meters and the clock read whatever unit was handed over last and is not
// released yet. Releasing it puts back the one handed over before it, or the
// simulated unit's where none is left.

import type { UnitServices } from "../device/unit";
import { setClockSource } from "../model/clock";
import { setClipSafeSource, setMeterSource } from "../screens/meters";

/** The units handed over and not released, each in a holder of its own, the last one handed over at the end. */
const handed: { unit: UnitServices }[] = [];

/** Make `unit`'s meters and clock, or the simulated unit's for none, the ones the glass reads. */
function read(unit: UnitServices | undefined): void {
  const levels = unit?.levels;
  if (levels?.kind === "device") {
    setMeterSource(levels.read);
    setClipSafeSource((n) => levels.clipSafe(n));
  } else {
    setMeterSource(null);
    setClipSafeSource(null);
  }
  setClockSource(unit?.clock ?? null);
}

/** Make `unit`'s meters and clock the ones the glass reads. Returns the release. */
export function useUnit(unit: UnitServices): () => void {
  const entry = { unit };
  handed.push(entry);
  read(unit);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const at = handed.indexOf(entry);
    const last = at === handed.length - 1;
    handed.splice(at, 1);
    if (last) read(handed.at(-1)?.unit);
  };
}
