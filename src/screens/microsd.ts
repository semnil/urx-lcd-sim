// microSD screen (URX44V, URX44): the top menu and the RECORDER / SAVE-LOAD /
// TOOLS menus below it.
//
// The card these browse is held in the store (src/model/card.ts): the recorder
// writes takes to it, SAVE/LOAD writes settings files, and what is left on it
// follows. With a unit attached the same store paths read the unit's own card.

import type { AppContext } from "../app/context";
import { perform } from "../app/perform";
import type { CardFile, UnitOp } from "../device/unit";
import type { ParamValue } from "../device/path";
import type { CardEntry } from "../model/card";
import { CARD_ROOT, TAKE_SUFFIX, changeCard, filePath, folderPath, formatFree, formatRate, freeBytes, parentPath, readCard, roomFor, sameName, takeRate } from "../model/card";
import { clockParts } from "../model/clock";
import { applySettings, captureSettings } from "../model/settings-file";
import { onlyHeld } from "../model/defaults";
import { onDynamicsTimeStops } from "../model/dynamics-times";
import { onPitchMidiControl } from "../model/effects";
import { TRACK_COUNTS, dropTracksOverRate, trackCountCeiling } from "../model/track-count";
import { dropInsertsOverRate } from "./insert-fx";
import { dropSendsOverRate } from "./effect-params";
import { followSceneCursor, storedSceneCount } from "./scene";
import { followRecall, pairStates } from "./stereo-link";
import { settlePanLink } from "./mix-bus";
import { onSsmcsStops } from "./ssmcs";
import { onDelayGrid } from "./channel";
import { cueMode, takeCuesOut } from "./cue";
import { allStrips, channelPairs } from "../model/types";
import { aimed, el, markShut, setPressed, writing } from "../ui/dom";
import { Icons } from "../ui/icons";
import { LIST_THUMB_MIN_PX, SHORT_PROGRESS_MS, button, dialog, dropdown, listView, loadingDialog, menuButton, menuGrid, meter, pickerGrid, pickerSheet, scrollbar, sideTab, toggle } from "../ui/widgets";
import { drawnLevels, pairMeterId } from "./meters";
import { PLAYBACK_METER, listenedTap } from "./signal-flow";
import { dateText } from "./date-time";
import { formatClock, holdsFile, pausePlayback, pauseTake, playedSeconds, recState, recordMode, recordTake, startPlayback, stopPlayback, stopTake, takeOpen, takeRoom, takeSeconds } from "./recording";
import type { TitleDraft } from "./title-entry";
import { draftTitle, titleEntryScreen } from "./title-entry";
import type { ScreenBody, ScreenDef } from "./types";
import { fromJson, toJson } from "../device/value-json";
import { dropGeqOverRate } from "./geq";


/** The microSD top's menu, which the line saying there is no card stands in when the slot is empty. */
const SD_MENU = "menu-grid-wide menu-grid-sd";

export const microsdScreen: ScreenDef = {
  id: "microsd",
  toolbar: "sub",
  title: () => "microSD",
  knobToggle: false,
  build(ctx): ScreenBody {
    // With no card in the slot the screen holds one line saying so, and the
    // toolbar nothing but its title and the way home.
    if (!ctx.store.bool("sd.mounted", true)) {
      return { main: menuGrid([insertCardLine(ctx)], SD_MENU) };
    }
    const open = (id: string) => aimed(() => ctx.nav.push({ id }), { kind: "screen", id });
    // While USB Storage Mode is on the three entries are out of reach and no
    // card-eject button is drawn. In recording mode and while playback holds a
    // file, playing or paused, Recorder alone stays in reach; in recording mode
    // it carries the record dot.
    const usbOn = ctx.store.bool("sd.usbStorage", false);
    const taking = recordMode(ctx.store);
    const held = holdsFile(ctx.store);
    const entry = (label: string, onTap: () => void, usable = !usbOn): HTMLElement =>
      markShut(menuButton(label, usable ? onTap : () => undefined), !usable);
    const recorder = entry("Recorder", open("microsd.recorder"));
    if (taking) {
      recorder.classList.add("has-rec-dot");
      recorder.firstElementChild?.appendChild(el("span", { class: "rec-dot", attrs: { "aria-hidden": "true" } }));
      recorder.setAttribute("aria-label", "Recorder, recording");
    }
    return {
      main: menuGrid(
        [recorder, entry("Save/Load", open("microsd.saveload"), !usbOn && !taking && !held), entry("Tools", open("microsd.tools"), !usbOn && !taking && !held)],
        SD_MENU,
      ),
      headerLeft: (() => {
        // The button asks before it goes either way, and lights while the mode is on.
        // In recording mode and while playback holds a file, playing or paused, it is out of reach.
        const shut = taking || held;
        const node = button("USB Storage Mode", writing("sd.usbStorage", () => (shut ? undefined : usbStorageAsk(ctx, usbOn))), "usb-storage");
        setPressed(node, usbOn);
        return markShut(node, shut);
      })(),
      ...(usbOn ? {} : { headerRight: ejectButton(ctx) }),
    };
  },
};

/**
 * The button that takes the card out. It asks what the unit asks, `Eject the
 * microSD card?`, and its [OK] says what the unit says once the card can come
 * out. That dialog's [OK] stands for the card being pulled from the slot, which
 * lets go of the card test's result. In recording mode and while playback holds
 * a file, playing or paused, it is out of reach on every screen that carries it.
 */
function ejectButton(ctx: AppContext): HTMLElement {
  const usable = !holdsFile(ctx.store) && !recordMode(ctx.store);
  const pull = (): void => {
    ctx.overlay(
      dialog({
        message: "Now you may safely remove the microSD card.",
        okOnly: true,
        // The test's result and the card leave in one operation of the store.
        onOk: aimed(() => void perform(ctx, { kind: "card.eject" }), { kind: "op", op: "card.eject" }),
      }),
    );
  };
  const ask = (): void => {
    ctx.overlay(dialog({ message: "Eject the microSD card?", onOk: aimed(pull, { kind: "op", op: "card.eject" }) }));
  };
  return el("button", {
    class: `sd-eject${usable ? "" : " is-disabled"}`,
    attrs: { "aria-label": "Eject the card", ...(usable ? {} : { "aria-disabled": "true" }) },
    onTap: usable ? aimed(ask, { kind: "op", op: "card.eject" }) : () => undefined,
    children: [Icons.eject()],
  });
}

/**
 * The line the microSD screen holds while the slot is empty. A touch on it asks
 * the simulator's own question, and [OK] puts the card back.
 */
