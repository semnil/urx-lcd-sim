// A selection the unit makes itself. The unit's dedicated screens always show the
// selected channel, so the channel screens on the stack come onto the strip it
// selected, and HOME turns to the bank that holds it, as the unit's own HOME
// does when its selection is moved over its control link. A screen with no
// strip stays where it is. The side a two-channel strip shows (`ui.lane.*`)
// needs no move: the screens read it as they draw.

import type { AppContext } from "../app/context";
import { selectedStrip, showStrip } from "./strip-state";

/** Follow every selection the unit announces; the function returned stops it. */
export function followUnitSelection(ctx: AppContext): () => void {
  return ctx.store.onDeviceValue((path) => {
    if (path !== "ui.selectedStrip") return;
    const strip = selectedStrip(ctx);
    if (!strip) return;
    ctx.nav.followStrip(strip.id);
    showStrip(ctx, strip);
  });
}
