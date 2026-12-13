// A selection the unit makes itself. The unit's dedicated screens always show the
// selected channel, so the channel screens on the stack come onto the strip it
// selected, and HOME turns to the bank that holds it, as the unit's own HOME
// does when its selection is moved over its control link. A selection the unit
// refuses is put back to the strip it holds, and the channel screens come back
// onto that strip with it, HOME staying on the bank it shows. A screen with no
// strip stays where it is. The side a two-channel strip shows (`ui.lane.*`) needs
// no move: the screens read it as they draw.

import type { AppContext } from "../app/context";
import type { DeviceStore } from "../device/store";
import { selectedStrip, showStrip } from "./strip-state";

const SELECTED = "ui.selectedStrip";

/** Follow every selection the unit announces, and every one it refuses; the function returned stops it. */
export function followUnitSelection(ctx: AppContext): () => void {
  const offAnnounced = ctx.store.onDeviceValue((path) => {
    if (path === SELECTED) followSelected(ctx);
  });
  // A channel screen selects the strip it shows as it draws, so one left on a strip the unit
  // would not select would write it again on every draw and be refused again. After a refusal the
  // store holds what the unit holds, or a selection made since, and the channel screens come onto that.
  const offRefused = ctx.store.onWriteFailure((f) => {
    const strip = f.path === SELECTED ? selectedStrip(ctx) : undefined;
    if (strip) ctx.nav.followStrip(strip.id);
  });
  return () => {
    offAnnounced();
    offRefused();
  };
}

/** Bring the screens and HOME onto the strip selected now. */
export function followSelected(ctx: AppContext): void {
  const strip = selectedStrip(ctx);
  if (!strip) return;
  ctx.nav.followStrip(strip.id);
  showStrip(ctx, strip);
}

/**
 * Note whether the unit moves the selection before a Shell follows it — while
 * the store reads the unit's values, say. The function returned stops noting
 * and says whether it did.
 */
export function noteUnitSelection(store: DeviceStore): () => boolean {
  let moved = false;
  const off = store.onDeviceValue((path) => {
    if (path === SELECTED) moved = true;
  });
  return () => {
    off();
    return moved;
  };
}