function insertCardLine(ctx: AppContext): HTMLElement {
  const ask = (): void => {
    ctx.overlay(dialog({ message: "Simulate inserting the microSD card?", onOk: aimed(() => void perform(ctx, { kind: "card.insert" }), { kind: "op", op: "card.insert" }) }));
  };
  return el("button", { class: "sd-no-card", text: "Not inserted microSD card", onTap: aimed(ask, { kind: "op", op: "card.insert" }) });
}

/** What a card browser is made of, beyond the entries themselves. */
interface BrowserOptions {
  /** What the list is named for a reader who cannot see the screen. */
  listName: string;
  /** The name over the column that follows the file names. */
  metaColumn: string;
  /** What that column reads for an entry. */
  meta: (entry: CardEntry) => string;
  /** The controls under the list. */
  actions: HTMLElement[];
  extraClass?: string;
  /** The mark a file's row carries; a folder always carries the folder mark. */
  fileIcon?: (entry: CardEntry, row: number) => Element;
  /** What a file's mark says, for a reader who cannot see it; a folder's row says it is a folder. */
  fileNote?: (entry: CardEntry, row: number) => string | undefined;
  /** Which entries the list shows; a row keeps its entry's place on the card. */
  listed?: (entry: CardEntry, row: number) => boolean;
  /**
   * Whether the browser moves to another folder: a folder under the cursor opens
   * on the next touch, and [↑] climbs out of the one that is open. Where it does
   * not, a touch on a folder only brings the cursor to it, and [↑] is out of reach.
   */
  opens?: boolean;
}

/**
 * The card browser the RECORDER and SAVE/LOAD screens share: where the card is
 * open, its entries as list rows, and the actions of the tab under them.
 */
function cardBrowser(ctx: AppContext, opts: BrowserOptions): HTMLElement {
  const { listName, metaColumn, meta, actions, extraClass = "", fileIcon = () => Icons.file(), fileNote = () => undefined, listed = () => true, opens = true } = opts;
  const entries = cardEntries(ctx);
  const selected = ctx.store.num("sd.selectedFile", 0);
  const path = cardPath(ctx);
  const climbs = opens && path !== CARD_ROOT;
  const rows = entries
    .map((entry, i) => ({
      key: String(i),
      selected: i === selected,
      description: entry.kind === "folder" ? "folder" : fileNote(entry, i),
      // The first touch brings the cursor to the row; a folder already under it
      // opens on the next touch, where the browser opens folders.
      onTap:
        entry.kind === "folder" && i === selected && opens
          ? writing(OPEN_WRITES, () => openFolder(ctx, entry))
          : writing("sd.selectedFile", () => void ctx.store.set("sd.selectedFile", i)),
      cells: [
        el("span", { class: "sd-icon", children: [entry.kind === "folder" ? Icons.folder() : fileIcon(entry, i)] }),
        entry.name,
        meta(entry),
      ],
    }))
    .filter((_, i) => (entries[i] as CardEntry).dir === path && listed(entries[i] as CardEntry, i));

  const list = listView(listName, ["", "File Name", metaColumn], rows, "list-carded sd-list");
  const body = list.querySelector<HTMLElement>(".list-body");
  // The well the thumb runs in, between the rims at each end of the bar. The
  // list's padding and the gaps between its rows come to whole rows, so the bar
  // adds nothing before counting them. A touch on a row leaves the list where it
  // was scrolled; another folder starts from its top.
  const bar = body ? scrollbar(body, LIST_TRACK_PX, LIST_ROW_PITCH_PX, false, 0, LIST_THUMB_MIN_PX, { ctx, key: "sd.list", keep: path }) : null;
  bar?.classList.add("sd-scrollbar");

  return el("div", {
    class: `sd-browser ${extraClass}`.trim(),
    children: [
      el("div", {
        class: "sd-path",
        children: [
          // Nothing to climb out of until a folder is opened, and out of reach where the browser keeps to the folder that is open.
          markShut(
            el("button", {
              class: "btn sd-up",
              attrs: { "aria-label": "Up one level" },
              onTap: climbs ? writing(OPEN_WRITES, () => openPath(ctx, parentPath(path))) : () => undefined,
              children: [Icons.upFolder()],
            }),
            !climbs,
          ),
          el("div", { class: "sd-path-field", children: [el("span", { text: path })] }),
        ],
      }),
      el("div", { class: "sd-free", children: cardLabel(ctx) }),
      list,
      ...(bar ? [bar] : []),
      el("div", { class: "sd-actions", children: actions }),
    ],
  });
}

/** How far the thumb travels, a pixel in from each end of the bar's well, and the pitch one row of the list takes. */
const LIST_TRACK_PX = 111;
const LIST_ROW_PITCH_PX = 38;

/** The folder the browsers are open on. */
function cardPath(ctx: AppContext): string {
  return ctx.store.str("sd.path", CARD_ROOT);
}

/** Open a folder, with the cursor on the first thing in it. */
/** What opening a folder writes: the folder, and the row the cursor stands on in it. */
const OPEN_WRITES = ["sd.path", "sd.selectedFile"] as const;

function openPath(ctx: AppContext, path: string): void {
  ctx.store.operation(() => {
    void ctx.store.set("sd.path", path);
    const at = readCard(ctx.store).findIndex((e) => e.dir === path);
    void ctx.store.set("sd.selectedFile", at);
  });
  ctx.repaint();
}

function openFolder(ctx: AppContext, entry: CardEntry): void {
  openPath(ctx, folderPath(entry));
}

/** The card's entries in list order. */
function cardEntries(ctx: AppContext): CardEntry[] {
  return readCard(ctx.store);
}

/** The name sheet, opened on something on the card: it gives way once the card is out. */
const cardNameScreen: ScreenDef = { ...titleEntryScreen, id: "microsd.name", needsCard: true };

/**
 * Open the name sheet on `name`, on the card's own keyboard unless `more.keys`
 * names another. The extension `more.suffix` stands beside the field rather than
 * in it, and [OK] hands what is typed, the extension after it, to `onOk`. `more`
 * carries the rest of the draft.
 */
function nameOnCard(ctx: AppContext, name: string, onOk: (text: string) => void, more: Pick<TitleDraft, "heading" | "max" | "empty" | "refuse" | "keys" | "suffix"> = {}): void {
  const suffix = more.suffix ?? "";
  const title = suffix && name.endsWith(suffix) ? name.slice(0, -suffix.length) : name;
  draftTitle(ctx, { keys: "card", ...more, path: "", title, onOk });
  ctx.nav.push({ id: "microsd.name" });
}

/** The longest name the card takes for a file or a folder, a file's extension included. */
const NAME_MAX = 255;

/** The most characters [Save as] takes for a settings file's name, before its extension. */
const SAVE_AS_MAX = 14;

/** The extension a file on the card carries: `.wav` for a take, `.urxf` for a settings file. */
function suffixOf(entry: CardEntry): string {
  return entry.kind === "take" ? TAKE_SUFFIX : entry.kind === "data" ? SETTINGS_SUFFIX : "";
}

/** What the card leaves. */
function freeText(ctx: AppContext): string {
  return formatFree(freeBytes(ctx.store));
}

/** The card's volume label. */
function cardName(ctx: AppContext): string {
  return ctx.store.str("sd.cardName", "test");
}

/** The card's name over what it leaves, as every card screen carries it. The name stands on a line of its own. */
function cardLabel(ctx: AppContext): Node[] {
  return [el("span", { class: "sd-free-name", text: cardName(ctx) }), document.createTextNode(`\n${freeText(ctx)}`)];
}

/** Leave the card with nothing on it. */
function formatCard(ctx: AppContext): void {
  for (const entry of cardEntries(ctx)) void ctx.store.set(filePath(entry), "");
  void ctx.store.set("sd.path", CARD_ROOT);
  updateCard(ctx, []);
  void ctx.store.set("sd.selectedFile", 0);
}

/** The row of the card the list's cursor stands on, or -1 where it stands on nothing in the folder that is open. */
function cursorRow(ctx: AppContext): number {
  const row = ctx.store.num("sd.selectedFile", 0);
  return cardEntries(ctx)[row]?.dir === cardPath(ctx) ? row : -1;
}

/** The entry the list's cursor stands on, if the folder that is open carries one there. */
function selectedEntry(ctx: AppContext): CardEntry | undefined {
  return cardEntries(ctx)[cursorRow(ctx)];
}

/** Whether the selected row is a file on a card in the slot: the thing Delete, Rename and playback act on. */
function fileSelected(ctx: AppContext): boolean {
  const entry = selectedEntry(ctx);
  return entry !== undefined && entry.kind !== "folder";
}

/** A file of this many tracks or more is marked by its count, and Play leaves it off its list. */
const MULTITRACK = 4;

/** Whether the selected file is one the unit plays back: a stereo take. */
function playableSelected(ctx: AppContext): boolean {
  const entry = selectedEntry(ctx);
  return entry !== undefined && entry.kind === "take" && entry.tracks === 2 && atUnitRate(ctx, entry);
}

/** Whether a take was recorded at the frequency the unit is running: RECORDER lists and plays back only those. */
function atUnitRate(ctx: AppContext, entry: CardEntry): boolean {
  return takeRate(entry) === ctx.store.num("setup.samplingFrequency", 48_000);
}

/** Whether RECORDER lists an entry: anything but a take recorded at another frequency than the unit is running. */
function recorderLists(ctx: AppContext, entry: CardEntry): boolean {
  return entry.kind !== "take" || atUnitRate(ctx, entry);
}

/** The row of the file playback holds, playing or paused; -1 while it holds none. */
function playingFile(ctx: AppContext): number {
  return ctx.store.num("sd.playingFile", -1);
}

/** How much of the file playing has played, from 0 to 1. */
function playedShare(ctx: AppContext): number {
  const length = cardEntries(ctx)[playingFile(ctx)]?.seconds ?? 0;
  if (length <= 0) return 0;
  return Math.min(1, Math.max(0, playedSeconds(ctx.store) / length));
}

/** One of the browser's icon-only buttons, out of reach unless `usable`. */
function iconAction(label: string, icon: SVGSVGElement, usable: boolean, onTap: () => void = () => undefined): HTMLElement {
  const node = el("button", {
    class: "btn sd-action",
    attrs: { "aria-label": label },
    onTap: usable ? onTap : () => undefined,
    children: [icon],
  });
  return markShut(node, !usable);
}

/** Put a changed card back, the cursor going with its entry, and draw it as it now stands. */
function updateCard(ctx: AppContext, entries: readonly (CardEntry | undefined)[]): void {
  void changeCard(ctx.store, entries);
  ctx.repaint();
}

/** The entry as the unit names it: its folder and its name. */
function fileOf(entry: CardEntry): CardFile {
  return { dir: entry.dir, name: entry.name };
}

/** The row of `file` on the card, or -1 where the card carries no such entry. */
function rowOf(ctx: AppContext, file: CardFile): number {
  return cardEntries(ctx).findIndex((e) => e.dir === file.dir && e.name === file.name);
}

/** Take the selected file off the card, asking first. */
function deleteSelected(ctx: AppContext): void {
  const row = cursorRow(ctx);
  const entries = cardEntries(ctx);
  const entry = entries[row];
  if (!entry) return;
  ctx.overlay(
    dialog({
      message: "Delete the selected file?",
      onOk: aimed(() => void perform(ctx, { kind: "card.delete", file: fileOf(entry) }), { kind: "op", op: "card.delete" }),
    }),
  );
}

/**
 * Whether the folder `dir` carries an entry named `name`, other than the one at
 * row `except`. Two names are one where `same` takes them for one, and where it
 * is not given, where they are spelt the same, case included.
 */
function folderCarries(entries: readonly CardEntry[], dir: string, name: string, except = -1, same = (a: string, b: string): boolean => a === b): boolean {
  return entries.some((e, i) => i !== except && e.dir === dir && same(e.name, name));
}

/**
 * Give the selected entry another name, keeping what it holds. The extension
 * goes on whatever is typed. A name another entry of its folder carries, a
 * file's or a folder's, in any case, is refused, as is a name typed that,
 * before the extension goes on, a file of its folder carries in any case, and
 * the sheet stays as typed.
 */
function renameSelected(ctx: AppContext): void {
  const row = cursorRow(ctx);
  const entries = cardEntries(ctx);
  const entry = entries[row];
  if (!entry) return;
  const suffix = suffixOf(entry);
  const taken = (name: string): boolean => {
    const typed = name.slice(0, name.length - suffix.length);
    return folderCarries(entries, entry.dir, name, row, sameName) || entries.some((e, i) => i !== row && e.kind !== "folder" && e.dir === entry.dir && sameName(e.name, typed));
  };
  nameOnCard(ctx, entry.name, (name) => void perform(ctx, { kind: "card.rename", file: fileOf(entry), to: name }), { suffix, max: NAME_MAX - suffix.length, refuse: (name) => (taken(name) ? NAME_TAKEN : undefined) });
}

/**
 * Put a folder on the card under the name that is typed, the sheet going back to
 * the Edit tab. A name the folder that is open already carries, a folder's or a
 * file's, in any case, makes nothing: `Directory already exists.` comes up with
 * [OK] alone, over the sheet as it was typed.
 */
function newFolder(ctx: AppContext): void {
  nameOnCard(ctx, "", (name) => {
    void perform(ctx, { kind: "card.newFolder", file: { dir: cardPath(ctx), name } });
  }, { max: NAME_MAX, refuse: (name) => (folderCarries(cardEntries(ctx), cardPath(ctx), name, -1, sameName) ? DIRECTORY_TAKEN : undefined) });
}

/** Write the unit's settings to the card under `name` in the folder that is open, over the settings file of that name there or as a new file. */
function saveSettings(ctx: AppContext, name: string): void {
  perform(ctx, { kind: "settings.save", file: { dir: cardPath(ctx), name } });
}

/** The row of the settings file the folder that is open carries under `name`, or -1 where it carries none. */
function settingsRow(ctx: AppContext, name: string): number {
  return cardEntries(ctx).findIndex((e) => e.kind === "data" && e.dir === cardPath(ctx) && e.name === name);
}

/** What SAVE/LOAD's three buttons do: over the selected file, under a new name, and back onto the unit. */
function saveLoadAction(ctx: AppContext, label: string): void {
  const entry = selectedEntry(ctx);
  if (label === "Save as") {
    nameOnCard(ctx, "", (name) => {
      // A name the folder already carries asks first. [OK] writes over a
      // settings file of that name, and leaves a folder of that name as it is,
      // writing nothing. A name that differs from one the folder carries in case
      // alone asks nothing: it writes over a settings file under the name the
      // file carries, and writes nothing over a folder.
      if (!folderCarries(cardEntries(ctx), cardPath(ctx), name)) {
        const at = cardEntries(ctx).findIndex((e) => e.dir === cardPath(ctx) && sameName(e.name, name));
        const same = cardEntries(ctx)[at];
        if (!same) saveSettings(ctx, name);
        else if (same.kind === "data") saveSettings(ctx, same.name);
        return;
      }
      const over = (): void => {
        if (settingsRow(ctx, name) >= 0) saveSettings(ctx, name);
      };
      ctx.overlay(dialog({ message: REPLACE_ASK, onOk: aimed(over, { kind: "op", op: "settings.save" }) }));
    }, { suffix: SETTINGS_SUFFIX, max: SAVE_AS_MAX });
    return;
  }
  if (entry === undefined || entry.kind !== "data") return;
  if (label === "Load") {
    loadSettings(ctx, entry);
    return;
  }
  // Saving over the file the cursor stands on asks first; nothing else does.
  ctx.overlay(dialog({ message: REPLACE_ASK, onOk: aimed(() => saveSettings(ctx, entry.name), { kind: "op", op: "settings.save" }) }));
}

/** Put a settings file back on the unit. */
function loadSettings(ctx: AppContext, entry: CardEntry): void {
  perform(ctx, { kind: "settings.load", file: fileOf(entry) });
}

/**
 * The simulated unit's load of the settings `held`: a GATE, COMP or DUCKER time,
 * and an SSMCS frequency, Attack or Release, off its stops on the stop nearest
 * it, and a delay time off the hundredths of a ms on the hundredth nearest it. A
 * value the unit does not hold is not put back.
 */
function putBackSettings(ctx: AppContext, held: string): void {
  const pairs = pairStates(ctx);
  const mode = cueMode(ctx);
  void applySettings(ctx.store, onDelayGrid(onSsmcsStops(onDynamicsTimeStops(onPitchMidiControl(onlyHeld(ctx.model, fromJson(held) as Record<string, ParamValue>)))))).then(() => {
    followRecall(ctx, pairs);
    // The file carries no [CUE]; a CUE Mode it switches takes every cue out, as a switch on MONITOR does.
    if (cueMode(ctx) !== mode) ctx.store.operation(() => takeCuesOut(ctx));
    settlePanLink(ctx);
    const rate = ctx.store.num("setup.samplingFrequency", 48000);
    dropInsertsOverRate(ctx, rate);
    dropGeqOverRate(ctx, rate);
    dropTracksOverRate(ctx.store, rate);
    dropSendsOverRate(ctx.store, ctx.model, rate);
    followSceneCursor(ctx);
    ctx.repaint();
  });
}

/** What the unit asks before it writes over a file that is already on the card. */
const REPLACE_ASK = "File already exists. Replace it?";

/** What the unit says when an entry is renamed onto a name its folder already carries. */
const NAME_TAKEN = "File already exists.";

/** What the unit says when a folder is made under a name the folder that is open already carries, in any case. */
const DIRECTORY_TAKEN = "Directory already exists.";

/** What the unit calls a settings file. */
const SETTINGS_SUFFIX = ".urxf";

/** A transport button: the mark alone, named for the reader. */
function iconButton(label: string, icon: SVGSVGElement, extraClass: string, onTap: () => void, attrs: Record<string, string> = {}): HTMLElement {
  return el("button", { class: `btn ${extraClass}`, attrs: { "aria-label": label, ...attrs }, onTap, children: [icon] });
}

/**
 * Play/Pause starts the selected file, and pauses and resumes the file playback
 * holds. Another file starts only once Stop has let the held one go.
 */
function playPause(ctx: AppContext, playing: boolean): void {
  if (playing) {
    perform(ctx, { kind: "playback.pause" });
    return;
  }
  const held = cardEntries(ctx)[playingFile(ctx)];
  if (held) {
    perform(ctx, { kind: "playback.start", file: fileOf(held) });
    return;
  }
  const selected = selectedEntry(ctx);
  if (!selected || !playableSelected(ctx)) return;
  perform(ctx, { kind: "playback.start", file: fileOf(selected) });
}

/**
 * The mark a RECORDER row gives a file: the speaker on the row `playingRow`
 * names, the track count on a file of four tracks or more, and the audio file
 * mark on any other.
 */
function recFileIcon(playingRow: number): (entry: CardEntry, row: number) => Element {
  return (entry, row) => {
    if (row === playingRow) return Icons.speaker();
    if (entry.tracks >= MULTITRACK) return el("span", { class: "sd-tracks", text: `${entry.tracks}tr` });
    return Icons.audioFile();
  };
}

/**
 * The meter a record track's source is read on: a bus in stereo as it goes out,
 * the two channels of a pair (a stereo channel's own two, or two mono channels
 * side by side) each at its Rec Point, and none for None.
 */
function sourceMeter(ctx: AppContext, source: string): string | undefined {
  const strips = allStrips(ctx.model);
  const bus = strips.find((s) => s.side === "output" && s.label === source);
  if (bus) return listenedTap(ctx, bus);
  const pair = /^CH (\d+)\/(\d+)$/.exec(source);
  if (!pair) return undefined;
  const [left, right] = [Number(pair[1]), Number(pair[2])].map((n) => strips.find((s) => s.side === "input" && s.channels.includes(n)));
  if (!left || !right) return undefined;
  return left === right ? listenedTap(ctx, left) : pairMeterId(listenedTap(ctx, left), listenedTap(ctx, right));
}

/** What a record track's meter shows, kept moving with its source: silence for None. */
function sourceMeterView(ctx: AppContext, source: string): HTMLElement {
  const id = sourceMeter(ctx, source);
  return id ? meter({ levels: drawnLevels(ctx.store, id, 2), source: id }) : meter({ levels: [-96, -96] });
}

/**
 * The meter beside RECORDER's list: what the file playing puts out, in stereo
 * after microSD Playback's D.Gain, kept moving; unlit while nothing plays.
 */
function outMeter(ctx: AppContext): HTMLElement {
  const levels = drawnLevels(ctx.store, PLAYBACK_METER, 2);
  return el("div", {
    class: "dyn-io sd-out",
    children: [
      el("div", {
        class: "dyn-io-col",
        children: [el("span", { class: "dyn-io-caption", text: "OUT" }), meter({ levels, source: PLAYBACK_METER })],
      }),
    ],
  });
}

export const recorderScreen: ScreenDef = {
  id: "microsd.recorder",
  toolbar: "sub",
  title: () => "RECORDER",
  needsCard: true,
  build(ctx): ScreenBody {
    const tracks = ctx.store.num("sd.trackCount", 16);
    // Record arms the recorder, play starts the take, pause holds it, and stop
    // leaves recording for the state the screen opened in. Record pressed again
    // while armed does what stop does. In recording mode the tabs and the
    // sources stay put, looking as they do.
    const rec = recState(ctx.store);
    const recording = takeOpen(ctx.store);
    const busy = recordMode(ctx.store);
    const playing = ctx.store.bool("sd.playing", false);
    const held = holdsFile(ctx.store);
    const tab = ctx.store.str("ui.sdTab", "Record");
    // While playback holds a file, playing or paused, Play alone stays in reach
    // and Record and Edit take the face of a tab that cannot be used.
    const tabs = (["Record", "Play", "Edit"] as const).map((t) => {
      const shut = held && t !== "Play";
      const node = sideTab(t, tab === t, () => (sdTabOpens(ctx, t) ? openSdTab(ctx, tab, t) : undefined), SD_TAB_ICON[t]?.(), t === "Record" ? "" : "is-name-raised", `${t} tab`);
      return markShut(node, shut);
    });

    // Play and Edit list what is on the card; only Record lays out the inputs.
    if (tab !== "Record") {
      // Delete and Rename take only a file the list shows.
      const cursor = selectedEntry(ctx);
      const onFile = fileSelected(ctx) && cursor !== undefined && recorderLists(ctx, cursor);
      const actions =
        tab === "Play"
          ? [
              (() => {
                // It greys its mark and takes nothing until playback holds a file.
                const node = iconButton("Move the cursor to the file playing", Icons.toPlaying(), `sd-locate${held ? "" : " is-disabled"}`, writing("sd.selectedFile", () => {
                  if (held) void ctx.store.set("sd.selectedFile", playingFile(ctx));
                }));
                if (!held) node.setAttribute("aria-disabled", "true");
                return node;
              })(),
              el("div", {
                class: "sd-transport",
                children: [
                  el("div", {
                    class: "sd-transport-meta",
                    children: [
                      // The sampling frequency and the counter show only while playback holds a file.
                      el("span", { text: held ? formatRate(ctx.store.num("setup.samplingFrequency", 48_000)) : "" }),
                      el("span", { text: held ? formatClock(playedSeconds(ctx.store)) : "", attrs: { "data-play-clock": "" } }),
                    ],
                  }),
                  el("div", { class: "sd-progress", style: { "--played": `${playedShare(ctx) * 100}%` } }),
                ],
              }),
              iconButton("Stop", Icons.stop(), "rec-stop", aimed(() => void perform(ctx, { kind: "playback.stop" }), { kind: "op", op: "playback.stop" })),
              (() => {
                // The mark is what a tap does next: pause while a file plays, play otherwise.
                const node = iconButton("Play/Pause", playing ? Icons.pause() : Icons.transportPlay(), "rec-pause", aimed(() => playPause(ctx, playing), { kind: "op", op: playing ? "playback.pause" : "playback.start" }));
                node.setAttribute("aria-pressed", String(playing));
                return node;
              })(),
            ]
          : [
              iconAction("Delete", Icons.trash(), onFile, aimed(() => deleteSelected(ctx), { kind: "op", op: "card.delete" })),
              iconAction("Rename", Icons.rename(), onFile, aimed(() => renameSelected(ctx), { kind: "op", op: "card.rename" })),
            ];
      // The speaker marks the file playback holds, playing or paused.
      const playingRow = tab === "Play" && held ? playingFile(ctx) : -1;
      // Play lists the folders and the files it can play back, not a recording of four tracks or more. Neither
      // tab lists a take recorded at another frequency than the unit is running.
      const playList = (entry: CardEntry): boolean => entry.kind === "folder" || (entry.kind === "take" && entry.tracks < MULTITRACK && atUnitRate(ctx, entry));
      const browser = cardBrowser(ctx, {
        listName: "RECORDER files",
        metaColumn: "Time",
        meta: (entry) => (entry.kind === "take" ? formatClock(entry.seconds) : ""),
        actions,
        extraClass: "rec-browser",
        fileIcon: recFileIcon(playingRow),
        fileNote: (_, row) => (row === playingRow ? (playing ? "playing" : "paused") : undefined),
        listed: tab === "Play" ? playList : (entry: CardEntry) => recorderLists(ctx, entry),
        // While playback holds a file, a folder takes the cursor and stays shut, and [↑] is out of reach.
        opens: !held,
      });
      browser.appendChild(outMeter(ctx));
      return { main: browser, side: tabs, headerRight: ejectButton(ctx) };
    }

    const pairs = Array.from({ length: Math.max(1, tracks / 2) }, (_, i) => {
      const key = `sd.track.${i}`;
      const source = ctx.store.str(key, "None");
      const slot = `${2 * i + 1}/${2 * i + 2}`;
      const src = el("button", {
        class: "btn rec-slot-src",
        // Named by the tracks it records to and its source, as Output Patch names its buttons: two tracks may take one source.
        attrs: { "aria-label": `${slot} Source: ${source}` },
        onTap: writing(key, () => (busy ? undefined : void recordSourceSheet(ctx, i))),
        children: [el("span", { text: source }), el("span", { class: "rec-slot-copy", children: [Icons.copySoft()] })],
      });
      return el("div", {
        class: "rec-slot",
        children: [
          el("span", { class: "rec-slot-id", text: slot }),
          el("span", { class: "rec-slot-caption", text: "Source" }),
          src,
          // What the source is carrying, recording or not, down the right edge of the slot.
          el("div", {
            class: "rec-slot-meter",
            children: [sourceMeterView(ctx, source)],
          }),
        ],
      });
    });

    return {
      main: el("div", {
        class: "rec-screen",
        children: [
          el("div", { class: "rec-slots", children: pairs }),
          // While a take runs, its sampling frequency and running time stand over the bar.
          ...(recording
            ? [
                el("div", {
                  class: "rec-meta",
                  children: [
                    el("span", { text: formatRate(ctx.store.num("setup.samplingFrequency", 48_000)) }),
                    el("span", { text: formatClock(takeSeconds(ctx.store)), attrs: { "data-rec-clock": "" } }),
                  ],
                }),
              ]
            : []),
          el("div", { class: "rec-progress" }),
          el("div", {
            class: "rec-transport",
            children: [
              iconButton("Stop", Icons.stop(), "rec-stop", aimed(() => void perform(ctx, { kind: "recorder.stop" }), { kind: "op", op: "recorder.stop" })),
              // While a take runs, the middle button pauses and resumes it, red and pressed while paused.
              // Stopped and not armed, it does nothing.
              iconButton(recording ? "Pause" : "Play", recording ? Icons.pause() : Icons.transportPlay(), `rec-play${rec === "paused" ? " is-paused" : ""}`, aimed(() => {
                if (rec === "armed" || rec === "paused") perform(ctx, { kind: "recorder.record" });
                else if (rec === "recording") perform(ctx, { kind: "recorder.pause" });
              }, { kind: "op", op: rec === "recording" ? "recorder.pause" : "recorder.record" }), { "aria-pressed": String(rec === "paused") }),
              // [●] stands pressed in recording mode.
              iconButton("Record", Icons.record(), `rec-rec${rec === "armed" ? " is-armed" : ""}`, aimed(() => {
                if (rec === "idle") perform(ctx, { kind: "recorder.arm" });
                else if (rec === "armed") perform(ctx, { kind: "recorder.stop" });
              }, { kind: "op", op: rec === "armed" ? "recorder.stop" : "recorder.arm" }), { "aria-pressed": String(busy) }),
            ],
          }),
        ],
      }),
      side: tabs,
      headerRight: ejectButton(ctx),
      headerLeft: (() => {
        const node = dropdown(ctx, {
          label: "Track Count",
          value: () => `${ctx.store.num("sd.trackCount", 16)} Tracks`,
          options: TRACK_COUNTS.map((n) => `${n} Tracks`),
          // A count the frequency cannot carry stays in the list on a face that
          // cannot be used, so the list keeps the unit's own two-by-four shape.
          disabled: () => {
            const ceiling = trackCountCeiling(ctx.store.num("setup.samplingFrequency", 48000));
            return TRACK_COUNTS.filter((n) => n > ceiling).map((n) => `${n} Tracks`);
          },
          onPick: (v) => void ctx.store.set("sd.trackCount", Number.parseInt(v, 10)),
          listClass: "rec-track-list",
          path: "sd.trackCount",
        });
        // In recording mode the box keeps its name, darkened, and opens nothing.
        if (busy) {
          node.classList.add("is-disabled");
          (node as HTMLButtonElement).disabled = true;
        }
        return node;
      })(),
    };
  },
};

/**
 * What SAVE/LOAD's Date/Time column reads for an entry: the day it was written,
 * in the order DATE / TIME's Display Format is set to, over the time on the
 * 24-hour clock whatever its Time is set to. An entry the card keeps as the list
 * printed it reads as printed.
 */
function writtenText(ctx: AppContext, entry: CardEntry): string {
  const at = entry.written;
  if (!at) return entry.stamp ?? "";
  const time = [at.hour, at.minute, at.second].map((n) => String(n).padStart(2, "0")).join(":");
  return `${dateText(ctx.store, at, "/")}\n${time}`;
}

export const saveLoadScreen: ScreenDef = {
  id: "microsd.saveload",
  toolbar: "sub",
  title: () => "SAVE/LOAD",
  needsCard: true,
  build(ctx): ScreenBody {
    const tab = ctx.store.str("ui.sdSaveTab", "Save/\nLoad");
    // Delete and Rename wait for a file to be selected.
    const onFile = fileSelected(ctx);
    const onData = onFile && selectedEntry(ctx)?.kind === "data";
    const actions =
      tab === "Edit"
        ? [
            iconAction("New folder", Icons.newFolder(), true, aimed(() => newFolder(ctx), { kind: "op", op: "card.newFolder" })),
            iconAction("Delete", Icons.trash(), onFile, aimed(() => deleteSelected(ctx), { kind: "op", op: "card.delete" })),
            iconAction("Rename", Icons.rename(), onFile, aimed(() => renameSelected(ctx), { kind: "op", op: "card.rename" })),
          ]
        : ["Save", "Save as", "Load"].map((label) => {
            // Save and Load act on the settings file the cursor stands on; Save as writes a new one.
            const usable = label === "Save as" || onData;
            const does = label === "Load" ? "settings.load" : "settings.save";
            return markShut(button(label, aimed(() => (usable ? saveLoadAction(ctx, label) : undefined), { kind: "op", op: does })), !usable);
          });
    return {
      main: cardBrowser(ctx, { listName: "SAVE/LOAD files", metaColumn: "Date/Time", meta: (entry) => writtenText(ctx, entry), actions }),
      side: (["Save/\nLoad", "Edit"] as const).map((t) =>
        sideTab(t, tab === t, writing("ui.sdSaveTab", () => void ctx.store.set("ui.sdSaveTab", t)), t === "Edit" ? Icons.edit() : Icons.save(), t === "Edit" ? "is-name-raised" : "is-name-apart"),
      ),
      headerRight: ejectButton(ctx),
    };
  },
};

export const toolsScreen: ScreenDef = {
  id: "microsd.tools",
  toolbar: "sub",
  title: () => "TOOLS",
  needsCard: true,
  build(ctx): ScreenBody {
    const tab = ctx.store.str("ui.sdToolsTab", "Format");
    const tested = tab === "Test" && ctx.store.bool("sd.tested", false);
    return {
      main: el("div", {
        class: "tools-screen",
        children: [
          button(tab === "Format" ? "Format microSD" : "Test microSD", aimed(() => (tab === "Format" ? askVolumeLabel(ctx) : testCard(ctx)), { kind: "op", op: tab === "Format" ? "card.format" : "card.test" })),
          el("div", { class: "sd-free tools-free", children: cardLabel(ctx) }),
          ...(tested ? [testReport()] : []),
        ],
      }),
      side: (["Format", "Test"] as const).map((t) =>
        sideTab(t, t === tab, writing("ui.sdToolsTab", () => void ctx.store.set("ui.sdToolsTab", t)), t === "Format" ? Icons.refresh() : Icons.gauge(), t === "Test" ? "is-name-raised" : ""),
      ),
      headerRight: ejectButton(ctx),
    };
  },
};

/** What Format warns once the volume label is in. */
const FORMAT_WARNING =
  "Formatting will erase ALL data on this card.\nFormatting time depends on card capacity.\n(Approx. 3 minutes for 128GB)";

/** The most characters a volume label takes. */
const VOLUME_LABEL_MAX = 11;

/** Format asks for the volume label first, on a title's keyboard, empty or not, and [OK] goes on to the warning. */
function askVolumeLabel(ctx: AppContext): void {
  nameOnCard(ctx, cardName(ctx), (label) => warnFormat(ctx, label), { heading: "Volume Label", max: VOLUME_LABEL_MAX, empty: true, keys: "title" });
}

/** The warning's [OK] formats the card under `label`. */
function warnFormat(ctx: AppContext, label: string): void {
  ctx.overlay(dialog({ message: FORMAT_WARNING, caution: true, onOk: aimed(() => formatUnder(ctx, label), { kind: "op", op: "card.format" }) }));
}

/** What a card formatted with no volume label is called. */
const UNTITLED = "Untitled";

/** How long a format holds its modal up before the card comes back empty. */
const FORMAT_RUN_MS = 5000;

/** Format holds a modal up while it runs, and leaves the card empty under `label`, or Untitled for none, once done. */
function formatUnder(ctx: AppContext, label: string): void {
  perform(ctx, { kind: "card.format", label });
}

/** The simulated card's format under `label`. */
function runFormat(ctx: AppContext, label: string): void {
  let close = (): void => undefined;
  const timer = window.setTimeout(() => {
    close();
    // The emptying and the name go in one operation of the store.
    ctx.store.operation(() => {
      formatCard(ctx);
      void ctx.store.set("sd.cardName", label || UNTITLED);
    });
  }, FORMAT_RUN_MS);
  close = ctx.overlay(loadingDialog("Formatting in progress..."), () => window.clearTimeout(timer));
}

/** How long a card test runs before its result appears. */
const TEST_RUN_MS = 3000;

/** Test starts on the touch and holds a modal up while it runs; the result follows. */
function testCard(ctx: AppContext): void {
  perform(ctx, { kind: "card.test" });
}

/** The simulated card's test. */
function runTest(ctx: AppContext): void {
  let close = (): void => undefined;
  const timer = window.setTimeout(() => {
    close();
    void ctx.store.set("sd.tested", true);
  }, TEST_RUN_MS);
  close = ctx.overlay(loadingDialog("Testing in progress..."), () => window.clearTimeout(timer));
}

/** What a card test reports: the grade beside the button, the card's specs, and what it records at. */
function testReport(): HTMLElement {
  const row = (name: string, value: string, kind: string): HTMLElement =>
    el("div", {
      class: `tools-report-row ${kind}`,
      children: [el("span", { text: name }), el("span", { class: "tools-report-value", text: `: ${value}` })],
    });
  return el("div", {
    class: "tools-report",
    children: [
      el("div", { class: "tools-grade", children: [el("span", { text: "Result" }), el("span", { class: "tools-grade-value", text: ": A" })] }),
      row("Card specs", "Pass", "is-head"),
      row("BUS Interface", "UHS-I or higher,  SDR104", "is-sub"),
      row("UHS Speed Class", "1 or higher", "is-sub"),
      row("Speed Class", "10 or higher", "is-sub"),
      row("2 Tracks Recording", "Max 96kHz", "is-rate"),
      row("Multi Tracks Recording", "Max 96kHz", "is-rate"),
    ],
  });
}

/**
 * What USB Storage Mode asks before it is entered and before it is left. Both
 * dialogs carry their own line breaks, so the message reads as the unit writes
 * it rather than as the column happens to wrap it.
 */
const USB_ENTER =
  "This microSD card is recognized as a storage\ndrive by the computer and will not work with\nthe URX unit.";
const USB_LEAVE =
  "Please make sure that the microSD storage\ndrive of the URX unit has been removed from\nthe computer.";

/** Ask, and on [OK] take the mode the other way. [Cancel] changes nothing. */
function usbStorageAsk(ctx: AppContext, on: boolean): void {
  ctx.overlay(
    dialog({
      message: on ? USB_LEAVE : USB_ENTER,
      onOk: writing("sd.usbStorage", () => {
        void ctx.store.set("sd.usbStorage", !on);
        ctx.repaint();
      }),
    }),
  );
}

/** The glyph the unit sets above each RECORDER tab's name. */
const SD_TAB_ICON: Record<string, () => SVGSVGElement> = {
  Record: Icons.record,
  Play: Icons.play,
  Edit: Icons.edit,
};

/** How long the recorder holds its loading modal up before the tab appears, the same each time. */
const SD_TAB_LOADING_MS = SHORT_PROGRESS_MS;

/**
 * Whether RECORDER's tab `to` opens: recording mode keeps the tab it is in, and
 * while playback holds a file, playing or paused, Play alone opens.
 */
function sdTabOpens(ctx: AppContext, to: string): boolean {
  return !recordMode(ctx.store) && (!holdsFile(ctx.store) || to === "Play");
}

/**
 * Move to another RECORDER tab. Play and Edit read the card, so they come up
 * behind a loading modal; Record is the tab the screen opens on and needs none.
 * A tab that recording mode or a file held has put out of reach by the time the
 * modal comes down does not open.
 */
function openSdTab(ctx: AppContext, from: string, to: string): void {
  if (to === from) return;
  if (to === "Record") {
    void ctx.store.set("ui.sdTab", to);
    return;
  }
  let close = (): void => undefined;
  const timer = window.setTimeout(() => {
    close();
    if (sdTabOpens(ctx, to)) void ctx.store.set("ui.sdTab", to);
  }, SD_TAB_LOADING_MS);
  close = ctx.overlay(loadingDialog(), () => window.clearTimeout(timer));
}

/**
 * What a record track can be fed from, laid out as the rows of the sheet: the
 * two that stand apart on the first row, then the input pairs and the buses.
 * A null is a cell the row leaves empty.
 */
function recordSourceRows(ctx: AppContext): (string | null)[][] {
  const stereo = ctx.model.outputs.find((s) => s.kind === "stereo")?.label ?? "STEREO";
  const rest = [...channelPairs(ctx.model), ...ctx.model.outputs.filter((s) => s.kind === "mix").map((s) => s.label)];
  const rows: (string | null)[][] = [["None", null, null, stereo]];
  for (let i = 0; i < rest.length; i += 4) rows.push(rest.slice(i, i + 4));
  return rows;
}

/**
 * The sheet a RECORDER track slot's [Source] button drops. It covers the
 * RECORDER screen rather than replacing it, the way the input-source sheet
 * covers the INPUT screen.
 */
export function recordSourceSheet(ctx: AppContext, slot: number): HTMLElement {
  const key = `sd.track.${slot}`;
  const held = (): string => ctx.store.str(key, "None");
  const title = `REC Track ${2 * slot + 1}/${2 * slot + 2}`;
  return pickerSheet(ctx, {
    title,
    label: `${title} source`,
    follows: held,
    build: (close) => {
      const current = held();
      const pick = (label: string): void => {
        void ctx.store.set(key, label);
        close();
        ctx.repaint();
      };
      return pickerGrid(
        recordSourceRows(ctx).map((row) =>
          row.map((label) => (label === null ? null : toggle(label, label === current, writing(key, () => pick(label)), "source-btn"))),
        ),
      );
    },
  });
}

export const microsdScreens: ScreenDef[] = [microsdScreen, recorderScreen, saveLoadScreen, toolsScreen, cardNameScreen];

/**
 * The simulated unit's card, settings files, recorder and playback carrying `op`
 * out. An entry the card does not carry, a settings file holding nothing, and a
 * card with no room for the file or for a second of take leave it undone.
 */
export function emulateCardOp(ctx: AppContext, op: Exclude<UnitOp, { kind: `scene.${string}` }>): boolean {
  const store = ctx.store;
  switch (op.kind) {
    case "card.insert":
      void store.set("sd.mounted", true);
      return true;
    case "card.eject":
      // The test's result and the card leave in one operation of the store.
      store.operation(() => {
        void store.set("sd.tested", false);
        void store.set("sd.mounted", false);
      });
      return true;
    case "card.format":
      runFormat(ctx, op.label);
      return true;
    case "card.test":
      runTest(ctx);
      return true;
    case "card.delete": {
      const entries = cardEntries(ctx);
      const row = rowOf(ctx, op.file);
      const entry = entries[row];
      if (!entry) return false;
      // The file and the cursor go in one operation of the store.
      store.operation(() => {
        void store.set(filePath(entry), "");
        // The cursor goes on to the next entry of the same folder, else back to
        // the one before it, else onto nothing.
        const next = entries[row + 1]?.dir === entry.dir ? row + 1 : entries[row - 1]?.dir === entry.dir ? row - 1 : -1;
        void store.set("sd.selectedFile", next);
        updateCard(ctx, entries.map((e, i) => (i === row ? undefined : e)));
      });
      return true;
    }
    case "card.rename": {
      const entries = cardEntries(ctx);
      const row = rowOf(ctx, op.file);
      const entry = entries[row];
      if (!entry) return false;
      const name = op.to;
      // The file under its old name and its new one go in one operation of the store.
      store.operation(() => {
        const held = store.str(filePath(entry), "");
        if (held) {
          void store.set(filePath(entry), "");
          void store.set(filePath({ ...entry, name }), held);
        }
        updateCard(
          ctx,
          entries.map((e, i) => (i === row ? { ...e, name } : e)),
        );
      });
      return true;
    }
    case "card.newFolder":
      updateCard(ctx, [...cardEntries(ctx), { name: op.file.name, kind: "folder", seconds: 0, tracks: 0, dir: op.file.dir }]);
      return true;
    case "settings.save": {
      // Over the settings file of that name in the folder, or as a new file. A
      // file the card has no room for, with what the file it writes over takes up
      // handed back, writes nothing.
      const at = cardEntries(ctx).findIndex((e) => e.kind === "data" && e.dir === op.file.dir && e.name === op.file.name);
      const entry: CardEntry = { name: op.file.name, kind: "data", seconds: 0, tracks: 0, written: clockParts(store), dir: op.file.dir, scenes: storedSceneCount(ctx) };
      if (!roomFor(store, entry, at < 0 ? undefined : cardEntries(ctx)[at])) return false;
      // The file and its entry go in one operation of the store.
      store.operation(() => {
        void store.set(filePath(entry), toJson(captureSettings(store)));
        const entries = cardEntries(ctx);
        updateCard(ctx, at < 0 ? [...entries, entry] : entries.map((e, i) => (i === at ? entry : e)));
      });
      return true;
    }
    case "settings.load": {
      const entry = cardEntries(ctx)[rowOf(ctx, op.file)];
      const held = entry ? store.str(filePath(entry), "") : "";
      if (!held) return false;
      putBackSettings(ctx, held);
      return true;
    }
    case "recorder.arm":
      // A card with no room for a second of take leaves Record doing nothing.
      if (takeRoom(store) <= 0) return false;
      void store.set("sd.rec", "armed");
      return true;
    case "recorder.record":
      recordTake(store);
      return true;
    case "recorder.pause":
      pauseTake(store);
      return true;
    case "recorder.stop":
      stopTake(store);
      return true;
    case "playback.start": {
      const row = rowOf(ctx, op.file);
      if (row < 0) return false;
      startPlayback(store, row);
      return true;
    }
    case "playback.pause":
      pausePlayback(store);
      return true;
    case "playback.stop":
      stopPlayback(store);
      return true;
  }
}
