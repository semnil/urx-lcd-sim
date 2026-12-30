# Screen inventory

> 日本語版は [../ja/screen-inventory.md](../ja/screen-inventory.md) を参照してください.

The LCD screens shown in the URX44V/44/22 user guide (English, revision E0), and their implementation
status in the simulator. The "Ref." column is the user guide page number. IDs such as `p046-1` and
`wide/p041-2` in the text are the files of captures extracted from that page; where they are and how
they are named is in [the "How the values were sampled" section of design-tokens.md](design-tokens.md#how-the-values-were-sampled)
(`reference/` is gitignored; how to regenerate it is in [the "Where the appearance comes from" section of README.md](../../README.md#where-the-appearance-comes-from)).

"Screen ID" is the identifier registered in `ScreenRegistry`, and `buildRegistry()` in
`src/screens/index.ts` is the only place a screen is registered.

Which screen leads to which is drawn in [screen-map.md](screen-map.md).

## Standard Mode

### HOME / SCENE

| Screen | Screen ID | Ref. | Status |
| --- | --- | --- | --- |
| HOME (Overview) | `home` | p46-52 | Built |
| Channel bank list | `bank-select` | p48 | Built |
| Sends destination picker | `sends-select` | p52 | Built. A sheet over HOME's main area; the side rail stays HOME's |
| SCENE (menu) | `scene` | p75 | Built. Opened from the scene name at HOME's top left |
| SCENE LIST | `scene.list` | p75-78 | Built (Store/Recall and Edit) |
| RECALL SAFE | `scene.safe` | p79-80 | Built (System firmware V1.5). Opened from [Recall Safe] on SCENE's menu |
| Title entry | `scene.title` | — | Built. Opened from [Title] on SCENE LIST's Edit tab and from [Store] on its Store/Recall tab. [Save as], [New folder] and [Rename] on SAVE/LOAD, [Rename] on RECORDER and [Format microSD] on TOOLS open the same screen as `microsd.name` ([Save as], [New folder] and [Rename] open it on the card's keyboard, with the extension outside the field; [Format microSD] titles it `Volume Label`, takes up to 11 characters and lets [OK] go on with the field empty). The guide has no figure of it |

### SETUP

| Screen | Screen ID | Ref. | Status |
| --- | --- | --- | --- |
| SETUP GENERAL (top menu) | `setup` | p53 | Built |
| Operation Mode | `setup.mode` | p42-43, p126 | Built (the screens after choosing Simple are left out) |
| Version | `setup.version` | p54 | Built (Total Version and the simulator's own APP Version) |
| License | `setup.license` | p55 | Built (the simulator's own license, the repository's LICENSE) |
| Language | `setup.language` | p56 | Built (English only; Japanese and Chinese cannot be chosen) |
| Brightness | `setup.brightness` | p57 | Built |
| User Defined Knobs | `setup.udk` | p58, p161 | Built |
| Sampling Frequency | `setup.rate` | p59 | Built |
| Output Patch | `setup.patch` | p60-61 | Built (Analog / USB tabs, output source picker sheet) |
| Peripheral | `setup.peripheral` | p62-63 | Built (Main / HDMI tabs) |
| Power Management | `setup.power` | p64 | Built |
| Date/Time | `setup.datetime` | p65 | Built (popups for the date and time and for the time zone; the guide has no figure of them) |
| Software Integration | `setup.integration` | p66 | Built |
| Console Lock | `setup.consoleLock` | p67 | Built (System firmware V1.5). The lock screen it lays over the glass is not a screen of its own; the guide has no figure of it |
| Change Password | `setup.consoleLock.password` | p67 | Built. The guide has no figure of it |
| Type the password | `setup.consoleLock.enter` | p67 | Built. The guide has no figure of it |

### MONITOR

| Screen | Screen ID | Ref. | Status |
| --- | --- | --- | --- |
| MONITOR top menu | `monitor` | p68 | Built |
| Monitor (Level / Setting / CUE) | `monitor.level` | p69-71 | Built |
| Phones | `monitor.phones` | p72 | Built |
| Oscillator (OSC / Assign) | `monitor.osc` | p73-74 | Built |

### microSD (URX44V, URX44)

| Screen | Screen ID | Ref. | Status |
| --- | --- | --- | --- |
| microSD top menu | `microsd` | p81-82 | Built. USB Storage Mode is on the toolbar |
| USB Storage Mode | (no screen) | p83 | A button on the microSD top menu shows a confirmation dialog, and [OK] switches the mode |
| RECORDER | `microsd.recorder` | p84-88 | Built (Record assigns tracks; Play/Edit list the card) |
| Source picker for a recording track | (no screen) | p84 | RECORDER's Source button lays a sheet over the screen, in the layout of p106-2 |
| SAVE/LOAD | `microsd.saveload` | p89-91 | Built (Save/Load and Edit list the card, and write and read settings files) |
| TOOLS | `microsd.tools` | p92-94 | Built (Format empties the card, Test reports) |

### Channel screens

| Screen | Screen ID | Ref. | Status |
| --- | --- | --- | --- |
| Channel view | `channel-view` | p95-103 | Built |
| CH SETTING | `ch.setting` | p97-98 | Built (the Icon picker is left out) |
| INPUT | `ch.input` | p106-108 | Built |
| Input source picker | (no screen) | p106 | Built. INPUT's Input Source box lays a sheet over the screen (p106's figures are a mono pair's sheet; the bus sheet has no figure) |
| GATE | `ch.gate` | p109 | Built |
| COMP | `ch.comp` | p105, p111-112 | Built |
| EQ | `ch.eq` | p113-114 | Built (parameters and curve of the 4 bands) |
| SSMCS main | `ch.ssmcs` | p115-116 | Built |
| SSMCS COMP | `ch.ssmcs.comp` | p117 | Built |
| SSMCS COMP Side Chain | `ch.ssmcs.sc` | p118 | Built |
| SSMCS EQ | `ch.ssmcs.eq` | p119 | Built (3 bands) |
| INS FX | `ch.insfx` | p120 | Built (effect picker sheet, and the settings of the effect taken; the guide has no figure of it) |
| Parameter settings | `ch.effect` | — | Built (an FX channel opens it from its panel on the channel view; an insert is set on the INS FX screen itself; the guide has no figure of it) |
| DUCKER | `ch.ducker` | p121 | Built |
| GEQ | `ch.geq` | p122 | Built |
| DELAY | `ch.delay` | p124 | Built |
| SEND (SEND TO and SEND FROM) | `ch.sendto` / `ch.sendfrom` | p125 | Built |

### Parts added by System firmware V1.5

What revision E0 of the guide adds for System firmware V1.5 that is not a screen of its own.

| Screen or part | Screen ID | Ref. | Status |
| --- | --- | --- | --- |
| Submenu | — | p36, p39-40 | Built ("The submenu" below) |

## What this simulator does not build

In the user guide, left out of the simulator.

Two controls: [AUTO] on the channel view's head amp and [Auto Gain] on the INPUT screen. Neither is
a setting that is on or off — both run the auto-gain routine, and there is nothing here to run. They
are drawn where the unit has them, so the screens keep its layout, and take the face, name and band
of Operation Mode's unusable Simple Mode card (`--surface-disabled` / `--menu-text-disabled` /
`--btn-bevel-disabled`). These two draw their band through the corner map (`--pb-band`), so it is
named there as well: a band left lighter than the face stops the thing reading as a button. Each
takes the touch itself (`pointer-events: auto`) where the shared rule for an unusable button lets it
through: the cell behind [AUTO] opens the INPUT screen, so letting it through would change the screen
under a touch meant for the button. Their
corner turns in the steps the measured unlit family turns in (18% / 65% / 94% across the top, 0 /
60% / 90% at the foot) taken between this face and the panel. They hold no value, so the store
carries none.

| Screen | Ref. | Why |
| --- | --- | --- |
| Icon picker in CH SETTING | p97 | The icon drawings are hard to reproduce, so they are not drawn |
| Simple Mode as a whole (Setup Assistant, use-case selection, Simple's HOME and channel view) | p126-141 | Outside this simulator |
| Screens for the Cubase series (Input settings / Hardware settings / MixKey channel editor) | p168-170 | Outside this simulator |
| Initialize All Memories (reset to the factory state) | p178 | Outside this simulator |
| Initialize Current Memories (reset current values, keep scene memories) | p178 | Outside this simulator |

## Displays no image confirms

What the captures extracted from the user guide do not show. What is listed here is drawn from
instructions and inference, not from pictures of the unit. Where the drawing was later compared with
the unit, its row says so with the result and the model it was compared on; the date and the way it was
compared are not written here.

### Built, with no image at all

| Screen | Screen ID | What the images show |
| --- | --- | --- |
| Channel bank list | `bank-select` | Only HOME's bank button (p046-1 and others). No image shows the opened list. The band titles, names, arrangement, and face and name colours match the unit, and HOME showing through darkened around the list follows it (confirmed on a URX44V; small differences in position were accepted) |
| Confirmation dialog of USB Storage Mode | (no screen) | Only the button on the microSD top menu (p083-1, wide/p081-1). The guide does not show the dialog itself. The entering dialog's wording, line breaks, mark and [Cancel] / [OK], and the leaving dialog's wording and line breaks (three lines), match the unit (confirmed on a URX44V) |
| Source picker for a recording track | (no screen) | Only RECORDER's Source button (p084-2). The Track Count list is in p084-3. The title, names, arrangement and back button match the unit (confirmed on a URX44V) |
| Parameter settings | `ch.effect` | Nothing. D0 p113-1 is [No Effect], and the middle the controls stand in is black. Rev-X Hall's rows, the readout bar's order, the value framed on opening and the value boxes without units follow the unit (confirmed on a URX44V) |
| An FX channel's panel and the EFFECT TYPE screen | `ch.effect` | Only the FX strip on HOME (p049-3). The arrangement follows what the unit shows |
| MONITOR's Source sheet | `monitor.level` | Only the Source button (p070-1). The guide does not show the sheet itself. The title, names, arrangement and back button match the unit (confirmed on a URX44V) |
| The STREAMING input source sheet | (no screen) | Nothing. The sheet lies over STREAMING's INPUT screen. The title, names, arrangement and back button follow the unit (confirmed on a URX44V) |
| SEND TO, and SEND FROM on a strip other than MIX 1 | `ch.sendto` / `ch.sendfrom` | Only MIX 1's SEND FROM (p125-1); D0 p116-1 shows SEND TO as it was before System firmware V1.5. The side menu, the cards on each page, the arrows and the captions follow the unit (confirmed on a URX44V) |
| The GEQ Link dialogs | `ch.geq` | Only [GEQ Link] (p122-1). The wording, the mark and the answers of `Make Link GEQ Parameters?` and `Break Link GEQ Parameters?` match the unit, [Cancel] standing at the foot on the right in the first and its two answers across the middle with the question higher up (confirmed on a URX44V). The exact place of those answers follows no image |
| RECALL SAFE's Input tab, and its states other than all lit | `scene.safe` | Output's left end with every row lit (p079-1) and Others lit (p080-1). Input's rows, columns and black cells, the faces of each state, Source going by pairs, HA opening with Source, and what a recall was seen to keep ("RECALL SAFE") follow the unit (confirmed on a URX44V). The colours of the states p079-1 does not show, and where Input's scrolled columns start, follow no image |

### The screen exists, but no default state draws it

- microSD card not inserted — the captures (p086-1, p088-1, p089-1, p090-1, p092-1, p093-1) all have
  a card in, showing a file list and the free space. None shows an empty list or "No card mounted.".
  The simulator likewise starts with a card in the slot. The microSD top screen with no card follows
  the unit (confirmed on a URX44V): it draws no [Recorder], [Save/Load] or [Tools], writes
  `Not inserted microSD card` in white on the row they stood on, and keeps only the `microSD` title
  and the HOME button on the toolbar. The line is set at 11.5px, a size under the names [Recorder]
  and the rest carry. RECORDER, SAVE/LOAD, TOOLS, and the name entry [Save as] opens on SAVE/LOAD,
  turn into this state of the microSD top when the card goes. The name entry [New folder] and
  [Rename] open, and recording mode, do the same here. How the card goes back in is under "What moves
  but does not do what the unit does" in [known-issues.md](known-issues.md).
- What TOOLS' Format and Test do once pressed — there is no figure. They follow the unit (confirmed on a
  URX44V): [Format microSD] opens the keyboard screen under the title `Volume Label`,
  with the card's volume label in the field. A volume label takes up to 11 characters, and [OK] goes on
  with the field empty too; a card formatted so reads as `Untitled` on a Mac, and the unit's field reads
  `Untitled` the next time. That [OK] brings up a warning in a yellow frame with a triangle "!" mark,
  over three lines (`Formatting will erase ALL data on this card.` /
  `Formatting time depends on card capacity.` / `(Approx. 3 minutes for 128GB)`) and [Cancel] / [OK].
  The warning's [Cancel] returns to the Format screen, and its [OK] holds up a modal with the turning
  ring and `Formatting in progress...`, then returns to the Format screen. [Test microSD] starts
  without asking, holds up a modal with the turning ring and `Testing in progress...`, and shows the
  result a few seconds later.
- RECORDER's Play tab stopped or paused — the only figure is p086-1, playing. It follows the unit
  (confirmed on a URX44V): before a file is started and after [■], neither the counter nor
  the frequency shows, the progress bar is grey throughout, and the button left of the bar greys its
  mark. Paused, the counter and the frequency show, the bar is blue as far as the file has played, the
  file keeps the speaker, and that button's mark is white, a touch on it bringing the cursor back to
  the file. [Play/Pause] carries the green triangle in both. The eject button can be used stopped, and
  paused it takes the face of a button that cannot be used (confirmed on a URX44V).
  The triangle follows the picture in the guide's description.
- The channel view of the STEREO bus — the channel view figures are of input channels (p095-1, p103-1
  and others) and of STREAMING (p103-2). None has the STEREO bus open. The channel selector
  (`STEREO L` / `ST`), the blocks (EQ, INS FX, BALANCE, LEVEL, CUE, ON and the meter), the left panel
  and the four cells along the foot match the unit (confirmed on a URX44V).
- HOME with the right-hand channel of a stereo-linked pair selected — D0 p047-1 has the left-hand one
  selected, but no figure has the right-hand one selected. With the right-hand one selected its frame
  runs round the heart mark on its left side, as on the unit (confirmed on a URX44V).
- A stereo channel's INPUT screen — p106-1 is a mono channel, and p106-2 and p106-3 are the source
  sheet laid over it. CH 5/6 fed from `AUX IN`, `MIC/LINE 1/2` and `None` match the unit (confirmed on a
  URX44V).
- A channel with its polarity inverted — no figure shows a lit Φ, on the channel view, on HOME or on
  INPUT. The lit colour (orange), and a stereo channel's HOME mark lighting for the side it shows,
  match the unit (confirmed on a URX44V).

### Models

HOME's captures have three INPUT bank marks, that is, they are of a model with 10 inputs. None shows
a URX22 with two marks, and no display specific to the URX44 is confirmed, by an image or on the unit. Of the
displays specific to the URX22, the connector [HI-Z] stands on, the layout of SETUP's menu, the question
[All Input] / [All USB DAW] ask and the names in HOME's bank list were checked on the unit (a
URX22).

## Head amp in the channel view

The analog head amp (`A.Gain` -8..+70 dB, -8..+40 dB with HI-Z on; [+48V], [HI-Z], [Clip Safe]) belongs to the MIC/LINE
connector, not to a channel. A channel whose input source is MIC/LINE shows that connector's head amp:
a mono channel the connector at its own place in its pair (with CH 1/2 on MIC/LINE 3/4, CH 1 is on 3
and CH 2 on 4), a stereo channel the connector of the side in view. Two channels on one connector show
the same values, and turning or switching them on either moves both. The values are kept under the
mono channel of the connector's number. A.Gain, +48V, HI-Z and Clip Safe were checked on the unit: with
CH 1 and CH 3 on the same connector, a change on one shows on the other (confirmed on a
URX44V). On a URX22, A.Gain, +48V, Clip Safe and [HI-Z] were checked
to belong to the connector rather than the channel too.

On any other source a channel shows that source's `D.Gain` (-24..+24 dB). The D.Gain belongs to the
input source, not to a channel. Channels on one source, mono or stereo, show the same D.Gain, and
turning it on any of them moves it for all (so the two channels of a mono pair cannot differ, even on
`MONO x 2`). A source keeps its value while no channel is on it, and going back to it brings the value
back. As shipped, USB MAIN A / B / C and USB SUB are at -14 and every other source at 0; where the
values are kept and what they ship at is `src/model/source-gain.ts`. While the source is `None` no gain
is shown (the INPUT screen's left panel carries the level bar alone). The A.Gain stays where it was
while the source goes back and forth. What belongs to the analog head amp — the +48V
and HI-Z cells of the status panel, AUTO / SAFE, the INPUT screen's [+48V], [HI-Z], [Clip Safe] and
[Auto Gain], and the +48V mark on HOME's strip — goes away for that time too (the NOTE in the user
guide's "INPUT screen" and the description of each button). The channel view's [SAFE] is the
connector's Clip Safe, the same switch as the INPUT screen's [Clip Safe]. The decision is made in one
place, `micLineConnector()` in `src/screens/head-amp.ts`.

The head amp moves in 1 dB steps; the value is rounded to an integer and gets a `+` only when it is
above 0 (`+14` / `0` / `-8`; the readout bar shows `+14dB`). Faders keep two decimal places.

Dynamics threshold and range are integer dB (`-33dB` / `-25dB`, p105-1 / p109-1), a value holding a fraction
read with the fraction cut toward zero (-45.5 dB on GATE, COMP or DUCKER reads `-45dB`; confirmed on a URX22 and a
URX44V), and makeup gain
has one decimal place (`18.0dB`). A time is spelled differently for the same value: `34.58m` in the
panel's value box and `34.58ms` on the readout bar (p105-1 / p109-1). A time that can go past one
second switches to seconds from 1000 ms (`1.0s`, p121-1). No space goes before the unit. Frequency
is read to three figures (`80.0Hz` / `440Hz` / `1.00kHz` / `11.8kHz`) and switches to kHz from 1 kHz, and a value
box that has a caption shows no unit (`80.0` and `80.0Hz`, p106-1).

HI-Z belongs to the input jack, not to every MIC/LINE connector: MIC/LINE 3 and 4 on the URX44 and
URX44V, MIC/LINE 2 on the URX22. On a channel that is not on one of those, that cell of the head amp
status panel is empty, and the INPUT screen shows no button for it. While HI-Z is on, that connector's
A.Gain runs -8..+40 dB. An A.Gain above +40 dB comes down to +40 dB when HI-Z is switched on, and stays
at +40 dB when HI-Z is switched off again (checked on a URX44V). On a URX22, HI-Z on MIC/LINE 2
and A.Gain stopping at +40 dB while HI-Z is on were checked. The push-down is
`hiZWriteRule()` in `src/screens/head-amp.ts`. The knob's direction is in [the "Strip rotary" section
of design-tokens.md](design-tokens.md#strip-rotary).

When the input of a connector with Clip Safe on clips, the unit takes the input about 23 dB down and
brings it back after about 5 seconds, and the A.Gain value and knob do not come down (checked on a
URX44V). In the simulator, a reading that finds the input over 0 dB, where the meter's clip mark
lights, still shows the clip; after it the input is held 23 dB down, and let back up 5 seconds after the
last clip. A clip read while it is held down counts again, and one read as soon as it is let back up
holds it down again at once. While it is engaged, INPUT's [Clip Safe] and the channel view's [SAFE] turn
from the lit cyan to the orange of a lit GATE switch. Clip Safe stays engaged while clipping continues. It is `clipSafe()` in
`src/screens/signal-flow.ts`.

In the synthetic signal, a MIC/LINE connector's input rises by as much as its A.Gain does, and its peaks
start to reach 0 dB at an A.Gain of +44 dB (at the factory -8 dB it averages -58 dB). Channels on one
connector read the same input. INPUT's two meters and the meter in the channel view's input area read
the channel's input, and the EQ, INS FX, fader and [ON] do not move them ("The signal the meters read").

The figures disagree on a space before the unit (D0 p114-1 has `-69 dB`, p105-1 and p111-1 have
`-33dB`). The unit has no space, consistently.

## Stereo input channel colors

On URX22, CH 3/4, CH 5/6, CH 7/8 and CH 9/10 each carry their own CH SETTING > Color.
The two lanes of a stereo input share that color; it is independent of the mono inputs CH 1 and CH 2.

## Stereo link (Signal Type)

`Signal Type` in CH SETTING is held not by one channel but by a pair of adjacent mono channels
(CH 1 and CH 2, CH 3 and CH 4), and is chosen from `STEREO` (stereo link) and `MONO x 2` (two
independent channels). Switching it on either channel's screen writes to both. The decision and the
write are in one place, `src/screens/stereo-link.ts`.

- HOME draws a heart mark in the gap between the two strips, between the pair's PAN sliders. The
  mark is drawn by the right-hand channel of the pair, and only in a bank where its partner stands
  next to it (the NOTE on p49 of the user guide; the capture is D0 p045-1). The mark is a black circle
  (16px diameter) with a white heart (10x10px), standing where the center of the gap and the center
  of the PAN slider meet.
- At the height where the selected strip's frame reaches the mark, the frame does not break but goes
  around the mark's circumference in an arc (the capture is D0 p047-1). The arc appears on the selected
  side and not on the other, and is drawn out to the outer edge of the straight frame (half the gap −
  the frame's width), a position that covers what the notch cuts out of the frame. The arc sits on
  the edge the way the straight frame does, so its band straddles the edge of the notch (sticking out
  by half its own width). The heart shrinks by the arc's width. For the frame itself see
  [HOME strip layout](#home-strip-layout).
- Paired or not, the meters on HOME and in the channel view stay one per channel. How this differs
  from the user guide's p102 is under "What the unit itself does not do" in
  [known-issues.md](known-issues.md).
- On the GATE, COMP, EQ, INS FX and SSMCS screens of a pair, the IN / OUT meters at the bottom right
  are stereo, two bars for IN and two for OUT. The left bar reads the lower-numbered channel and the
  right bar the other (confirmed on the unit; for the sides, a signal sent from USB
  MAIN to the CH 3 / CH 4 pair showed CH 3 on the left and CH 4 on the right).
- The INPUT screen's meter, and the side-chain meter on the left of the SSMCS COMP and COMP Side Chain
  screens, stay one bar on a pair (confirmed on the unit).
- `PAN` / `BAL` buttons appear under Signal Type in CH SETTING while `STEREO` is chosen, and not
  otherwise (the capture is p098-1). Choosing `BAL` changes `PAN` in the channel view to `BALANCE`,
  and HOME's slider points at the same value. This choice is also written to both of the pair. The
  pair has one BALANCE, held by the lower-numbered channel (`ch.ch1.balance` for CH 1 and CH 2), and
  the two screens show the same value. With `PAN`, each channel holds its own `pan`.
- A pair set to `STEREO` comes up on `BAL` (p098-1; confirmed on a URX44V, on CH 3/4). Each of the three transitions — into `STEREO`,
  between `PAN` and `BAL`, and out of `STEREO` — places both channels again. `PAN` puts the
  lower-numbered channel hard left (L63) and the other hard right (R63); `BAL` and unlinking put both
  in the centre (C). What is placed is the channel's own position and the position of each of its
  sends. The same holds on a URX22's CH 1 and CH 2 (confirmed on the unit).
- A linked pair holds one set of values. A write to either channel reaches the other, and linking
  copies the lower-numbered channel's values onto the other. Unlinking puts nothing back. What each
  member keeps its own of is the head amp (A.Gain, Clip Safe, Φ, +48V, Hi-Z), the input source, the
  name, the colour, and the position outside `BAL`. Signal Type and `PAN` / `BAL` are the pair's
  and are written to both; the insert and the BALANCE stay held by the lower-numbered channel. A
  linked pair put back with two CUEs, by a browser save from a version whose channels each held their
  own, takes the lower-numbered channel's. Linking also gives the other channel's RECALL SAFE row the
  lower-numbered channel's [Safe] and selections (confirmed on a URX44V; "RECALL SAFE").

`src/screens/stereo-link.test.ts` pins the behavior, and "the stereo-link mark between two strips" in
`src/style/columns.test.ts` pins the mark's position.

## A MIX bus's BUS Type and Pan Link

A MIX bus's CH SETTING carries two more rows under Color / Icon / Name (D0 p093-2). `BUS Type` is a
136px pulldown on the third row, the row Signal Type takes (the box is x77..212 / y157..196 in
D0 p093-2), and `Pan Link` is an 86px button on the fourth, where `PAN` / `BAL` stand (x317..402 /
y209..248). The second row carries EQ Type ("Flex12GEQ on a bus" below). No other bus and no channel
carries either.

- `BUS Type` is `VARI` (a level per send) or `FIXED` (one fixed level), and ships on `VARI`. Its list
  opens under the box, with `FIXED`'s face meeting the foot of the glass.
- Taking a type resets every send into that bus — the level to the bottom of its fader, and the
  switch to the side the type taken decides (`FIXED` off, `VARI` on). Taking the type back resets it
  again rather than putting back what was there.
- A send into a `FIXED` bus loses [PRE], the pan slider and its value from its card on the SEND screen, and its knob
  is bound to nothing. What goes keeps its room, so nothing else on the card moves. On the unit's
  screen (confirmed on a URX44V) its division of the readout bar reads `Level` over `Fixed`, as bright as
  the division beside it; HOME's [Sends] view reads the strip's level as `Fixed` and stops turning it,
  dark only while the send is switched off; and back on `VARI`, [PRE] shows the tap as it was before.
- `Pan Link` makes each send into that bus follow the position of its own source channel. While it is
  on the row is named after the source's own position, as the stereo bus's cell names it (`Pan` for a
  channel placed by its PAN, `Bal` otherwise), reads the source's value, and turning it turns the
  source's own position (confirmed on a URX44V: CH 3 at L20 read `Pan` L20, and one step took CH 3's PAN
  to L21; CH 5/6 at L20 read `Bal` L20, and one step took CH 5/6's BAL to L19). Switching it on moves each send's own placing to its source's position, and while it is on
  a move of the source's position moves the send's with it; switching it off leaves each send where its
  source was and does not bring back the placing it had before (confirmed on a URX44V and a
  URX22). On a linked pair set to `BAL` the two sends hold one placing, and Pan Link puts both at the pair's
  balance; set to `PAN`, it puts each at its own channel's PAN (confirmed on a URX44V, on CH 3/4).
- `Pan Link` can be switched on only while the bus is `VARI`. Taking `FIXED` switches it off; while the
  bus is `FIXED` the button keeps its place and cannot be taken, and it stays off when the bus goes back
  to `VARI` (confirmed on a URX44V and a
  URX22).

The decision is in one place, `src/screens/mix-bus.ts`, and `src/screens/mix-bus.test.ts` pins it.

## Flex12GEQ on a bus

System firmware V1.5 lets the stereo bus and the MIX buses run Flex12GEQ, a 31-band graphic EQ, in
place of their 4-band EQ (p97-98, p104).

- CH SETTING of the stereo bus and of a MIX bus carries `EQ Type` on the second row, where a mono
  channel's COMP / EQ stands (the box x317..452 / y105..144 in p098-2): `4band PEQ` or `Flex12GEQ`, shipping
  on `4band PEQ`. While the bus runs Flex12GEQ, `GEQ Limit` stands on the fourth row under BUS Type
  (x77..212 / y209..248 in p098-2): `±15dB`, `±12dB`, `±6dB` or `-24dB`, for the side in view (L or R), shipping on
  `±15dB`. Both lists read so, top to bottom, and the stereo bus's CH SETTING carries the two in the MIX bus's places, its third row empty (confirmed on a URX44V). EQ Type's list hangs under its box and GEQ Limit's opens beside it, its foot level with the box's foot, both on BUS Type's 31px rows (confirmed on a URX44V, where they open). Coming and going, GEQ Limit moves no other field. Over 48 kHz EQ Type is left out, as the unit drops the item.
- Switching the EQ Type, either way, switches the bus's EQ and both sides' [GEQ] on, flattens the curve the
  EQ 1-knob works from, puts the 4band PEQ (each band's ON, filter type, Q, frequency and gain) and the EQ
  1-knob's type and level back to their factory values, and on a MIX bus switches the GEQ Link off (confirmed
  on a URX44V with the EQ 1-knob off: on the stereo bus and MIX 1 either way, and on MIX 2 to Flex12GEQ). Taking
  Flex12GEQ with the EQ 1-knob on also switches the 1-knob off (confirmed on a URX44V, on the stereo bus and MIX 1). Each side holds its own [GEQ] switch and GEQ Limit (confirmed on a URX44V). The simulator ships every bus with its GEQ Link off, as a unit reset to the factory under System firmware V1.5
  holds it (confirmed on a URX22 and a URX44V).
- A narrower GEQ Limit pulls each band of the side into its window, `-24dB` taking every band above
  0 dB to 0 dB, and a wider one leaves them where they were pulled to. While the GEQ Link is on, the
  other side takes the same limit (confirmed on a URX44V).
- At a sampling frequency over 48 kHz a bus on Flex12GEQ goes back to 4band PEQ with every band of
  both sides at 0 dB, and stays there at a lower rate; its [GEQ] switches, limits and link stay as they
  were (confirmed on a URX44V, at 88.2 kHz).
- The channel view shows the GEQ area in place of the EQ area while the bus runs Flex12GEQ (p104-1).
  Its badge is the side's [GEQ], in the EQ's green. Under it a panel a pixel larger than the EQ's
  (x301..380 / y84..127, `--graph-bg`) holds a 1px slot for each band, 2px apart (x310..370 / y87..124,
  `--geq-slot`), and on each slot a 2x1 mark at the band's gain (`--geq-mark`): 0 dB on y105, and 1.2px
  to a dB, held to the slot's ends. Touching the area opens the GEQ screen.
- The EQ screen of a bus on Flex12GEQ, reached by the channel arrows from another channel's, reads `This channel
  has no EQ screen`. A scene or a settings file saved before the simulator kept the EQ Type puts a bus back on
  4band PEQ.
- HOME's strip of the bus names `GEQ` in EQ's place, lit in the EQ's green by the side's [GEQ] (confirmed on a
  URX44V).
- The GEQ screen (`ch.geq`, p122-1) sets one side of the bus, the side the channel selector stands on.
  - The toolbar carries [GEQ Link] (x147..249, the copy mark in its corner, `--geq-link-mark`) and the
    side's [GEQ] (x254..369). [GEQ Link] takes the channel arrows' face while the link is off and
    `--accent-selected` while it is on. While the link is off, a touch asks `Make Link GEQ Parameters?`
    beside the i mark, answered by [ST L → ST R], [ST R → ST L] and [Cancel] at the foot on the right; the
    side named first gives the other its band gains, and the link goes on. While it is on, a touch asks
    `Break Link GEQ Parameters?`, answered by [Cancel] and [OK] (confirmed on a URX44V). The simulator
    copies the GEQ Limit along with the bands, keeps both sides as they are when [OK] breaks the link,
    and names a MIX bus's sides in the answers as its toolbar does. The two answers stand side by side
    across the middle of the dialog, the question higher up over them (confirmed on a URX44V); the
    simulator puts the answers on y116..154 and the question on y53..96.
  - The GEQ graph (x0..419 / y50..89) draws the side's response over the 31 bands, each band a peaking
    filter of Q 3 (fitted to p122-1, where the curve lands half a pixel from the figure's on average), with
    a 3px dot on each band (`--geq-dot`; `--geq-dot-held` for the band holding the focus), a rule at the
    edge of each page and a window over the bands the sliders show (`--geq-window`). A touch on the graph
    brings the sliders to the bands under it. The guide draws the graph at ±15dB alone, 0 dB on y70 and
    14px to 15 dB; the simulator keeps that scale at every limit and stops a dot or the curve at the
    frame, which a cut past -20 dB at -24dB reaches.
  - The sliders (x0..419 / y101..220) show four bands at a time: seven pages of four, and a last page of
    three. A swipe to the left across them, off the boxes, shows the next four, and one to the right the
    four before (confirmed on a URX44V). Each band's box (52x28, the EQ screen's handle) stands at the
    band's gain, 3px to a dB at ±15dB with 0 dB on y161, and its bar (`--geq-bar`) runs between the
    0 dB line and the box. The rules, named at the left (`--geq-tick`), are, top to bottom: +15, +12, +6,
    0, -6, -12, -15 at ±15dB; +12, +6, 0, -6, -12 at ±12dB; +6, +3, 0, -3, -6 at ±6dB; and 0, -6, -12,
    -18, -24 at -24dB (confirmed on a URX44V). The guide draws ±15dB alone; at the other limits the
    simulator spreads the limit evenly between the same top and bottom rules.
  - A touch on a box takes the focus to its band, and a drag turns the gain in 0.5 dB steps inside the
    side's GEQ Limit. The box holding the focus is framed pink with a mark above and below it, and its
    column is lit; at either end of the limit the marks stop at the area's frame. The screen opens with
    the focus on the first band shown. A band keeps the focus while the sliders step to a page that does
    not show it, its dot on the graph alone lit, and its box is framed again back on its page (confirmed
    on a URX44V).
  - Available (x428..472 / y52..83) counts the bands that may still leave 0 dB: twelve, less the side's
    bands away from it. With twelve away, a band at 0 dB does not move, and nothing says why; its box
    goes grey, its face and its name letting the rules through, while its readout cell reads as before
    (confirmed on a URX44V). The simulator draws such a box at half its brightness.
  - The IN and OUT meters read the bus before and after its GEQ, and the readout bar carries the gains of
    the bands shown.
  - While the GEQ Link is on, a band set on either side is set on the other too, as the limit is
    (confirmed on a URX44V).
- The signal the meters read runs each side of a bus on Flex12GEQ through that side's bands, as the
  graph draws them, and passes it flat while the side's [GEQ] is off.

## Knob readout bar

The bar at the bottom of the screen reaches 420px, from the same left edge as the main area (x2) to
the left edge of the side rail (measured on p120-1 / p124-1). Its three dividers stand in the gaps
between neighboring strips (x105-106 / x211-212 / x317-318), so selecting a strip lines its white
frame up vertically with the dividers. The middle two cells are one strip + one gap wide (98 + 8), and
the end cells run from there to the ends of the bar.

The bar and the knob toggle button at the right end are the same height (39px) with their tops
aligned, and the main area ends at that top. The button is 52px wide, and the knob glyph inside it is
20px and sits slightly below the button's center. The text on the label band is a dark color drawn
toward the bar's color (`--readout-label` / `--accent-udk-label`), not black.

In USER DEFINED KNOBS mode each cell shows the value of the assigned parameter and its short name
(p038-4: `-4.00` / `Monitor 1`, `-14.0dB` / `OSC Level`). The short names, the three rows of the card
and the parameter a knob moves are held by the table in `src/model/udk.ts`. A knob with no assignment
shows `---` where the value goes (confirmed on the unit). As the unit ships, bank 1 has A = Phones 1 Level and
B = Phones 2 Level, bank 2 has A = Brightness Screen and D = Oscillator Level, bank 3 has A = Monitor 1 Level
and B = Monitor 2 Level, and the other knobs and bank 4 carry no assignment; bank 1 is the one shown.
The page number circle (26px diameter) straddles the top edge of the bar and stands over the middle divider. The page-turn chevrons at the
two ends are the same purple as the bar's face, and take a larger font size because the glyph is
small for its em. On a screen with more than four parameters, the page step is a solid 8x12 chevron
(x408..415 / y258..269 in p109-1).

USER DEFINED KNOBS mode goes off on HOME's SETUP, microSD and MONITOR icons, its scene name box and its
channel-bank button, on the back arrow onto SETUP, microSD or MONITOR, which carry no toggle, and when
SAVE/LOAD, TOOLS or RECORDER gives way to microSD's `Not inserted microSD card` screen once the card is
taken out. The mode itself goes off: the screen it was switched on at opens again without the bar. Every
other move keeps it on: the back arrow onto a screen that carries the toggle, the HOME icon, a channel's ‹ ›,
a touch on the screen that opens another (a strip on HOME to its channel view, a block to its screen),
tabs, page steps, sheets and lists. The bar was seen to go on the back arrow from SETUP's USER DEFINED KNOBS,
Brightness and Output Patch onto SETUP, from SAVE/LOAD, RECORDER and TOOLS onto microSD and from MONITOR's
Monitor, Phones and Oscillator onto MONITOR, and SAVE/LOAD, DATE / TIME and a screen under MONITOR were seen
to open again without it after the back arrow onto the screen above them. Sheets and lists lie over the bar, which stays drawn under them and
shows again once they close, and a dialog lies over it too. What shows of the bar at the foot of DATE / TIME's
[Date/Time] and TIME ZONE sheets is dark, as is the bar under the INPUT source sheet, EFFECT TYPE and
DATE / TIME's Date format list and behind SAVE/LOAD's eject dialog; the knob assignment and TOOLS's Volume
Label sheet cover the glass to their edges and leave none of the bar in sight, and the Sends destination
sheet covers the bar's place. Under each of those named here the knobs turn nothing. A touch on the edge of
[Date/Time], TIME ZONE or the knob assignment, on the dark around the Sends destination sheet (SETUP's icon
and the STEREO meter under it among them), on the dark around the INPUT source sheet (over the bar, left of,
right of and above its panel) or on the bar under the Date format list closes the sheet or the list, the
list's value staying as it was; one at the foot of the Volume Label sheet, SCENE LIST's title sheet or
SAVE/LOAD's [Save as] name sheet, and one on the dark around either of the
eject dialogs, the bar's place included, leaves it up. As each of these closes, the mode stays on. On an ordinary screen the bar lies over the screen's bottom
edge, SAVE/LOAD's [Save as] and SCENE LIST's [Store] included (confirmed on a
URX44V).
The simulator draws what shows of the bar dark under a sheet, a list or a dialog, and hides it under the
knob assignment and the title and name sheets; while one is up the bar's divisions and page steps take no
touch, drag, wheel, arrow key or Tab. A touch on the bar there is a touch on the bare screen around the
sheet: [Date/Time], TIME ZONE, the knob assignment, the Sends sheet and the channel-bank list close, and the
title and name sheets stay up. Over a picker sheet, a list or a dialog the layer itself takes the
touch, as it takes one anywhere outside its panel: a picker sheet and a list close, and a dialog stays up.
How the dark is drawn is under "Sheets over the screen".
The shell switches the mode off in one place (`src/app/shell.ts`) and holds the bar out of reach under a sheet
as it draws the screen; `src/screens/home.test.ts` holds the moves that switch the mode off, one of each kind
that keeps it on, the bar under each kind of sheet, list and dialog, and a touch on the bar under each sheet
the shell draws, and `src/style/columns.test.ts` holds what lies over the bar and the dark on it.

## Names of on/off buttons

A button that switches on and off keeps its weight whichever way it is set; the face color alone shows
the state. The switches set their names in the regular weight: [ON] / [CUE] / [PRE] (ON and CUE in p048-1),
AUTO / SAFE, the INPUT flags, the bank options and the block name boxes that switch their block. [1-knob]
sets its name one step lighter than bold, at 600 (p105-1, p111-1, p113-1), and the sample-rate buttons set
theirs bold. The block name boxes that switch nothing (INPUT, CH SETTING, SEND, FX1 / FX2) and the
indicator badges on HOME's strip are bold.

A name on a lit cyan face takes one of three colors. An on/off switch such as [ON] / [CUE] / [PRE] or
HDCP's [Enable] takes `--text-inverse`, a chosen option takes `--ink-on-lit`, and MONITOR's
[CUE Interrupt] / [MONO] and SCENE LIST's lit bank take `--surface`. Which face belongs to which is on
each token's row in [design-tokens.md](design-tokens.md).

## [ON] / [CUE] / [PRE] switches

The three are the same control, drawn at the same dimensions on HOME's strips, in the channel view, in
the SEND screen and on OSCILLATOR: 40x40, corner radius 3px, the bottom 4px a band, the label 13px centered on
the face above the band. Lit is `--accent-on` over `--switch-band-lit`; unlit is the pale `--accent-cue`
over the opaque `--switch-band` (156,150,156) for ON, CUE and PRE alike (y204..207 under CUE in p048-1).
`btn-switch` holds the dimensions, and `btn-on` / `btn-cue` / `btn-pre` the colors. OSCILLATOR's [ON]
stands on its output's sunk panel at x350..389 / y99..138 and turns its corners over that panel (p073-1).

## Operating the knob readout bar

On the unit the bar is a readout, and values are turned by the physical knobs below it. There are no
physical knobs here, so a cell holding a value is itself the knob (drag, wheel, arrow keys). An empty
cell turns nothing. USER DEFINED KNOBS mode is the same: a cell with an assignment turns that parameter,
and a `---` cell turns nothing. 1-knob does not stop USER DEFINED KNOBS mode: on every screen, with 1-knob
on or off, a cell with an assignment turns that parameter, as on the unit.
The unit's knob turns EQ's, COMP's and SSMCS's gains 1.0 dB a detent, and turns finer while it is pushed
in as it turns, 0.1 dB a detent (confirmed on a URX44V: a detent on CH 1's four EQ bands,
STEREO's EQ LOW, CH 1's COMP and CH 2's SSMCS SC, Low, Mid, High and Out Gain; pushed in on CH 1's EQ LOW
and COMP and CH 2's SSMCS Low and Out Gain). A detent of the unit's knob keeps the tenths a gain holds
(confirmed on a URX44V: CH 1's EQ L-MID from 1.5 dB to 2.5 dB, and CH 2's SSMCS SC, Low, Mid and
High Gain, SC from 5.3 dB to 6.3 dB). Here a detent turns EQ's, COMP's and SSMCS's gains 1.0 dB and
a detent with Shift 0.1 dB, keeping the tenths, from a cell, a value box or COMP's G handle, and a drag,
an EQ grip's included, stops on the tenths. The knob on the DELAY block of STREAMING's channel view does not
push in (confirmed on a URX44V), and the channel view's values turn the same detent with Shift as
without it.

There are four cells, so when a screen passes five or more parameters they are shown four at a time,
and `‹` / `›` appears at the end of the label band on the side where more follow (COMP in p105-1).
Pressing it swaps in the next four. Changing screens, stepping an effect's screen to another of its
pages and taking another effect return to the first page.

## Head amp column in the channel view

The column (x2..101, y50..227) holds, from the top: the name, the value box and knob, the input meter
to their right, the head amp status panel, and AUTO / SAFE. Measured on p099-1: value box x12..55 /
y77..98, knob 38x38 / y103..140, meter x71..74 / y78..133, status panel x6..97 / y141..186, AUTO and
SAFE 44x24 at y194. AUTO and SAFE take no side padding and centre their names on the face (AUTO at
x11..43 in p095-1).

The input meter stands in the same place on channel and bus strips alike. Buses with no head amp (FX,
MIX, STEREO, STREAMING) have no name, value, knob, status panel or AUTO / SAFE, and keep the meter
(p103-2). Touching this column opens the INPUT screen. STREAMING is the one bus it opens for; the
other buses have no input source. The name's line and the value and knob column keep their room empty, so a bus's meter also
stands at x71..74 / y78..133 (p103-2). A channel whose input source is `None` does the same, and its
status panel stays at y141.

The status panel is 2 columns by 2 rows: +48V, Φ / HPF, HI-Z for a mono channel. When the input
source is not MIC/LINE, the +48V and HI-Z cells are empty. The text is 13px, the same as
captions. A lit mark takes the colour of that item's own button: red for +48V, orange for Φ and cyan
for HPF and HI-Z. HOME's strip does the same — red for +48V, orange for Φ, cyan for HPF, and its
button's cyan for the INS FX mark. On a mono channel whose COMP / EQ type is SSMCS, HOME's strip shows `SSMCS` in COMP's
place, under HPF, and no `EQ`, lit in its switch's cyan while SSMCS is on (confirmed on a URX44V).

Φ is drawn as a 10x11 mark rather than a letter, the same drawing on HOME's strip, the channel view and
INPUT's [Φ] button: a bar 2 wide runs through a ring 7 high and out of it by 2px at each end (p048-1,
y151..161 in p095-1, y113..123 in p106-1; confirmed on a URX44V).

On any source other than MIC/LINE, a stereo channel's status panel carries the Φ alone, in the right
cell of the top row, with the left cell and the whole second row empty (x69..79 / y152..161 in p099-7,
x69..78 / y151..161 in p103-1). While it is on a MIC/LINE connector the +48V takes the left cell of the
top row, and on a connector with HI-Z the HI-Z takes the right cell of the second row; the left cell of
the second row stays empty (p099-5, p099-6). A
stereo channel inverts its two sides separately and the screens carry one side at a time. The Φ mark
is lit while that side is inverted, and the side is the one `‹` `›` and HOME's name area select.
HOME's strip shows the same side (x31..40 / y98..108 in p049-2, with the right half of the row
empty).

The processing block names (GATE / COMP / EQ / INS FX / DUCKER / DELAY) are switches, not labels:
pressing one switches that block on or off (60x20, the bottom 3px a shadow band, 7px from the top of
the block). A switch rounds its corners over four pixels, its top corners in three shades of its face
and its bottom corners in three shades over its band. The band's colour goes with the face: unlit
`--badge-band-off`, GATE and DUCKER `--badge-band-gate`, COMP `--badge-band-comp`, EQ `--badge-band-eq`,
DELAY and INS FX `--badge-band-fx` (p095-1, p103-1, D0 p098-2). A switch stands 14px in from its block's left
edge, GATE's and DUCKER's 13px (the same figures). Unlit is the pale `--badge-off`, lit is the block's color, and the name is black on the
face (white for COMP). A block with a value the knob turns takes the focus at the first touch on the rest of the block and
opens that block's screen at the next: GATE, COMP and DUCKER turn their threshold, DELAY its time, and COMP and EQ their
depth while 1-knob is on. EQ with 1-knob off and INS FX open the screen at the first touch.
DELAY's block turns its time as the DELAY screen's ms cell does, 1.00 ms a detent with the hundredths kept
(45.86 ms goes to 46.86 ms), and the same 1.00 ms with Shift held: the knob of STREAMING's channel view DELAY
block does not push in, so it turns the time no finer (confirmed on a URX44V).
The touch that only brings the focus does not sink the panel, which gains its frame alone; the touch that opens the
screen sinks it.

Under the value box (44x22) a block holds: for GATE and DUCKER three 14px lamps (5px apart), for COMP two 68x4
bars (input level and reduction) with a white vertical line at the threshold, for EQ a 78x42 panel
with three vertical rules, one horizontal rule and the curve (a line two rows deep reaching both sides
of the frame, its upper row `--eq-line` and its lower row `--eq-thumb-line`, y105..106 / x302..379 in p103-1), and for INS FX the effect name. DELAY's value box is 60x22 and stands at the height of the lamp row
(x405..464 / y92..113 in p103-2). COMP's value box stands 2px right of the middle and its bars 1px, both a pixel higher than
GATE's (x227..270 / y82..103, bars y110..113 / y119..122 in p095-1), and the threshold line reaches 3px past both bars (y107..125).

While 1-knob is on, COMP's value box reads the depth in percent with a circled 1 to its left and no threshold line on the
bars (x209..224 / y86..100 in p101-2), and keeps `--accent-focus-fill` whether or not it holds the focus, and EQ carries a circled 1 at the top left of its panel and the depth at the top right
(x305..320 / y87..101 and x350..376 / y89..98 in p101-4), its curve and the area under it in `--eq-focus-edge`,
`--eq-focus-line` and `--eq-focus-fill` whether or not the block holds the focus.

The GATE lamps light by the gain reduction (p100): the left one red when it has reached RANGE and the
gate is fully closed, the middle one yellow while the gate is opening or closing, and the right one
green when the reduction is 0 dB and the gate is fully open. This simulator's GATE closes to RANGE as
soon as the input is at or under the threshold and opens as soon as it is over, so the yellow one does
not light ([known-issues.md](known-issues.md)). Silence at the shipped Threshold -50 dB and Range -56 dB
lights the left one. No lamp lights while GATE is off.

A DUCKER can listen to every input channel, mono and stereo alike, and to the STEREO, MIX 1 and MIX 2
buses. The list names a channel by its numbers alone (`1`, `5/6`), the stereo bus `ST`, and a MIX bus
by its own name; the box over it carries the channel's own name (`CH 1`). The list is not a sheet: it
is a panel three rows by eight that opens under the box, with the mono channels along the first row,
the stereo ones along the second, `ST` at that row's far end (column 8), and the mixes on the third.
The DUCKER lamps light by how far it is ducking (p103): the right one green while it ducks nothing,
the middle one yellow while it ducks part of RANGE, and the left one red once it ducks all the way to
RANGE. No lamp lights while DUCKER is off (confirmed on a URX44V). How far it ducks
follows how far the strip chosen as Ducker Source is heard over the threshold: for a steady tone, none
a dB under it and all of RANGE a dB over it; for a noise-like key, a little from about 5 dB under it, then
about 6 dB deeper for each dB over it, stopping at RANGE (3 dB over at a RANGE of -6, 8 dB over at -70).
The values read at RANGEs of -6, -12, -24, -48 and -70 are kept as tables; a RANGE between two of them is
taken straight between the two, and one shallower than -6 scales the -6 values down by its share
(confirmed on a URX44V).

The channel view's [SEND] is 86x38, with face `--surface-btn` and a 3px shadow band at the bottom (x110..195 /
y144..181 in p095-1). The stereo bus carries it in the same place (p104-1).

## Channel screen toolbar

`‹ / channel name / ›` sits at the left end (measured on p105-1). The arrows are 40x40 (37px face + a
3px shadow band at the bottom), their chevrons reaching the edges of a 7x12 box (x19..25 / y15..26 in
p095-1), and the name's first line is in the regular weight (p103-2). The buttons are 4px apart, with face `--surface`. The name box has the channel's color
in its bottom 3px, and the same `--surface` face.

The icon row's band has a 2px rule (`--toolbar-edge`) on its left and bottom, and its bottom-left corner
is drawn in the unit's own pixels (`--toolbar-corner-*`). SETUP's gear, microSD's SD card and MONITOR's headphones are drawn pixel by pixel, each pixel at one of four
coverages in quarter steps (in D0 p047-1 the gear at x308..329 / y10..31, the card at x353..372 / y10..31, the headphones at x398..415 / y11..30). The band's width follows the icons on it: on HOME
and the channel views it spans x295..479 and the divider before HOME is the 1px `--toolbar-sep-home`; on
the screens with a back arrow it spans x384..479 and the divider is the 2px `--toolbar-sep` with the
`--toolbar-sep-end` row above and below it; on the screens that carry HOME alone (MONITOR, SCENE, SETUP,
microSD) it spans x432..479 and its left rule stands where the divider stands. A sheet's back button draws
its bottom-left corner the same way, in the `--sheet-back-corner-*` colors.

The box's width depends on the screen: 132px in the channel view, 53px on the screens further below
it (COMP, GATE, INPUT and so on). The icon is fixed 15px from the box's left edge, and in the narrow
box the name overlaps it.

The copy mark (10x10, `--chip-mark`) stands at the top right of the name, 5px in from the box's
corner. It appears on channel and bus detail screens but not on the screens further below them (COMP,
EQ and so on) nor on CH SETTING (D0 p092-1, p098-2). The simulator also shows the copy mark on STREAMING's detail screen,
where D0 p098-2 shows a pencil in a square.
CH SETTING's Icon box carries the chip's single-colour square in place of the icon (x221..234 / y69..82).

The channel color sits behind the name. In the narrow box the name overlaps it. The wide box draws a long name
whole, starting right of the color and not over it (eight `W`s, confirmed on the channel view on a URX44V). In the narrow box a name
that does not fit ends in `…` at the box's edge (confirmed on COMP's screen on a URX44V); it does not spill over the
neighboring button.

`‹` and `›` step the channel one at a time and leave the screen as it is. They step from the channel the screen is
drawing, and wrap to the other end at either end of the list. A mono input is one channel and every other strip is two, so a URX44V steps
CH 1 … CH 12, FX 1 L, FX 1 R, FX 2 L, FX 2 R, MIX 1 L, MIX 1 R, MIX 2 L, MIX 2 R, STEREO L, STEREO R, STREAMING L, STREAMING R.
The name's first line is the channel in view: a single number such as `CH 6` on a stereo input, L / R on the others. The narrow
box writes STEREO as `ST` and STREAMING as `STR`. The second line is the name set on the strip, the same on either channel. A
two-channel strip meters the channel in view alone in its gain column. The name box opens CH SETTING only on the
channel and bus detail screens, where it is the wide box with the copy mark. On the screens further below them and on
CH SETTING it neither sinks nor opens anything when touched.

GATE belongs to the mono inputs, COMP to a mono input whose COMP / EQ type is not SSMCS and SSMCS to one whose type
is, DUCKER to the stereo inputs, DELAY to STREAMING, and EQ to a mono input whose type is not SSMCS, the stereo inputs,
the MIX buses and the stereo bus. Stepped to a channel that does not carry the block (a mono channel on SSMCS on the
COMP screen, for one), these screens keep the channel's name in the toolbar, draw no title, and show `This channel has
no GATE screen` (`COMP`, `EQ`, `DUCKER`, `DELAY` and `SSMCS` in the same form) in the middle, with the knob readout bar
at the foot, its cells empty, the USER DEFINED KNOBS button at the bottom right, nothing to operate and nothing written
(confirmed on a URX44V).

At 176.4 and 192 kHz the stereo inputs' EQ is out of use: their channel view draws no EQ block, DUCKER keeping its
place, HOME's strip leaves its `EQ` mark out, and the EQ screen stepped to one of them shows `This channel has no EQ
screen at this sampling frequency` in the same form (confirmed on a URX44V). The EQ keeps its settings, and
the signal passes it untouched until the rate comes back down. At 96 kHz a stereo input keeps its EQ block and its `EQ`
mark (confirmed on a URX44V, on CH 5/6). The other strips keep their EQ at 176.4 and 192 kHz: CH 1, CH 3 and
CH 4 keep their `EQ` mark at both rates, and at 192 kHz CH 1, MIX 1 and STEREO keep their EQ block, MIX 1 and STEREO
their `EQ` mark, and the EQ screens of CH 1, MIX 1 and STEREO draw the graph and the knobs (confirmed on a
URX44V). At 192 kHz the channel views of CH 1 on COMP->EQ, CH 2 on SSMCS, FX 1, MIX 1, STEREO and STREAMING keep
every block (confirmed on a URX44V).

The screen name does not wrap.

The block name (COMP / GATE / EQ / DUCKER / DELAY / INS FX) stands in the middle of the toolbar, in
a box 116 wide and 40 high from x254 (37px face + a 3px shadow band at the bottom; p109-1, p105-1,
p113-1). Its right edge stands 14px short of x384, where the bar's right-hand group begins.
It is at a fixed position, not at the screen's center; unlit is `--badge-title-off` and lit is the
block's color. Pressing it switches the block
on or off. Each corner turns over four pixels: the top in three shades of the face with one more just
inside the turn, the foot in three shades over the band. The shades go with the colour it lights in.
The name is centered on the face excluding the shadow band, not on the box, and its text
has a size of its own for this box (`--fs-2xl`). A lit EQ box carries a curve at its
left in `--eq-badge-curve`: five 8px dots joined by a 2px line (x254..297 / y8..34 in D0 p106-1, the first
dot cut by the box's edge). On an unlit EQ box the curve is drawn in the graph grips' ring colour, `--handle-ring`.

Channel screens that switch nothing (CH SETTING, INPUT, SEND) show their own name in a box of the
same height, 116px from x254. Even the longest of the names, CH SETTING, is 112px of ink and leaves
2px inside the box on each side (x256..367 in D0 p092-1). The face is `--surface-sunken` and the text white, with no shadow band, and it cannot be pressed
(D0 p092-1 / p106-1 / p125-1). The screens of the line opened from the toolbar icons (SETUP, MONITOR,
microSD and below) have no box and put just the text in the center (p057-1 to p083-1).

p105-1 does not draw the copy mark because the mark does not appear one level below a detail screen.
In p099-1 it is there, though hard to see where it overlaps other lines.

## The three dynamics screens (GATE / COMP / DUCKER)

The three screens share one frame (measured on p105-1 / p109-1 / p121-1). On the left is the curve
panel (x21..220 / y51..223, face `--graph-bg`, a 1px `--surface` border), to its right a 6px gain
reduction bar (x228..233 / y118..225), and at the right end the IN / OUT meters (x430..473; bars
6px, 4px apart within a meter, 12px between meters, a 6x6 clip indicator, 3px between clip and bar,
the bar body y127..225, three rows of the unit's corner shades at each end of a bar). The bar dimensions
are shared with HOME's STEREO/CUE meter. A meter draws as many bars as the strip has channels.

The reduction bar reads what the screen's own block is holding down. GATE reads its RANGE while the
signal is at or under the threshold; COMP reads how far the
curve it is drawing sits under unity; DUCKER reads how far it ducks for
how loud it hears the strip named as Ducker Source (the DUCKER lamps paragraph of "Head amp column in the channel view"). IN and OUT read the
block's own input and output, so OUT reads that far below IN, less what the block adds back after it
(COMP's makeup) — where the makeup is deeper than the reduction, OUT reads above IN. A block that holds
nothing down (DELAY switched off, INS FX on [No Effect]) meters IN and OUT alike. The bar and IN / OUT
are read again by the ticker that keeps the meters moving without redrawing the screen.

On a stereo-linked pair, what each block's detector hears differs by block (confirmed on the
unit).

- GATE and INS FX (Compander) hear the louder of the pair's two channels, without adding them. Either
  channel's screen reads the same reduction, and both OUT bars come down by it.
- COMP hears the pair's louder channel from the moment the pair is linked. Once the linked pair goes
  into SSMCS (by `COMP / EQ` in CH SETTING, a scene recall or a settings file load alike), each channel
  hears its own channel. Leaving SSMCS does not undo this; linking the pair again does. A recall or a
  load that links the pair and takes it into SSMCS at once leaves it hearing the pair. While each
  channel hears its own, a screen's bar reads its own channel's reduction and each OUT bar comes down by
  its own channel's. Neither a scene nor a settings file carries this state.
- SSMCS's compressor hears each channel's own, and each OUT bar comes down by its own channel's
  reduction. DUCKER hears the strip named as Ducker Source.

The settings panels (x250..418 / 36px high / 8px apart) stack up from the bottom of the screen. The
bottom one is level with the foot of the curve panel: DUCKER has one (Threshold), COMP two (Attack /
Release), GATE three (Attack / Hold / Decay). Value boxes are 52x22, 7px in from the right edge.

The times stop on the unit's own settings, one a detent of its knob, and go no further at either end
(confirmed on a URX44V): Attack 0.092..80.00 ms over 227 stops, the same on GATE, COMP and
DUCKER; GATE's Hold 0.02 ms..1.96 s over 214; GATE's Decay and COMP's Release 9.3..999.0 ms over the
same 277; and DUCKER's Decay 1.3 ms..5.0 s over 122. A detent of the arrow keys or the wheel moves one
stop, with Shift held or not, and a drag runs evenly over the stops. A time that a browser save, a settings file
or a scene holds off these stops comes back on the stop nearest it, and the next save holds that stop.
Each reads to the places the unit prints it to: Attack to three places under 10 ms (`0.097m`) and two from there
(`10.12m`); GATE's Decay and COMP's Release to one (`9.7m`, `100.1m`); GATE's Hold to two under 10 ms (`9.75m`), one
below a second and two in seconds from there (`1.96s`); DUCKER's Decay to one, in seconds from a second too (`5.0s`)
(confirmed on a URX44V).

The handles (G / T / R / A / D) are 32px in diameter (face `--handle-face`, a 3px `--handle-ring`
rim), pulled in from the left and right ends of the panel by their radius. The handle touched takes the focus,
and that one alone has its rim in `--accent-focus` and `--handle-arrow` triangles on both sides of the way its value
moves (left and right for GATE's T, COMP's T and DUCKER's A and D; above and below for GATE's R, COMP's G and R and
DUCKER's R). The triangles fade out and back in over two seconds. No handle holds the focus when a screen opens.
Each handle is the control for its value and turns by a drag, the wheel and the arrow keys (b under "GATE screen" and
"COMP screen" and a under "DUCKER screen" in the user guide): GATE's T turns the threshold and R the range, COMP's T the
threshold, G the gain and R the ratio, and DUCKER's R the range, A the attack and D the decay. A drag runs the way the
triangles point, and COMP's R raises the ratio the further it is pulled down (a higher ratio takes the curve's right end
down; confirmed on a URX44V). While COMP's 1-knob is on no handle turns, G, T and R go to half-size rings without letters (a thin pale line
over a faint magenta face) and the curve turns magenta, the way the EQ draws its own (confirmed on a
URX44V); while Auto Makeup is on G does not turn.
A handle held by a press carries this rim and these triangles alone, without the browser's focus ring (which shows only
when the keys move the focus there). The triangles are drawn over every handle, so no handle nearby covers them.
A handle keeps its whole disc on the graph where its value would take it over the top or under the floor, the
edge of the disc on the frame (GATE's factory -50 / -56 puts R's rim at y221..222 and the frame at y223). A
handle on the frame shows no triangle on the frame's far side.

- GATE: transfer curve. Above the threshold the level passes as is, and below it the level is lowered
  by RANGE, so two parallel lines step at the threshold. T is the threshold, R the RANGE below it.
- COMP: transfer curve. `out = in + Gain`, bent at the threshold and laid down by the ratio. The bend is rounded
  over the Knee width (Soft 52 dB, Medium 16 dB, Hard 0 dB). G and R are at the panel's left and right ends, T stands
  on the rounded curve at the threshold. Ratio takes the stops listed under "The four SSMCS screens", and only the
  reading differs: from 100:1 up it keeps a decimal place (`100.0:1`, `500.0:1`; confirmed on a URX44V).
  At the top stop, INF:1, the curve runs flat above the threshold (confirmed on the unit).
- DUCKER: envelope. A trapezoid that goes down to RANGE while the key sounds and comes back when it
  stops. R is the height of RANGE, A and D the corners going down and up.

The transfer curve panels are -80..+20 dB on both axes, with one vertical and one horizontal rule at
0 dB. Where a rule crosses the fill under the curve it is drawn in `--graph-grid-lit` (x180 in p109-1). Each rule
covers one whole column or row of pixels (x180 and y86 in p109-1 and p105-1). The envelope panel is -100..+20 dB vertically, with a horizontal rule at the RANGE height and
vertical rules at A and D.

The reduction bar grows from the top down. Every block's reduction bar reads on one scale: 11/21 of the
bar at 18 dB, 11/14 at 36 dB and the full length at 60 dB, straight between them (`grBarShare`). The GATE,
DUCKER, COMP and SSMCS screens, INS FX's Compander, M.B.Comp's bands and the channel view's COMP block bar
(lit from the right) share it (the lengths read on the unit's LCD from these seven
bars are each within 0.9 mm of this scale, the largest gap being the Compander's 0.8 mm at 19 dB). GATE grows by RANGE while the input is at or
under the threshold. In D0 p103-1, RANGE -20 dB lights y118..174; on this scale it reaches y118..177.
The channel view's COMP block level bar and its threshold mark stand on the level meters' scale ("Meter
scale"). GATE's OUT meter reads that much lower than IN.

COMP and EQ have a [1 1-knob] button at the top right (x386..477 / y50..87, face `--surface-btn`, an
18px round mark with its 1 cut out in the button's face, its band `--oneknob-band` while off, its name 14.5px at weight 600
three pixels left and two low). COMP has the Auto Makeup dropdown to its left (x306..375 / y49..88) and Knee below
(x294..417 / y96..135). DUCKER has the Ducker Source caption and dropdown in the top row
(x352..418 / y52..91).

While 1-knob is on, the row stands on a panel `--oneknob-panel` reaching the right edge (y47..90): the level, framed (55x30,
x315..369 / y54..83), a line `--oneknob-link` (x373..382 / y68..69), and the button lit `--oneknob-lit` with its band
`--oneknob-lit-band` (p111-2, p113-2). On COMP the panel starts at x311 and Auto Makeup gives way to it; Knee keeps its
look and does not open. On EQ the panel starts at x179 and carries the kind
of curve first (Intensity / Vocal / Loudness, a 124x38 pill `--oneknob-type` ending at x306) in place of the band's shape,
and each grip is a ring of about half the size, without its name, drawn in the pale `--accent-cue` and hollow on the
graph's ground `--graph-bg`, that picks nothing. The curve's line turns from the green `--eq-line` to the magenta
`--accent-focus`.

1-knob's Level rewrites the EQ's four bands ("How 1-knob EQ works" in the user guide). It takes the four gains as they
stand when 1-knob goes on, or when the curve is changed to Intensity from another while it is on, and Intensity's Level sets
each gain to that gain times Level / 50 (as set at 50, flat at 0, twice at 100). Changing the kind of curve puts the Level on
the new curve's neutral point (50 for Intensity, 0 for Vocal and Loudness). Choosing the kind already in use changes nothing:
the Level and the gains stay as they are. Choosing Loudness sets LOW to Bell, Q 0.56, 90 Hz, L-MID to
Q 1.00, 400 Hz, H-MID to Q 1.00, 2 kHz and HIGH to H.Shelf, Q 1.00, 6 kHz with every band on and no gain, and its Level gives each percent
+0.20 dB to LOW, −0.20 dB to L-MID, +0.02 dB to H-MID and +0.10 dB to HIGH. Choosing Vocal sets LOW to HPF, 80 Hz, L-MID
to 335 Hz, H-MID to 3 kHz and HIGH to Bell, 8 kHz (Q 0.71 on all four) with no gain, and switches LOW off and the other
three on. Neither keeps the band switches it found. Its Level
follows a table a percent at a time: LOW comes on and its corner climbs from 80 Hz to 140 Hz, L-MID falls to −6.0 dB,
H-MID rises to +2.0 dB, and HIGH rises to +2.0 dB at 77% and is back at 0 by 93%. Every gain lands on a tenth of a dB
(an exact half toward +) and stops at ±18.0 dB. Switching 1-knob off leaves the bands where the Level put them.

The figures disagree on the number of IN / OUT meters on the dynamics screens. For the same mono
channel, D0 p099-1 and p113-1 draw two, and p109-1 and p120-1 draw one. The unit draws one for a mono
channel, so the count follows the strip's channel count. A stereo-linked mono channel draws two
([Stereo link](#stereo-link-signal-type)). An FX channel is the one block whose two
sides differ — one bar in and two out — because it is fed by one bus and returns a stereo pair.

## The effect screens

INS FX and an FX channel's effect are chosen with the effect-name button and set on that same screen.
The INS FX screen is the effect's settings screen, ready to turn the moment it opens (confirmed on a
URX44V). Steps 3 and 4 of the guide's "Operating the insert from the HOME screen
(Overview)" have an effect area that opens the parameter settings screen; the unit takes no such step.

An FX channel has no INS FX screen in between. Its panel on the channel view is three lines — the
channel's name (FX1 / FX2), a blank one, and the effect it is running — and the name is a label
rather than a switch, set in white across the middle of the panel (confirmed on a
URX44V). Touching the panel opens the parameter settings screen, whose toolbar carries
the effect-name button (with the popup mark) and the channel's name between the channel arrows and
the back button. The screen the effect is chosen on is headed `EFFECT TYPE`. The HOME strip does not
name the effect.

When the sampling frequency puts every effect an FX channel offers past its ceiling (FX 2 at
176.4 / 192 kHz), that strip keeps **the first line of its name row** and nothing else: no colour
mark, no second line, and none of the indicators, meter, [ON] / [CUE], rotary or level reading under
them. The strip's own face stays, and the rail along its foot is drawn dark grey in place of the
channel's colour. The strip can still be selected, and touching it no longer opens the channel view.
`‹` `›` still step onto FX 2 L and FX 2 R. There every channel screen, the channel view among them, keeps the
channel's name in the toolbar, draws no title, and shows `This channel is not available at this sampling frequency` in
the middle, with the knob readout bar at the foot, its cells empty, and nothing to operate: the name opens nothing, and
nothing is written. The name box there carries no colour, its icon square and rail the box's own face, and names the
channel on its first line alone. The Sends destination sheet leaves FX 2 out, and HOME's [Sends] on FX 2 moves to FX 1
when the rate goes up and stays on FX 1 when it comes back down (confirmed on a URX44V, at 192 kHz and back at 48 kHz). On SEND TO's page of FX buses the FX 2 card keeps its
`FX2` and nothing under it: no second line, no [ON], no [PRE], and no Level on the knob (confirmed on a
URX44V). A settings file loaded, or a unit coming back from storage, at 176.4 or 192 kHz with [Sends] on FX 2 puts
[Sends] on FX 1 the same way.

The guide carries no figure of either, so **the arrangement is this project's own**. What the guide
does fix is that the controls stand in the middle of the screen (the middle of D0 p113-1 is what
[No Effect] leaves empty) and that the input/output meters stand at the right.

The parameter settings screen holds eight controls to a page, four across and two down. The cells are
as wide as the DELAY screen's, 86, and 82 high, 2px lower than DELAY's 84, at
x12..411 / y53..224 on an 8px row gutter, the second row starting at y143. The columns follow the rule the oscillator's boxes follow: each one stands over the division
of the knob readout bar that reads it (x12, 116, 222 and 326, each within 0.5px of its division's
middle). A cell carries a 15px caption over its control, and a value that moves continuously
carries the 38px knob that turns it under the control. A value box is the 60x22 box the DELAY
screen's cells use, corners and all; a pulldown takes a 78x22 box. A switch is a button with its own name on it
(Gate and Sync, in the effects' paragraphs below). Each page
fills in fours from the lower row up: a page of four or fewer stands in the lower row (the second
page of Rev-X Hall, HPF and LPF), and a page of five to eight puts its first four in the upper row
and the rest in the lower one. The knob readout bar reads a row at a time, the lower row first, then the
upper one, each value in the division under its own panel: a division under a panel with nothing to turn
stays empty, and a row with nothing to turn takes no page of the knobs. The divisions follow the panels
as they do on every other screen. A page frames the first value
the bar reads as it opens or is stepped to. On Rev-X Hall this matches the unit (confirmed on a
URX44V). M.B.Comp does not use these panels at all: it is drawn in the frame the channel's own COMP
takes (see "M.B.Comp's four pages"). Clean is laid out as the unit lays it out (confirmed on a
URX44V): the first page's upper row is Volume / Distortion / Blend / Output and its lower row Treble /
Middle / Bass / Presence, the second page's upper row Cho, Off and Vib / Gate / SP Type and its lower row Speed /
Depth / Gate Level / Mic Position. Cho, Off and Vib take the upper row's first two places (the two tracks and the
gap between them, 190px), three buttons side by side with no caption, the one taken lit in the cyan
`--accent-selected` (the third reads `Vib`; confirmed on the unit). They are 59, 60 and 59 wide. Gate has no caption and carries `Gate` on its
own button, the dark button Cho, Off and Vib use, rounded on its left end as on its right since it is not one of a row (confirmed on a URX44V), and as wide as a panel, 86px. Cho, Off and Vib, Gate, SP Type and Mic Position stand on the glass with no panel under them, their buttons and
lists 36px high, nine tenths of the toolbar's 40px effect name. SP Type and Mic Position set their caption in the
dark grey `--text-muted` 4px apart over the list, stand caption and list at the foot of their place, and run their
list the width of the readout bar's division under it (x317..419 under the last column; confirmed on a URX44V). The upper row's SP Type comes
down until its list ends 8px over the lower row's
Mic Position caption, and the upper row's Cho, Off and Vib and Gate end where that list begins. Gate lights cyan when on, as Cho, Off and Vib do (confirmed on the unit). The 4px
between a foot list and its caption and the 4px under a foot list are the simulator's own, there being no figure.
Crunch, Lead and Drive are laid out as the unit lays them out too (confirmed on a URX44V): the first page's
upper row is Type (Amp Type on Drive) / Gain / Master (empty on Crunch) / Output and its lower row Clean's Treble /
Middle / Bass / Presence. The second page leaves Clean's Cho, Off and Vib, Speed and Depth empty and stands Gate,
Gate Level, SP Type and Mic Position where Clean does, drawn as Clean draws them. Type and Amp Type are not lists but
a value box over a knob, and turning the knob steps from one name to the next (confirmed on the unit).
Mono Delay's layout is the unit's too (confirmed on a URX44V): page one carries HPF / LPF / empty / empty in the
upper row and Delay / FB.Gain / Hi.Ratio / empty in the lower, page two Sync / empty / empty / BPM in the upper row
and three empty places and Note in the lower. The readout bar reads Delay / FB.Gain / Hi.Ratio / empty on page one
and HPF / LPF / empty / empty on the page stepped to from there, and three empty divisions and BPM on page two. Sync,
as Gate does, has no caption and carries `Sync` on its own button. Note is a list with no panel under it, as wide as
a panel, 86px, its caption and list standing at the foot of its place with the 4px between them and the 4px under
the list SP Type and Mic Position take. Sync stands at the height
Gate does, and Note's caption is the dark grey SP Type's is (confirmed on the unit). Ping Pong takes Mono
Delay's layout too (confirmed on the unit). Rev.R3 stands as the unit stands it as well (confirmed on a
URX44V, read on Hall; the three faces are built the same): page one Density / FB.Gain / E/R Delay / E/R Bal. in the
upper row and Rev.Time / Ini.Delay / Hi.Ratio / Diffusion in the lower, page two HPF / LPF in the lower row.
A pulldown with six options or more opens on a sheet rather than under its box. Note opens no sheet: its list opens
to the left of its box, three rows of five (its place confirmed on a
URX44V), over as little as it can:
2px clear of the Note box (x326..411) and of the readout bar (y233), at x60..323 / y107..230. The list is 264px wide,
wider than the room left of the box (x98..325, right of Sync), so its left end lies over the foot of
Sync (x60..97 / y107..121).
Every control but Cho, Off and Vib takes one place, and a list value whose name does not fit its panel (Pitch Fix's `Harmonic Minor` and the like)
ends in `…`; the whole of it is on the sheet. The
block's own input and output meters stand at the right (x430..473), in the place and at the size the
dynamics screens give them.

A value box and a reading print the number alone, with no unit (Hz, kHz, s, ms, dB, %), and the knob
readout bar under the screen keeps the unit, both as the unit does (confirmed on a URX44V). FB.Gain
and Pitch Fix's Coarse, Fine and Formant carry no `+` over zero and a `-` below it, in the box and on the bar
alike (confirmed on a URX44V and a URX22).

Each effect has its own form of reading (each printed alike on a URX22 and a
URX44V). Rev.R3's Rev.Time reads one decimal (`0.3`, `5.0`, `30.0`), and REV-X's Rev.Time
three figures rounded half up (`0.172`, `10.3`). REV-X's Rev.Time is the product of Rev.Time's share at its place
and the length at the Room Size's step, and Hall, Room and Plate share one table of steps (Room's Room Size n is
Hall's n + 11, and Plate's n is Room's n + 4). A guitar amp's Output reads 40·log10(p / 127) dB to one decimal at
place p (place 0 reads `-∞`). An M.B.Comp band's Gain runs 3 dB a step from -60 dB at place 1 to -24 dB at 13 and
1 dB a step above that, read in whole dB. The tables and laws are in `src/model/effects.ts`.

An effect with more than eight controls takes further pages, stepped by the round 36px page buttons
SSMCS uses, in the place SSMCS puts them (x4 and x386 / y117), where they lie over the corner of the
panel at that end. The end with nothing beyond it draws no button. The page goes back to the first when the effect is chosen again and when the screen is opened
from the channel view's panel (INS FX or an FX channel).

### Pitch Fix's three pages

Pitch Fix stands on three pages too (confirmed on a URX44V). [Correction] stands in the top
right corner of each (x390..476 / y50..78, where COMP's [1 1-knob] stands). A page that carries a name
writes it on a strip two panels wide (x12..202 / y106..130, the readout bar's own face and ink), over the
panels the name covers.

Page one carries Coarse / Fine / Formant in the lower row's first three places, under the `Pitch` strip.
Coarse is in semitones and Fine in cents, and the unit prints neither unit, in the box or on the bar (confirmed on a URX44V); the
bar alone spells the first row `Coarce`.

Page two stands none of its controls in the 86x82 panels page one uses: MIDI Control / Key / Scale stand down the left as a caption over a pulldown
(100 wide, 36 high, the pulldowns at x21 / y71, y131 and y191), and an octave of a keyboard stands beside them (x143..421 /
y96..222, seven white keys and five black) on a panel (x139..425 / y92..226, face `--surface-dim`) whose foot is level
with the Scale pulldown's. All twelve notes carry a 26px circle with the note's name,
drawn in [1 1-knob]'s lit face where the correction takes the note and in the face of the pulldowns
beside it where it does not. Touching a circle turns that note over and takes the Scale to `Custom`.
Choosing a named scale fills the twelve in, and so does changing the Key while one is named. While the
Scale reads `Custom`, neither choosing `Custom` again nor changing the Key moves them, and nothing takes
the Scale back out of `Custom` on its own (confirmed on a URX44V).
MIDI Control decides the Scale's list and the twelve (confirmed on a URX44V). `Off` lists every scale,
`Setting` all but `Chromatic`, and `Real Time` only `Custom` and `Single`. Under `Real Time` all twelve are off, and a
scale or a Key chosen there fills none in. Under `Setting` and `Real Time` a touch on a circle turns nothing over and
leaves the Scale as it is. Taking it onto `Real Time` turns the twelve off and takes any scale but
`Single` to `Custom`. Taking it from `Off` onto `Setting` turns them off onto `Custom` under `Custom` or `Chromatic`,
and leaves a named scale as it is. Taking it from `Real Time` back onto `Setting` or `Off` fills a named scale in
again at the Key it then reads, and leaves `Custom` empty. A browser save, a settings file or a scene that holds a
pairing these rules do not leave (notes lit under `Real Time`, `Chromatic` under `Setting`) is put back by the same rules.
The readout bar is empty.

Page three carries Limit Low / Limit High / Speed / Tolerance in the lower row under the
`Note Limit Low/High` strip, and Mix in the upper row's third place. The readout bar reads the lower row
first and Mix in the third division of its second row.

### M.B.Comp's four pages

M.B.Comp sets out no panels: like the companders it is drawn in the frame the channel's own COMP takes
(confirmed on a URX44V). It has four pages, stepped through by the same round
arrows the other effects use.

The first page carries the bands themselves. The plot runs frequency across it (20 Hz to 20 kHz,
logarithmic) and band gain up it, from the Gain's lowest step, -60 dB, to its highest, +18 dB. Each
band is filled from the crossover beside it to the next, as high as
its gain: Low in the transfer curve's own line colour, Mid and High in theirs. Five grips stand on it — L,
M and H at the middle of their band, moved up and down for its gain, and LM and MH where two bands meet,
moved across for the crossover. Out Gain stands to the right on a panel of its own (caption, value box and
the picture of a knob). The readout bar reads Low Gain / Mid Gain / High Gain / Out Gain.

Pages two to four are LOW, MID and HIGH, a band each. The plot is that band's transfer curve, its line and
fill the band's colour, with T (threshold) and R (ratio) on it. Down the right stand the band's name, its
[Bypass] button and the Attack and Release rows, where Release is the whole effect's. The readout bar reads
Threshold / Ratio / Attack / Release.

The measures come from the unit's own screens (confirmed on a URX44V). The curve's plot stands further left
than the other dynamics screens put theirs, from x4, and keeps the same 200px width; only the first page's
graph is wider, at 265px. Three reduction bars, 6px wide and 6px apart, stand with `GR` and `L M H` set
above them, their feet level with the plot's foot, in the middle of the gap between the plot and whatever
stands to its right (x211 on a band's page, x280.5 on the first). The open band's bar carries a white frame,
1px, a pixel clear of the bar and following its rounded ends. The Out Gain panel stands 68px from the right
edge.

The readout bar reads Low Gain / Mid Gain / High Gain / Out Gain on the first page, and L-M Xover /
M-H Xover on its second row (Release is not there). A band's page reads Threshold / Ratio / Attack /
Release, with that band's own Gain at the left of its second row. Every page frames the value it sets out in
a box: Out Gain on the first, Attack on a band's.

Switching 1-knob on from off puts each band's Attack and [Bypass], the Release, the two Xovers and Out Gain
back to the effect's own values and the Level at 0, and switching it off moves none of them (confirmed on a URX44V). Switching 1-knob on hands the
bands, Release, L-M Xover and M-H Xover to the unit: the boxes keep showing their readings and take no touch, [Bypass] leaves the page, and the knob strip carries its Level alone. The grips
on the plot go to half-size rings without letters, drawn in a thin pale line, their face and the curve's fill
a faint magenta and the curve's line magenta, as the EQ's do under its own knob. The channel's own COMP
draws G, T and R the same way while its 1-knob is on. A grip, its rim included, stays inside the plot's
frame.

Clean's Speed and Depth look and turn the same whichever of Cho / Off / Vib is chosen (the "Not available when "Cho"
is On." of "CLEAN Only" in the Effect Reference Guide is about the sound; confirmed on a
URX44V). While Sync is on, Mono Delay and
Ping Pong set Delay (Delay Time on Ping Pong) to the Note's value counted at the BPM (a quarter note is 60000 / BPM ms),
worked out again when Sync goes on and whenever Note or BPM moves, and stopping at the ends of the delay's range
(0.1..2700.0 ms on Mono Delay, 1.0..1350.0 ms on Ping Pong) ("Delay Section" in the Effect Reference Guide). The Delay
row keeps its usual face and still turns under Sync; turning it leaves Sync on (confirmed on a URX44V), and the next move of Note or BPM takes
it back to the note's length. Switching Sync off leaves the time where it is. Sync changes nothing about what the
Note box shows or what its list offers, and at 60 BPM no note value in the Note list is out of reach (confirmed on a
URX44V). With Sync off a move of the Note leaves the time alone (the Note is the
value "when tempo sync is enabled"). The Note box and its list draw note values as notes: the list carries 15, row by row from the top left three rows of
five, `---` at the top left in words and the other 14 as the seven-row pixel glyphs of the note under the Mono Delay
table in the Effect Reference Guide (confirmed on a URX44V). Drawing a glyph pixel as two
screen pixels, and each of the list's options at the 48x36 of the Ducker Source list's, are the simulator's own sizes,
there being no figure (`NOTE_PIXELS` in `src/ui/icons.ts`).

Compander-H and Compander-S are the two effects that are not laid out in panels: they take the frame
the channel's own COMP takes. The curve fills the left, the reduction meter stands beside it, then
Attack, Release and Ratio, and the block's own input and output meters at the far right. This layout and the
two pages of the readout bar under it were held against the unit and match (confirmed on a URX44V).
Threshold reads in whole dB with any fraction cut toward zero, and the knob moves it a dB a detent and keeps the
fraction (-23.5 dB reads `-23` and goes to -22.5 dB a detent up). Release steps through 160 stops from 5.0 ms to
42.3 s, one a detent, and reads three figures to no finer than 0.1 ms (`5.0`, `65.4`, `999`, `1.23s`, `42.3s`; the stops are the same on a URX44V and a
URX22). Those boxes
are narrow, so they print the millisecond as `m`, as the channel's own COMP does; the readout bar
keeps `ms`. The values
go on the readout bar four at a time, over two pages: Threshold, Ratio, Width and Gain on the first,
Attack and Release on the second.

The curve carries three grips. (T) stands on the threshold's corner and moves it left and right. (W)
stands at the foot of the band (Threshold − Width) and **widens the band when it is dragged left**,
since it stands where the value's mirror is (confirmed on a URX44V). (G) stands at the top right of the plot, a ring's width in
from the right frame, and moves Gain up and down. Each takes the pink border when it is touched, and
turns by a drag, the wheel or the arrow keys.

To keep the discs readable, (W) stops half a disc short of (T) — its value goes on, its grip does not —
and stays a radius in from the left frame. (G) keeps its place: the threshold at its ceiling still
leaves more than half a disc between them. They are drawn (W), (T), (G), so (G) is the one on top where
they meet.

A compander's settings fit one screen. As with every effect, the INS FX screen is that screen: the
grips, the value boxes and the readout bar all work there.

The curve holds the output at **the crossing of the rules** (0.0dB in, 0.0dB out). Gain's ceiling is
0.0dB, and there the line runs flat along the rule across the plot from the crossing to the right edge;
lowering Gain takes that flat top, and the whole line with it, down by the same amount. From the
crossing down to (T), Ratio lays the slope down; between (T) and (W) — the band, as wide as Width — it
is 1.0:1; and below (W) it falls harder still, at a slope that belongs to the effect: **5:1 for
Compander-H and 1.5:1 for Compander-S** (measured; neither Width nor Ratio moves it). Where the lift between (T) and
(W), -Threshold x (1 - 1/Ratio), would pass 18 dB, it stops at 18 dB and the whole curve stands lower by the
difference, the line right of the crossing under the crossing too (confirmed on a URX44V, at Threshold -54 dB and Ratio 20:1). The
expansion hears nothing under -62 dB in what the effect puts out ("Blocks"), but the curve below (W) runs on at the same
slope under -62 dB (Compander-H at Threshold -36 dB, Ratio 2.0:1 and Width 24 dB, and Compander-S at Threshold -36 dB, Ratio
2.0:1 and Width 6 dB, confirmed on a URX44V).

### Choosing an effect

The band across the sheet reads `EFFECT TYPE` whatever channel it was opened from. On an insert's
sheet [No Effect] stands alone on the first row and the effects start at the left of the row under it,
four to a row. An FX channel has no [No Effect] and its list runs three to a row, so the three reverbs
fill the first row and Mono Delay and Ping Pong the second.

What a channel can take is the guide's "Effect list". What it cannot take is still on the sheet,
drawn on a face that does nothing when touched. Three things put an effect out of reach:

| Why | Which |
| --- | --- |
| The sampling frequency is past its ceiling | Pitch Fix to 48kHz; the guitar amps, the companders and M.B.Comp to 96kHz |
| The channel is carrying one stereo signal | The four guitar amps and Pitch Fix |
| Another channel is holding the same one | One holder for the four guitar amps, one for Pitch Fix, one for the two companders, and one shared by M.B.Comp and the two companders across the outputs |

A sheet left up while the unit moves one of these — a pair linked or unlinked, the sampling frequency changed, an
effect taken on another channel — is drawn again with what the channel can take then, and lights the effect the
channel runs then.

On URX22 at 48kHz, the CH 1 and CH 2 lists keep Clean, Crunch, Lead, Drive and Pitch Fix visible but
dimmed while Signal Type is STEREO, in PAN and BAL alike; Compander-H and Compander-S keep their normal
appearance. In MONO x 2, those effect entries have their normal appearance.

An input channel's compander and a bus's M.B.Comp hold different slots, so the two run at once, and while one bus runs
M.B.Comp the other buses can take nothing (confirmed on a URX44V).

Taking an effect switches the block on and fills the effect with the unit's own settings; taking the
same one again puts them back. While the channel reads [No Effect] the INS FX name is no switch: a touch on
it on the channel view's block sinks the whole block and opens the INS FX screen, and the INS FX screen's
title opens the `EFFECT TYPE` sheet.

Raising the sampling frequency past an effect's ceiling takes the insert off the channel, which then
reads [No Effect], and lowering the frequency again does not put it back. An FX channel has no
[No Effect] to fall to, so the effect it is running stays, and while the frequency is past the
ceiling the channel's screens show `This channel is not available at this sampling frequency`. Moving Signal Type takes the insert off both channels of
the pair whichever way it moves. A stereo-linked pair shares one insert, held on the lower-numbered
channel.

## DELAY screen

Frame rate offers 24 / 25 / 29.97D / 29.97 / 30D / 30 / 60 / 120, on a sheet two across and four down.
`D` is drop frame, and the number in a rate's own name is what converts a time into frames. The time
itself does not change.

Measured on p124-1. The top row has the Frame rate caption (x15..76), the dropdown (x100..166 /
y48..87, its value 20px in from the left and its ▼ a 9x6 `--drop-mark` at x151..159 / y64..69) and `Frame / s` (from x178). Below it is the `Delay Time` band (x12..411 / y110..133, face `--dialog-sheet`). Four
86x84 cells are spaced evenly across the band's width (x12..411 / y144..227), each holding a unit
name, a 60x22 value box (y163..184) and a 38 knob stacked vertically. One time is shown four ways, in ms / frame /
meter / feet, and turning any of them moves the same value.

The time runs 1.00..1000.00 ms and is held in hundredths of a ms. The four cells work it in double precision as ms × (the
frame rate / 1000) in frames, and ms / 1000 × 343.59 in metres and × 1127.26 in feet, and read it to their places, ms and
frame to two and meter and feet to one, by Math.round on the value × 100 on ms and frame and × 10 on meter and
feet, that product worked in double precision. At 25 frames a second 1.00 ms (0.025 frame) reads 0.03, and so does
1.40 ms (0.035 frame), and 508.00 ms (572.65 ft) reads 572.6 ft (confirmed on a URX44V); the products
come to 2.5, 3.4999999999999996 and 5726.499999999998. 3.40 ms (0.085 frame) reads 0.09 and 8.20 ms (0.205 frame)
0.21 at 25 frames a second, and 994.40 ms reads 1120.9 ft (confirmed on a URX44V). A detent (an arrow key, the wheel or a knob under the screen;
a drag turns as many detents as it covers) adds the cell's step to the reading the cell shows, rounds the sum to
the cell's places and turns that back into a time by the same steps undone. The step is 1.00 ms on ms (45.86 goes
to 46.86), 0.2 frame on frame, 1.0 m on meter and 5.0 ft on feet: 24.00 ms reads 8.2 m, so a detent up on meter
goes to 9.2 m (26.78 ms). The ms cell keeps the hundredths, 3.41 ms going to 4.41 ms (confirmed on a
URX44V). The time frame, meter or feet reaches lands on the nearest 0.02 ms, a half going up (0.09 frame at 24
frames a second, 3.75 ms, goes to 3.76 ms), and a detent past 1.00 ms or 1000.00 ms stops there (confirmed on a
URX44V; frame at 24, 25, 29.97, 29.97D, 30, 30D, 60 and 120 frames a second). The frame cell's
reading stops at the smallest and the largest one on two places whose time lies in 1.00..1000.00 ms, 0.03 frame
(1.20 ms) and 25.00 at 25 frames a second (confirmed on a URX44V). A detent with Shift held turns a
finer step the same way, as the unit's knob turns finer while it is pushed in as it turns: 0.02 ms on ms, and the
reading's last place on frame, meter and feet, 0.01 frame, 0.1 m or 0.1 ft. From 24.00 ms it goes to 24.02 ms on
ms, 24.34 ms on frame (0.73 frame) and 24.16 ms on meter (8.3 m), and on feet from 23.86 ms to 23.96 ms (27.0 ft) (confirmed on a URX44V; at 30 frames a
second). The ms cell keeps the hundredths here too, 3.41 ms going to 3.43 ms (confirmed on a URX44V). At 24 frames a second frame goes from 8.20 ms (0.20 frame) to 0.21 frame, 8.75 ms, which lands on 8.76 ms
(confirmed on a URX44V). It stops at the same ends as a detent does: at 25 frames a second frame goes down from 1.40 ms to 1.20 ms
and no further (confirmed on a URX44V). A time that a browser save or a settings file holds off the hundredths
of a ms comes back on the hundredth nearest it, and the next save holds that time.

## EQ screen

Measured on p113-1. At the top left is the box of the selected band (x2..56 / y49..86, face
`--accent-band`, its name 14px bold on one line, centred, HIGH at x12..45 / y62..71; the middle bands read L-MID and H-MID), in the middle the filter shape box
(x283..376 / y50..87, its ends half circles of 19px radius, face `--shape-box` inside a 1px
`--shape-box-edge` line, no shadow band, its ▼ 9x8 at x356..364 / y66..73), and [1 1-knob] on the right. The shape box names the shape with a
30x20 outline rather than a word (Bell is a lens in the middle of a flat line, x310..339 / y60..79 in
p113-1). LOW picks from Bell, L.Shelf and HPF, HIGH from Bell, H.Shelf and LPF (LOW ships L.Shelf and HIGH H.Shelf), and LOW MID and HIGH MID keep Bell (their box keeps
Bell and its ▼, dimmed to an opacity of 0.5, and a press opens nothing). On a width of 30, L.Shelf brings its upper and lower lines together from x11 into one at x18, and HPF
climbs from the bottom left to x13 and runs flat from there; H.Shelf and LPF are their mirror images. A press on the box opens a
column of buttons the size of the box, 94x38, each carrying an outline alone, the chosen shape cyan and the others the list's
`--surface`. Below them is the 416x138 graph (x2..417 / y93..230): the horizontal axis
is 20 Hz..20 kHz logarithmic, the vertical axis ±20 dB. The rules are at 100 Hz / 1 kHz / 10 kHz and
±10 dB / 0 dB. The curve is the four bands' responses added in dB (`src/model/eq-response.ts`). Bell is a
peaking filter of half the Q the screen shows; HPF / LPF are second-order filters 3 dB down at their
frequency that read no Q and no gain; L.Shelf / H.Shelf are shelves whose frequency is the point 3 dB short
of the plateau and read no Q. The Bell's width matches D0 p106-1 this way (HIGH at Q 1.06, 11.8 kHz, +8.0 dB;
with LM's Q, which the figure does not show, put at 1.10, the curve is 1.41 px RMS off the figure's line over
287 columns). The channel view's EQ block draws the same response. The handles of the four bands stand at their own frequency and gain, and pressing one
puts that band on the knobs. Dragging one moves its frequency across the graph and its gain up it, and puts that
band on the knobs too (e under "EQ screen" in the user guide). A handle's name is 13.5px in the regular weight in the middle of its ring (p113-1). The handle of the band on
the knobs carries a 6x8 triangle on either side, 3px outside its ring and level with its middle (y130..137 in D0 p106-1).
The triangles fade out and back in over two seconds.
The knob readout names a band as the band box does (`L-MID Q`, `H-MID Gain` and so on), and carries only what the band's shape reads, each in its own division with the others empty: Q in the second on a Bell alone, Freq. in the third, and Gain in the fourth on every shape but HPF and LPF (confirmed on a URX44V with System 1.3.1.0, on CH 1's EQ screen). A detent takes a band's Q one stop along a table of twelve stops an octave, 0.50 to 16.00 read to two places (0.56, 0.59, 0.63, 0.67, 0.71, 0.75 and on), and a detent to the right takes it down, to a wider bell. Here every band and every bus's EQ turn so. On a URX44V this was confirmed, turning without pushing the knob in, on CH 1's LOW and HIGH on a Bell and the L-MID of CH 1, MIX 1 and STEREO from 0.71 to 0.67 and back, on CH 1's L-MID a stop at a time from 0.56 to 1.06, and on CH 1's H-MID from 16.00 to 13.45 and from 0.50 to 0.56 a stop at a time; the H-MID stopped at 0.50 and at 16.00. Here the up and right keys, the wheel turned up and a drag up take the Q down as well, Home takes it to 16.00 and End to 0.50. A Q held off the stops, as a scene the unit saved can hold one (0.70), stays as it is until it is turned, and a detent then takes it a stop on from the stop nearest it. The rules are 1px on whole rows, and the curve's line is `--eq-line`.

A press on the band box at the top left switches the band on the knobs on and off (b under "EQ screen" in the user
guide). The box of a band that is on has the `--accent-band` face; the box of a band that is off has the pale face of a
strip's unlit [ON], `--accent-cue` with `--text-inverse` over `--switch-band`. A band that is off keeps its values and
adds nothing to the curve, and its handle stands where its values put it on the graph's own ground, `--graph-bg`, its
name in its ring's colour, `--handle-ring` (both `--accent-focus` while the band is held). The channel view's EQ
thumbnail leaves it out too. While 1-knob is on the box is not drawn.

## The four SSMCS screens

A MONO IN channel whose COMP / EQ type is SSMCS has them. The channel view puts one SSMCS area where
the COMP and EQ areas stand (`ch.<id>.compEqOrder` reads `SSMCS`). A stereo, FX or bus channel has no
type, so nothing is swapped.

The two types are separate banks inside the unit and are not kept across a switch. Taking a type
**loads that bank's factory values whole** — entering SSMCS puts every SSMCS value back and turns the
SSMCS COMP and EQ switches on, even where they were off before (confirmed on a URX44V with System firmware
1.3.1.0), and entering COMP -> EQ puts the compressor, the four-band EQ and the EQ 1-knob
back. **The bank being left keeps its own** until it is entered again. GATE does not depend on the
type and does not move. Taking the type it already holds does nothing. The four screens are stepped through by the round arrows that lie over
the sides of the glass; a press replaces the screen rather than stacking on it, so one back arrow
leaves for the channel view. An arrow is a 36x36 disc (face `--page-arrow`, white at an opacity of
0.48, at x2 and x384, y67) carrying an 8x12 chevron in `--lcd-bg`. The first screen has no arrow
back and the last none forward.

Main (measured on p115-1). Two blocks across the top (face `--surface`, corner `--radius-lg`): COMP
165x90 at x0/y0 and EQ 237x90 at x173/y1. A block's switch is the small 60x20 box the channel view
puts on its blocks, COMP's at x4/y7 and EQ's at x7/y7. The thumbnails inside stand on `--graph-bg`,
COMP's 81x73 at x69/y7 and EQ's 159x75 at x73/y7. Each thumbnail is drawn in a coordinate space its
own size and carries its own rules: the compressor's at 0.8 across and 0.2 down, the EQ's at 100 Hz /
1 kHz / 10 kHz and +10 / 0 / -10 dB. At the right edge of the COMP block is a 4x56 gain
reduction meter (x155/y14). Two panels below (face `--surface-sunk`, corner `--radius-lg`): Comp
Drive 86x84 at x10/y94 and Morphing 300x84 at x114/y94. The name, the value and the knob line up on
the 86px column at the panel's left: the name 13px, two pixels left of centre (y2), the value box 52x22 (x17/y19), the
knob at x20/y46. The Morphing panel carries the Sweet Spot Data button beside them (202x40: 37 rows of face over a 3px band `--btn-bevel-sunk`, x198/y117,
face `--surface-on-sunk`, its copy mark 10x10 5px from the right and 5px from the top, in `--ssmcs-data-mark`). A press drops
a sheet of the 34 names, two to a row.

COMP (measured on p037-1). The [Comp] title box at the top left (93x38, x0/y-1: 35 rows of face over
a 3-row band). The curve stands in a 200x132 frame (x19/y40, 198x130 inside it) and is drawn in a
198x130 coordinate space of its own, -80..+20 dB both ways: GATE and COMP draw the same axes in
198x171, and stretching one into the other would put the rules between pixels. Its rules are 1px, the
vertical at 0.8 across and the horizontal at 0.2 down. At its left is a meter of the signal the side
chain listens to (6x106, x5/y69) and at its right the gain reduction meter. Down the right are the
Knee pulldown (124x37, x292/y46) and the Attack and Release rows (169x36, x248/y94 and x248/y138).
Two handles, D and R, stand on the curve. D turns Comp Drive and R the ratio: D raises its value the further it is
pulled left and R the further it is pulled down (more drive takes the corner left, a higher ratio takes the curve's
right end down; confirmed on a URX44V).

COMP Side Chain (measured on p118-1). The same frame, with the [Side Chain] switch at the top right
(167x40, x249/y0, `--block-fx` over a `--badge-title-band-fx` band when on) over three rows (x248 at
y49 / y94 / y138). The rows read Q, Frequency and Gain; the knob readout bar reads SC-Q, SC-Freq. and
SC-Gain. The curve is the compressor's own, not the filter's, and carries no handles: c under "COMP
Side Chain screen" in the user guide displays it, where c under "COMP screen" sets the compressor by
operating it directly.

EQ (measured on p119-1). The [EQ] title box at the top left (93x38, x0/y-1) and the band button
beside it (93x38, x105/y-1, the title box's own lit face and band). The graph is the same 416x138
frame the EQ screen uses, and the bands are the three L, M and H. LOW and HIGH are shelves, MID a
bell. Dragging a handle moves its frequency across the graph and its gain up it (c under the SSMCS EQ screen in
the user guide). MID alone has a Q: while LOW or HIGH is picked, the knob readout bar's first cell, the Q's, is empty,
with nothing to turn.

The ranges: Comp Drive 0.00..10.00 in steps of 0.05, Morphing 0..120, Out Gain ±18.0 dB in 0.1 (1.0 a detent),
Ratio 1.00:1..INF:1 (sixty stops of 0.05 from 1.00:1 to 4.00:1; from there 4.00..4.90 in 0.1, 5.00..6.80 in 0.2, 7.00..9.50 in 0.5,
10.0..20.0 in 1 and 22.0..38.0 in 2, then 40.0, 45.0, 50.0, 55.0, 60.0, 65.0, 70.0, 80.0, 90.0, 100, 150, 200, 300,
500 and INF; every stop confirmed on a URX44V; read to three figures: two places under 10, one under
100, whole from 100, and the top carries its `:1` too, `INF:1`), Attack 0.092..80.00 ms over 227 stops (read to three places under 10 ms and two from there), Release
9.3..999.0 ms over 277 stops (read to one place), both on the stops of the COMP's own Attack and Release, Knee Soft / Medium / Hard, Q
0.50..16.00 on the stops of the EQ screen's Q, but up to the right (confirmed on a URX44V: CH 2's Mid Q from 1.59
to 1.68 and SC-Q from 0.75 to 0.79 a detent to the right), frequency 20 Hz..20 kHz in twelfths of an octave, the stops being numbers of the R40 series of preferred
numbers (forty to a decade: 1.00, 1.06, 1.12, 1.18, 1.25 and on) read to three figures (LOW to 1.00 kHz, HIGH from
500 Hz), and gain ±18.0 dB. A frequency, Attack or Release that a browser save, a settings file or a scene holds off
these stops comes back on the stop nearest it, and the next save holds that stop.

The compressor makes up no gain. Under the corner the curve runs at the height of the input, and Out
Gain is the only thing that lifts the whole of it (p037-1 reads -76.9 dB out for -76 dB in and
-13.8 dB out for -0.2 dB in, which is the straight pair of a corner at -19.8 dB and a ratio of
3.30:1). The knee reaches further over the corner than under it: Soft 26.3 dB up and 24.3 dB down,
Medium 10.0 and 8.5, Hard nothing either way. The MID bell takes the width of a biquad whose Q is
0.696 of the Q shown, which fits D0 p112-1 (at Q 1.12 and a gain of +7.0 dB the largest difference over
the figure's 18 points is 0.72 dB).

The user guide names the channel view's SSMCS area but shows no figure of it. It is one block over
the two columns COMP and EQ had, carrying the same two curves the main screen draws, at the same
proportions (81:73 and 159:75), on the same ground and the same rules.

## INPUT screen

Measured on p106-1. The top row has the Input Source caption and the source box (x96..231 / y53..92,
with a copy mark). Below are two 203x128 panels (x2..204 and x209..411, y101..228, face
`--surface-sunken`). The left panel holds +48V and HI-Z (60x20, HI-Z at x112..169), the A.Gain caption, a 44x22 value box
and a 38 knob, with Clip Safe and Auto Gain (68x24) to the right. The right panel holds Φ and HPF (x326..383),
and the same three pieces for HPF Freq. The unlit arc of these knobs is `--meter-track-input`. An unlit button is `--badge-off`, its bottom 3px is the same
shadow band as on other buttons, and its name is centered on the face excluding that band. The lit
color is red for +48V (`--accent-phantom`), orange for Φ (`--accent-phase`), and `--accent-on` for
the rest.

The two input level bars (6px, x187..192 and x394..399) stand in the same place whether or not the
panels have content.

What the screen shows depends on the strip.

| Strip | What it shows |
| --- | --- |
| Mono channel (source MIC/LINE) | Everything |
| Mono channel (a source other than MIC/LINE and None) | Input Source, Φ, HPF, D.Gain, HPF Freq., level bars |
| Mono channel (source None) | Input Source, Φ, HPF, HPF Freq., level bars |
| Stereo channel (source MIC/LINE) | Input Source, +48V, HI-Z (on a connector with it), A.Gain, Clip Safe, Auto Gain, Φ, level bars |
| Stereo channel (a source other than MIC/LINE and None) | Input Source, Φ, D.Gain, level bars |
| Stereo channel (source None) | Input Source, Φ, level bars |
| STREAMING | Input Source, level bars |
| FX / MIX / STEREO | Level bars |

The two panels are shown for each strip in the table. On a strip with no head amp their contents are
empty, and the bars stay where they are.

A stereo channel's [Φ] stands in the left slot of the right panel, where a mono channel's [Φ] stands
(x232..291 in p106-1), and inverts the side the screen's header names. No capture shows a stereo
channel's INPUT screen.

The Input Source box breaks a source's name where the source sheet's button breaks it: `MIC/LINE 1/2`
over the two lines `MIC/LINE` and `1/2` (p106-1). `AUX IN`, `USB MAIN A`, `USB SUB` and `HDMI` on one
line and `USB DAW 1/2` and `microSD Playback` over two match the unit too (confirmed on a
URX44V). The name is set in 12.5px, its two lines 16px apart, centred on the face left of the copy mark's
column (x154): `MIC/LINE` stands on x127..180 / y59..67 and `3/4` on y75..83 (p106-1).

STREAMING's Input Source box drops not the channel input list but the buses it can be fed from inside
the mixer — STEREO at the left end of the first row, MIX 1 / MIX 2 on the second. Unlike the list
MONITOR's Source button drops, it has no None. The
channel list's name band carries the mono pair; the bus list's carries the strip.

## Panel knobs

A knob is 38x38 on any screen; the outer arc is 3px thick with its outer diameter touching the knob's
edge. The face is 24px in diameter. PAN and BALANCE light from the center of the travel and carry a 3x3
cross over the top of their ring (x246..248 / y190..192 in p103-1). Head amps and faders light from the
bottom (D.Gain lights from the bottom though it runs -24..+24, p103-1). A LEVEL knob's face is
(181,190,206) and the other knobs' (189,194,214) (p095-1, p099-1, p103-1, and p048-1 for HOME's strips).
The pointer starts 8% of the face's diameter in from its edge and is 37% of the diameter long.

The PAN / LEVEL panel (86x84) has, on the sunken face `--surface-sunk`, a 13px caption, a 52x22 value
box (`--well-deep`) and a 38 knob, in that order.

## Two rows of the channel view

The main area is cut into two 84px rows, 10px apart, and the lower row ends 5px above the knob readout
bar (measured on p095-1: upper row y50..133, lower row y144..227, top of the bar 233). It is not a
layout that fills the remainder, so the margin above the bar does not collapse.

## The SEND screen

The channel view's [SEND] opens the SEND screen, titled `SEND` (p125-1). Its side menu switches between
two views: [SEND TO], the sends from the channel in view into each bus it reaches, and [SEND FROM], the
sends into the bus in view from each channel that reaches it. A strip shows the views it has: an input
channel SEND TO alone, lit, with nothing to switch to; a MIX bus and an FX channel both, opening on SEND
TO; the stereo bus SEND FROM alone, in the second place with the first left empty. The streaming bus,
which sends nothing and takes no send, has no [SEND] (all confirmed on a URX44V). The two tabs stand
where the rail's tabs stand (x422..479 / y50..106 and y110..166 in p125-1), the one in view lit in
`--accent-menu`.

Each view lays its cards out four to a page:

- SEND TO: the MIX buses; then the FX buses and the stereo bus (confirmed on a URX44V). CH 1 shows MIX 1
  and MIX 2, then FX1, FX2 and STEREO; FX 1 shows MIX 1 and MIX 2, then STEREO; a MIX bus shows STEREO
  alone.
- SEND FROM: the input channels, mono and stereo together on the same pages; then the FX channels and the
  MIX buses, from a page of their own. On a URX44V MIX 1 shows CH 1 to CH 4, CH 5/6 to CH 11/12, then FX1
  and FX2; FX 1 shows the first two of those; the stereo bus all three, its last page FX1, FX2, MIX 1 and
  MIX 2 (confirmed on a URX44V). On a URX22 MIX 1 shows CH 1, CH 2, CH 3/4 and CH 5/6, then CH 7/8 and
  CH 9/10, then FX1 and FX2 (confirmed on a URX22); its other buses are laid out by the same rule, which
  has not been compared with the unit.

Which strip sends to which bus follows the block diagram: a channel sends to the MIX buses, the FX
buses and the stereo bus, an FX channel to the MIX buses and the stereo bus, a MIX bus to the stereo
bus (TO ST), and the streaming bus to nothing (`sendsTo` in `src/model/types.ts`).

A round [>] over the right edge of the fourth card (x380..416 / y120..155 in p125-1) steps to the next
page, and a [<] over the left edge of the first card to the page before (on the stereo bus's last SEND
FROM page too, confirmed on a URX44V); an end with no page beyond it carries no arrow. The unit comes
back to the view and the page last shown, and starts on SEND TO's first page when it is switched on
(confirmed on a URX44V); the simulator keeps them until the page is reloaded. The view is one for every
strip: SEND TO chosen on MIX 1 opens FX 1 on SEND TO, and SEND FROM chosen on FX 1 opens MIX 1 on SEND
FROM (confirmed on a URX44V). SEND FROM's page is each strip's own: MIX 1 left on its first page and FX 1 on its second each came
back on its own, across stepping between them and switching the view (confirmed on a URX44V). The
simulator keeps SEND FROM's page for each strip; whether the other strips keep theirs apart in the same
way has not been compared with the unit. SEND TO's page is one for every strip, which has not been
compared with the unit either; a strip with fewer pages than the page last shown shows its last, and
leaves the page for the strips that have it.

A send's tap (PRE / POST) is taken against the stereo bus's own fader, so a send into the stereo bus
is that reference and carries no tap: [PRE] goes from its card, keeping its room. A send into the
stereo bus has no level and no placing of its own either: no Level goes on the knob, the pan slider and
its value show the channel's own PAN (BAL), and turning the value box turns the channel's PAN (BAL). A
MIX bus goes into the stereo bus on its own balance, so its card there has no pan slider and no value
(confirmed on a URX44V).

The value is captioned after the position the sending channel is placed by, into any bus: `Pan` for a
channel placed by its PAN, `Bal` for a stereo channel, an FX channel and a pair linked on its balance.
With MIX 1's Pan Link off, CH 1's card reads `Pan` and CH 5/6's `Bal` on MIX 1's SEND FROM, and MIX 1's
card reads `Pan` on CH 1's SEND TO (confirmed on a URX44V). Into the stereo bus, CH 3's PAN at L20 shows
`Pan` L20, and one step of the box takes CH 3's PAN to L21; CH 5/6, FX1 and CH 3 of CH 3/4 linked on its
balance each show `Bal` C, and one step of the box takes the BAL to R1 (confirmed on a URX44V).

A card is a column like a HOME strip, 98px wide and 181px high: under a 36px `--surface-raised` band
naming the bus (on SEND TO) or the channel (on SEND FROM) in two white bold lines come [ON], [PRE], the
send's own pan slider, and `Pan` or `Bal` with its value (measured on p125-1: ON y95, PRE y146, slider
y197, value y207..228). The unit draws an icon at the band's left, which the simulator does not draw. The
send level is not in the card; the knob and its readout bar hold it, and under a card whose send has no
level the bar's cell stands empty, its heading and value both blank (on a page with no level at all too:
the stereo bus's last SEND FROM page and MIX 1's SEND TO, confirmed on a URX44V). A send into FX 1 or
FX 2 is summed to one side, so its card has no pan slider and no value (confirmed on a URX44V).

Tabs on the rail are 57px high and 3px apart for SEND, and 52px high and 7px apart for the menu
screens (MONITOR, SCENE, OSCILLATOR, Software Integration). The SEND tabs and the menu tabs have a
3px shadow band at the bottom. A SEND name on two lines leads 21px, and a name stands a pixel above
the middle of its tab, two on two lines (STEREO at y73..82, MIX 1-2 at y122..131 and y143..152 in D0 p116-1).

Sends ship **open** with nothing going through them: the switch on, the level at the bottom of the fader, the tap after the fader, the pan centred, each where the send has one (a send into the stereo bus has the switch alone, and a send into FX 1 or FX 2 no pan). The exception is the send from MIX 1-2 into STEREO, which ships with its switch off.
When the level is at the bottom the value is written `-∞`, with no unit (it is not a dB number).

## OSCILLATOR's OSC

A mode's 86x84 parameter cells stand over the division of the knob readout bar that turns them. A mode's
parameters end on the second division, so Burst Noise's Width stands over the first (x12..97) and Interval,
like Sine Wave's Frequency, over the second (x116..201), the cells at y144..227. The output panel
(x326..411) stands over Level in the fourth division (p073-1, p073-2).

## OSCILLATOR's Assign

The eight destinations stand as 90x40 boxes in four columns and two rows: the columns start at x16 at a
98px pitch (a 90px box and an 8px gutter), the top row at y57 holds MIX 1 L / 1 R / 2 L / 2 R and the
bottom row at y155 holds FX 1 / FX 2 / STEREO L / STEREO R. [Clear All] stands under the last column at
x310 / y225 in the same 90x40. An assigned STEREO box carries the face `--accent-bank-out` over the band
`--accent-bank-out-bevel`, with its name in white (p074-1). An assigned MIX or FX box takes the colour HOME's [Sends]
tab takes for that destination (`--accent-sends-mix` for MIX, `--accent-sends-fx` for FX), over the same darker cast
of its own face as the tab (confirmed on a URX44V). The unassigned boxes and [Clear All] take the face,
band and corners of a button standing on the glass (74,81,90). Out of the box only STEREO L and STEREO R
are assigned. While the sampling frequency is 176.4 or 192 kHz FX 2 cannot be assigned (the NOTE under Assign in
"Oscillator menu" in the user guide): the FX 2 box leaves the screen and its place stays empty, the other boxes where
they are. The assignment is kept, and the box comes back as it was once the frequency is 96 kHz or lower (confirmed on a
URX44V).

## MONITOR's Setting buttons

[CUE Interrupt] and [MONO] stand one under the other below [Source]. [CUE Interrupt] is 90px wide
(x6..95 and x112..201, y163..199) and [MONO] is 4px narrower at 86px on the same centre (x8..93 and
x114..199, y214..250). Off, they take the pale face `--mon-toggle-off` with the name in
`--mon-toggle-off-ink`; lit, the cyan face with the name in `--surface` (p070-1). The name of [CUE Interrupt]
takes two lines 14px apart, `CUE` on y170..178 and `Interrupt` on y184..192 (p070-1).

## MONITOR's CUE tab

System firmware V1.5 adds a third side tab to the Monitor menu, [CUE], under [Setting] (x422..479 /
y168..219, p071-1). Its name stands alone on it, with no glyph, 3px below the middle of its face, at the size
and weight of the other tabs' names. The figures of the Level and Setting tabs draw it unlit (p069-1,
p070-1).

Active CUE (p071-1) is a 1px frame in `--surface` (x44..139 / y91..181, corners of `--radius-md`) under its
caption, holding two lamps and [Clear CUE]. The lamps are 8px squares at x64..71, Input's on y99..106 and
Output's on y115..122, `--surface` while their group has nothing in the cue and `--cue-lamp` while it has
(Input's in p071-1; Output's lit and Input's grey with STEREO cued, confirmed on a URX44V).
[Clear CUE] (x48..135 / y138..177) stands on the face a chosen option takes (`--accent-selected`, its band
`--toggle-band-lit`) while anything is in the cue, and on the grey of the unchosen CUE Mode with a white name
while nothing is (confirmed on a URX44V); it takes every cue out as HOME's CLEAR CUE does. CUE Mode sets [Mix CUE] (x179..276)
and [Last CUE] (x279..376) on y114..153 as one row 2px apart, rounded at its two ends only, the chosen one on
the same face as [Clear CUE] and the other on `--surface`. Each caption stands over what it names, and
every name on the page is 13px, the two modes' at weight 600. Switching the CUE Mode is one operation: the mode and every cue it takes
out (`setCueMode` in `src/screens/cue.ts`). A press on the mode already chosen changes nothing and leaves the
cues in (confirmed on a URX44V). The words of the tab are as the figure has them (confirmed on a URX44V).

## The submenu

The operations a screen offers, out over its right part. [<] stands at the right edge of the glass on the screens
that carry it; a swipe left from it opens the submenu and a tap does not. A tap outside the submenu or on its own
[>] puts it away, and every move to another screen does too. While it is out, the screen to its left is darkened
the way a sheet darkens the screen under it. Its place, size, colours, marks and type are p039-1's (wide), and the
closed [<] is p125-1's: the submenu stands at x246..479 / y5..266 on `--dialog-sheet`, its buttons are 102 by 52 in
two columns 14 px apart, the rows 8 px apart, and [<] and [>] stand at y145..224.
Compare's, Default's, CH Default's and Gain Flat's marks are in no figure: Compare's is a see-saw with a ring on one end of its bar
and a disc on the other, Default's and CH Default's a blank page with its corner folded down, and Gain Flat's is All Nominal's ring with
two of its faders, the caps level (confirmed on a URX44V).

Which screens carry it, and what it holds (confirmed on a URX44V):

| Screen | Left column | Right column |
| --- | --- | --- |
| HOME (the strip selected) and the channel view | CH Copy, CH Paste, —, CH Default | CH Copy Incoming Sends on a MIX bus |
| GATE, COMP, INS FX (while the insert holds an effect), DUCKER, DELAY, an FX channel's effect, SSMCS's first, COMP and Side Chain pages | Copy, Paste, Compare, Default | — |
| EQ, GEQ, SSMCS's EQ page | Copy, Paste, Compare, Default | Gain Flat |
| SEND FROM of a MIX bus or an FX channel | Copy, Paste | All Pre, All Post, All Nominal, Dup.Stereo |

SEND TO, the stereo bus's SEND FROM, INPUT and CH SETTING carry none. The gap above the last row of a column of
four is 20 px, the others 8 px; on SEND FROM the gap above the third row is.

What each does (confirmed on a URX44V):

| Button | What it does | Message |
| --- | --- | --- |
| Copy | Takes the screen's settings. [Paste] and [Compare] stay dark until there is a copy of the same kind of screen, on any channel; SSMCS's pages share one, and an effect's copy goes only to the same effect | `GATE Parameters Copied.` (EQ, COMP, GEQ, DUCKER, DELAY, SSMCS; INS FX and an FX channel's effect say EFFECT; SSMCS's COMP and Side Chain pages are taken to say SSMCS as its first and EQ pages do) |
| Paste | Gives the screen every setting of the copy (confirmed on GATE with its ON and five values, and on COMP, EQ, GEQ, SSMCS, DUCKER and DELAY with every value that differed); the copy stays | `GATE Parameters Pasted.` |
| Compare | Swaps the screen's settings with the copy; a second press puts both back | `GATE Parameters Swapped with Copy Buffer.` |
| Default | Closes the submenu and asks `Return to default GATE Setting?` on a warning dialog (`EFFECT` on an effect, `GEQ` on GEQ); [OK] puts the screen's settings back to the factory's; on GEQ, its bands; on an effect, the effect's own values, keeping the effect; [Cancel] leaves all as it was | `GATE Parameters Initialized.` (`EFFECT` on an effect, `GEQ` on GEQ) |
| Gain Flat | Closes the submenu and asks `Reset EQ Gains?` (`Reset GEQ Gains?` on GEQ) on a warning dialog; [OK] sets the gains to 0 dB: EQ's four bands', leaving their frequencies, Q and the HPF as they were, and GEQ's on the side up only, an unlinked other side keeping its own. SSMCS's EQ page is taken to do the same to its bands as EQ | none |
| CH Copy | Takes the channel's settings. [CH Paste] stays dark until there is a copy, and then lights on every channel (confirmed from CH 1 to CH 2 and from MIX 1 to MIX 2) | `CH 1 Parameters Copied.` |
| CH Paste | Gives the channel the copy: COMP / EQ, GATE, COMP, EQ, SSMCS, phase, HPF, fader, ON, PAN, the sends, Rec Point and the input stage of the jack it reads (A.Gain, Clip Safe, +48V, HI-Z). The name, colour, input source, Insert FX and CUE stay | `CH 2 Parameter Pasted.` (a MIX bus's: `MIX 2 Parameters Pasted.`) |
| CH Default | Asks `Return to default CH 2 Setting?`; [OK] puts the channel back to the factory's | `CH 2 Parameters Initialized.` |
| CH Copy Incoming Sends | Takes a MIX bus's settings and every send into it. A MIX bus's [CH Paste] then reads CH Paste over Incoming Sends and gives both (confirmed from MIX 1 to MIX 2 for the EQ, the GEQ Link, the send to STEREO, and the level, ON and tap of every send into the bus). The name, colour, Insert FX, CUE, BUS Type and Pan Link are taken to stay | `MIX 1 Parameters Copied.` |
| SEND FROM's Copy / Paste | Takes every send into the bus, and gives their level, ON and tap to the bus up (confirmed from MIX 1 to MIX 2) | `MIX 1 Parameters Copied.` / `MIX 2 Parameters Pasted.` |
| All Pre / All Post | Sets every send into the bus to PRE / POST | `"All Pre" Completed.` |
| All Nominal | Sets every send level into the bus to 0 dB | `"All Nominal" Completed.` |
| Dup.Stereo | Sets every send level into the bus to the channel's own fader; ON and pan stay | `"Dup.Stereo" Completed.` |

None asks first but Default, CH Default and Gain Flat. The message rises from the foot of the glass over
everything on it in about 0.2 s, stands about 1.8 s and drops away (its place, size and times confirmed on a URX44V); it is a pale sheet in the dialog's blue frame with the dialog's
mark (no figure shows it). CH Paste leaves the Signal Type as it was, and pasted onto one channel of a stereo pair it gives the copy
to both. Not confirmed: the URX22 and the URX44.

## Sheets over the screen

A picker sheet (input source, output source, recording source, MONITOR's Source, INS FX, Color) drops a
shadow to its right and below: the first pixel outside the sheet is darkened by 0.82 and the second by
0.35, and nothing to its left or above (`--sheet-shadow-near` and `--sheet-shadow-far`). Of its corners,
the two on the ground turn in 6px and the two on the toolbar in 5px. The top right corner is drawn by
the way out: the panel leaves that corner square, the button turns it in three pixels
(`--sheet-back-top-corner-*`), and the pixel at the corner itself is left to the screen behind
(p106-2, p061-2). A touch on the dark around the panel closes the sheet, as its way out does, and a press
that went down on the panel stays the panel's wherever it is let go (`pickerSheet`). On the unit the INPUT
source sheet closed on a touch over the bar and left of, right of and above its panel, and MONITOR's Source,
OUTPUT PATCH's MAIN OUT, COLOR, EFFECT TYPE, RECORDER's REC Track 1/2 source, the DELAY's Frame rate and
SSMCS's Sweet Spot Data on a touch left of theirs (confirmed on a URX44V).

A picker sheet's button sets a name on two lines 14px apart. In wide/p060-1, [MONITOR 1] has `MONITOR` on
y169..177 and `1` on y183..191. p106-2 draws its buttons' lines 16px apart, but every sheet sets them 14px apart.

A picker sheet left up while the unit moves the value it holds — the input, output, recording or MONITOR
source, the streaming bus's source, SSMCS's Sweet Spot Data — is drawn again, lighting the value held then
(`follows` on `pickerSheet`). The focus stays on the choice it stood on, and goes to the one held, or to the
first, where that choice has gone. COLOR lights no colour as held, so nothing on it moves.

The Sends destination sheet lies over HOME's main area and darkens what it does not cover (toolbar,
side rail, meters, the USER DEFINED KNOBS bar) with `--scrim`. The [Sends] button that opened the sheet
stays bright (measured on p052-1: the toolbar face (66,73,82) becomes (8,12,16), while [Sends] stays
(206,69,41)). It is declared with `dimsBehind` on `ScreenDef`, and the screen marks what stays bright with
`is-lit`. Nothing under the dark but [Sends] answers a touch, and a touch on the dark closes the sheet
(`shellExits: false`), as it closes the channel-bank list: on the unit, SETUP's icon and the STEREO meter
under the dark each took the sheet down and did nothing else (confirmed on a URX44V). A dialog
darkens the glass around it the same way (wide/p041-2: the toolbar beside the dialog reads (8,12,16)).
A sheet that takes the whole glass (the title and name sheets, the knob assignment, and DATE / TIME's
[Date/Time] and TIME ZONE) leaves a 4px margin. At the foot of [Date/Time] and TIME ZONE the USER DEFINED
KNOBS bar under it shows there dark, while the knob assignment and TOOLS's Volume Label sheet leave none of
the bar in sight. A touch on the margin closes [Date/Time], TIME ZONE and the knob assignment, and leaves the
Volume Label sheet, SCENE LIST's title sheet and SAVE/LOAD's [Save as] name sheet up (confirmed on a
URX44V). The simulator darkens
that edge of the bar through the same filter around [Date/Time] and TIME ZONE, and hides the bar under the
knob assignment and the title and name sheets (`coversBar` on `pickDialog`, `covers-bar` on the title
sheet). A touch on the margin closes the sheet, but for the title and name sheets, which are left through
their own [Cancel] and [OK] alone (`leavesOnTouchAround: false` on `ScreenDef`), and the bar's knobs take
nothing (see "Knob readout bar"). A press belongs to where it went down (`attachBackdrop`): on the unit, one
that went down on [Date/Time]'s sheet and was let go over the bar left the sheet up, and one that went down
on the bar and was let go over the sheet closed it (confirmed on a URX44V).

A dialog's question stands with the middle of its lines on the middle of the mark beside it (the information
mark, the warning mark or the loading ring). The mark stands in one place
however many lines the question has, and a question of three lines, taller than the mark, runs past it as far
above as below. The one-line question in wide/p041-2 stands higher than this: the middle of its ink (y103 on the screen) is
13px above the middle of the mark's ring (y116).

[Sends] on HOME's rail is always lit in the colour of the destination in view (STEREO red in p048-1, MIX 1 orange in
p166-1), the same as the unit shows. D0 p036-1 draws it unlit, and that figure is treated as wrong.

## Top of the side rail

The rail starts at a different height depending on the screen. On HOME, MONITOR (Level / Setting / CUE),
the SEND screen and the Sends sheet it starts right below the toolbar (y50); on the others (OSCILLATOR, SCENE
LIST, Output Patch, Peripheral, Software Integration, RECORDER, SAVE/LOAD, TOOLS) it starts 6px lower
(y56). The rule cannot be derived from the captures, so each screen declares it with `sideAtTop` on
`ScreenDef`.

A tab's name is 14.5px at weight 600, and OSCILLATOR's and the SEND screen's tabs set theirs in the regular weight (p069-1, p084-2, p089-1, p092-1,
p060-1, p076-1; OSCILLATOR in p073-1, SEND in p125-1).

How high a tab sets its name depends on the screen. Below is the distance from a tab's top to the bottom
of its name's ink, leaving out the tails of y and g.

- The first tab of RECORDER and TOOLS (Record, Format) is 44px, and the tabs after the first on
  RECORDER, SAVE/LOAD and TOOLS are 3px higher at 41px (p084-2, p086-1, p088-1, p089-1, p090-1, p092-1,
  p093-1).
- SCENE LIST's Edit and MONITOR's Level and Setting are a pixel higher at 43px (p076-1, p069-1, p070-1).
- MONITOR's CUE carries no glyph and sets its name at 31px, 3px below the middle of its face (p071-1).
- OSCILLATOR's OSC and Assign are 44px, with Assign's glyph a pixel higher (p073-1, p074-1).
- Of the names on two lines, SAVE/LOAD's Save/Load leads 16px (ink ending at y88 and y104, p089-1) and
  SCENE LIST's Store/Recall 12px (y89 and y101, p076-1).

Output Patch's two tabs stand a pixel closer than the others, the second starting at y114 (p060-1,
p061-2).

## The signal the meters read

The simulator has no audio. The meters read a synthetic signal that every input source carries of its
own, taken through the mixer along the unit's own routing (`src/screens/signal-flow.ts`). The laws and
the points read in this section were confirmed on a URX44V (System 1.3.1.0). The URX22
and URX44 run the same laws, bar the number of channels. That a send into a FIXED MIX bus hears neither the
send's [PRE] nor its placing was checked on a URX22 too.

### Input sources

- Each source carries a signal of its own that wanders slowly within 7 dB either way, apart for each
  source and each of its sides. Channels taking the same side of the same source move together.
- A source sits where it wanders about -26 dB at its shipped D.Gain: USB MAIN A / B / C and USB SUB at
  -12 dB before their D.Gain, AUX IN, USB DAW, HDMI and microSD Playback at -26 dB. Moving the D.Gain
  moves it as far.
- A MIC/LINE connector sits at -50 dB plus its A.Gain (Clip Safe is in "Head amp in the channel view").
- microSD Playback sounds only while a file plays. None is silent.
- A mono channel on a stereo source takes the left side on an odd-numbered channel and the right on an
  even-numbered one.
- The oscillator puts out its Level on Sine Wave, 2 dB under it on Pink Noise (the median of the unit's
  meter), and its Level for the width alone on Burst Noise.

### Summing

- Where one signal (the same side of the same source) meets itself on a bus, the two add as amplitudes:
  6 dB up at the same level, and cancelling where one is inverted by Φ.
- Different signals add as powers (3 dB up for two at one level). The oscillator on Sine Wave adds as an
  amplitude to any other signal too (the meters read peaks; on the unit two tones of different frequency
  read 6 dB up, and two separate pink noises 4 dB up).
- An FX channel's return adds as a signal apart from what went into it.

### Placing (PAN and BAL)

- PAN, a send's placing into a MIX bus, and BAL follow one law: 0 dB on both sides at the centre, 3 dB
  up on the side it leans to at the end, and the other side falling as it leans and silent at the end.
  The figures are a table read off the unit at every one of the 127 steps (`src/model/pan-law.ts`); the
  two sides mirror each other.
- BAL raises or lowers each side by its own side's figure and sends nothing across.
- A stereo-linked pair placed on its BAL puts the odd-numbered channel on the left alone and the
  even-numbered one on the right alone, each at 0 dB at the centre.

### Sends

- PRE is taken after the channel's EQ and INS FX and before its fader (on a stereo channel, before
  DUCKER); POST after the fader (on a stereo channel, after DUCKER). The channel's [ON] stops a PRE send
  as well.
- The assign to the stereo bus (the [ON] of SEND TO's STEREO card) cuts the way into the stereo bus alone and no
  other send. The level into the stereo bus is the channel's fader, and its placing the channel's PAN
  (BAL).
- A send into a MIX bus on FIXED takes the signal after the fader at 0 dB, whatever the send's level and
  [PRE], placed by the channel's PAN (BAL). On a stereo channel it is taken after DUCKER (confirmed on a URX44V). A send into a MIX bus on Pan Link is placed by the channel's PAN as well.
- A stereo channel goes into an FX bus as one signal, its two sides each 3 dB down and summed, and its
  BAL has no say.
- A MIX bus's TO ST puts the signal after the MIX fader, BAL, [ON] and INS FX into the stereo bus at 0 dB.

### CUE and MONITOR

- CUE takes a channel and an FX channel before the fader, [ON] and PAN (after the EQ and INS FX), MIX and
  STEREO after their fader and INS FX, and STREAMING after its DELAY, and sums what is cued. A mono
  channel goes to both sides at one level, and so does each channel of a stereo-linked pair, on `PAN`
  and on `BAL` alike.
- CUE runs in two groups: the inputs (mono and stereo channels, FX1 and FX2) and the outputs (STEREO,
  MIX 1, MIX 2 and STREAMING). Within a group cues add up. Cueing a strip of the other group takes each
  cue of the group that was cued out, and taking a cue out leaves the other cues as they stand. The
  outputs the first input cue takes out are remembered, and taking the last input cue out puts each of
  them back in the cue once; an output cued in between leaves nothing to put back, also for an input cue
  put back afterwards without its [CUE]. The inputs an output cue
  takes out do not come back. CLEAR CUE takes every cue out, puts nothing back and forgets the remembered
  outputs (`src/screens/cue.ts`, pinned by `src/screens/cue.test.ts`).
- That is the unit's Mix CUE. Under its other CUE Mode, Last CUE, cueing a strip also takes the other cues
  of its own group out, so a group holds one cue at a time; the two groups still take each other out, and
  the output the first input cue took out still comes back once the last input cue is taken out (confirmed
  on a URX22 and a URX44V). Switching the CUE Mode takes every cue out and forgets the remembered outputs
  (the guide's note, and confirmed on a URX44V). The CUE Mode is a setting of the unit (`monitor.cueMode`,
  on Mix CUE in a simulator fresh from the factory): a settings file carries it and a scene does not, and a
  settings file saved before the simulator kept it brings Mix CUE back.
- While CUE Interrupt is on and something is cued, MONITOR puts out the cue in place of its source. MONO
  puts the two sides, each 3 dB down and summed, on both sides. [ON] and LEVEL act after that.

### Blocks

- The EQ and the HPF take the level up or down by their power gain on pink noise, averaged over the whole
  band (20 Hz..20 kHz), and the oscillator's sine by their response at its Frequency, the curve the EQ screen
  draws. A stereo channel's EQ passes the signal at 176.4 / 192 kHz.
- An input INS FX amp (Clean, Crunch, Lead, Drive) and Pitch Fix put out what a table of pink noise
  taken through the unit at the effect's own values says (`INSERT_CURVES`). An amp's Output moves that by
  its own scale from where it ships, as it does on the unit, and its Master at the bottom silences it; the
  other Master values leave the table as it is. An effect over its sampling frequency limit passes the signal.
- An insert's compander puts out what the curve its screen draws gives. What goes into the curve is what its
  detector hears: a tone 0.8 dB over the meter's reading on Compander-S and 0.25 dB over on Compander-H, a
  noise 2.7 dB under on Compander-S and 7.1 dB under on Compander-H (fitted to the unit's sweeps at the
  defaults and at a -24 dB threshold; within 1.1 dB on a tone and 4 to 7 dB on pink noise). Its reduction bar
  reads how far the gain is under the gain on the flat of the curve, between the width and the threshold, as
  the unit's GR meter does. The flat of the curve is lifted no more than 18 dB, whatever the threshold and the ratio;
  a setting that would lift it further takes the whole curve down by the difference. The expansion hears nothing
  under -62 dB at the detector, and takes a quieter input down as far as it takes -62 dB (both Compander-S and
  Compander-H, the unit's inputs and outputs). M.B.Comp puts out what a table of pink noise and of a tone taken through the unit
  at the effect's own values says (`MBC_CURVES`), moved dB for dB by its Out Gain from the +4 dB it ships at,
  as on the unit.
- An FX channel returns what goes into it at a level set by the effect it runs (the pink noise difference
  at the unit's own values, `FX_RETURN_DB`). FX2 is silent in and out at 176.4 / 192 kHz.
- The detectors of GATE, COMP, DUCKER, the SSMCS compressor and M.B.Comp hear
  a set distance off the meter's reading, set by the block and by whether the signal is a tone or a noise
  (`DETECTOR_OFFSET`). A DUCKER keyed by a stereo source (a stereo channel or a bus) hears from the two
  sides summed (confirmed on a URX44V, keyed by MIX 2). A channel key is taken at that channel's Rec Point. The SSMCS compressor hears the SSMCS input taken through
  the side chain's bell (SC-Q, SC-Freq., SC-Gain) as the EQ takes a signal while the side chain is on, and the input
  itself while it is off.

### What each meter reads

| Meter | What it reads |
| --- | --- |
| A HOME strip's meter | On a channel, after the EQ and INS FX and before [ON] and the fader; on MIX and STEREO, after the EQ and before [ON], the fader and the INS FX; on FX, the effect's output; on STREAMING, before its DELAY |
| The two dots in a HOME strip's indicator block | On a channel, its input; on FX, the effect's output; on MIX and STEREO, the sum (before the EQ) |
| HOME's STEREO/CUE meter | The stereo bus after its INS FX; the cue while anything is cued |
| The channel view's LEVEL meter | After the fader (on MIX and STEREO, after the INS FX; on STREAMING, after its DELAY) |
| The channel view's input area and the INPUT screen's meters | On a channel, its input; on FX, what its bus brings (one bar); on MIX and STEREO, the sum (before the EQ); on STREAMING, before its DELAY |
| A block screen's IN / OUT | The block's own input and output; the three SSMCS screens the whole strip's, DELAY's OUT after the delay |
| The COMP Side Chain screen's SC meter | The SSMCS input through the side chain's bell (SC-Q, SC-Freq., SC-Gain) |
| The MONITOR screen's meter | After the LEVEL |
| A RECORDER track's meter | A channel at its Rec Point, a bus as it goes out |
| OUT on RECORDER's Play and Edit tabs | What the file playing puts out (after microSD Playback's D.Gain); silent while stopped or paused (after [■] and paused, confirmed on a URX44V) |

- The left dot (signal) lights green from about -40 dBFS and stays lit while the right dot (clip) is red.
  The right dot lights while the level is at -3 dBFS or over, and not at -4 dBFS (on a channel, an FX channel,
  STEREO and a MIX bus alike; confirmed on a URX44V).
- While the level just ahead of a fader clips, the meter just after the fader reads the clip even with [ON]
  off and the fader down (on MONO IN and FX the LEVEL meter, on a stereo channel the one before DUCKER, on
  MIX and STEREO the one before the INS FX). The two sides read apart: a side that does not clip reads its
  own level. The meters after DUCKER and the INS FX do not, and nothing of it goes on.
- Bars, clip marks and the indicator dots rise at once and fall at 30 dB a second. Reduction bars carry
  no tail.

## Meter scale

A level meter's bar lights up to where the reduction bars' scale ("The three dynamics screens (GATE / COMP / DUCKER)") puts the
level, laid from 0 dB down: the top at 0 dB, 10/21 of the bar at -18 dB, 3/14 at -36 dB, and empty from
-60 dB (`levelBarShare`). The bars the meter part (`meter`) draws and the channel view's COMP block level
bar use this scale. The lengths of HOME's meters, the channel view's
LEVEL, the GATE screen's IN, the COMP block's level bar and a RECORDER track's meter read on the unit's LCD
are each within 0.9 mm of this scale (the largest gap being the GATE screen's IN,
0.9 mm at -48 dB). The clip dot lights while the level is over the top of the bar, 0 dB (over full scale), and not at 0 dB
itself (confirmed on a URX44V).

## Meter color zones

A meter's bar is green over its lower half and yellow over its upper half, and the bar itself carries
no red. What lights red is the clip dot above the bar, when the level goes over the top of that meter.
The boundary sits at the middle of the bar (on a bar an odd number of rows tall the middle row is
yellow) and does not move with the meter's length. Only the part below the level is lit and
the boundary stays at the middle of the bar itself, so the zones do not move as the level moves and the
unlit part carries none of their color. The level is taken to a whole row.

The ends of the bars and clip dots are drawn pixel by pixel in the shades the unit draws its corners in.
A 4px part colors the end row's two corner pixels and the sides of the next row; a 6px part colors the
end row's two corner pixels (the pixels outside them take the ground) and the sides of the next two
rows. The colors for each meter ground are the `--meter-*-outer` / `--meter-*-inner` tokens in
`design-tokens.md`. The corners of a bar lit to its top take the values of the figures that show one,
p084-2 (4px wide) and D0 p106-1 (6px wide), for the meters of that width, and a lit clip dot's corners take
D0 p106-1's values at either width. COMP's gain reduction bar is drawn the same way, its top end in
`--gain-reduction-outer` / `--gain-reduction-inner`.
Where the lit part stops short of the bar's top, the row it starts on and the sides of the rows under it
are drawn the same way (on a 6px part the pixels outside the end row's corners keep the bar's unlit
color), and each row takes the shades of the yellow or the green it is lit in. The colors are the
`--meter-*level-*` tokens.

The figures disagree on where the meter's color zones are. The figures that light yellow above
green with the boundary at the middle of the bar are D0 p036-1, p037-1, D0 p045-1, D0 p047-1, p049-5, p049-6,
D0 p067-1, p086-1, D0 p090-1, D0 p094-1, p103-1, p103-2, D0 p099-1, D0 p103-1, D0 p104-1, D0 p106-1, p115-1, p037-1,
p118-1, p119-1 and p124-1. The figures whose green runs past the middle are p049-1, p050-1, p052-2,
p052-3, p099-2, p099-5, D0 p113-1 and D0 p114-1; of these, p052-3 also lights yellow, and turns yellow at
69% of the bar on its STEREO/CUE meter (bar y149..219). In D0 p106-1 the OUT meter is lit yellow up to
the top of its bar, with the clip dot above it red. The implementation follows the middle (the
"Meter color zones" section).

## STEREO/CUE meter

It stands below [Sends] on the rail. The box is x422..475 / y113..227, and the outline of the frame
that appears when CUE is raised (2px, `--accent-on`) is exactly the box's outline. The frame is drawn
inside the box, so it changes neither the box's size nor the positions inside it. The box has two
rows, a 27px name band and an 80px bar, and the band keeps its height even when no name shows. So
lighting or clearing CUE moves none of the rail's other controls ([Sends], the knob mode button). On
the unit, too, the bar stands at the same x441..456 / y140..219 for STEREO (p046-1) and CUE (p052-3).

The name `CUE` sits at the bottom of the band (`--fs-md`; x437..460 / y125..135 against the unit's ink
at x437..459 / y126..134). The plate of the trash can (CLEAR CUE) hangs over the top right corner at
18x18 and cuts the frame under it (on the unit the top edge breaks right of x458 and the right edge at
y113..128). The name is drawn over this plate, so the plate does not hide the text.

The trash can glyph is pushed to the plate's top right and drawn at 12x14. It is a filled glyph of its
own, sized so its edges land on whole pixels (shrinking a 24-unit line drawing makes it half as dense
overall and misses the unit's face (132,227,255)). On the unit: handle x466..469 / y112, lid
x462..473 / y113..114, body x463..472 / y115..125.

The bar is the same "wide meter" as the IN / OUT meters on the dynamics screens: 6px per bar, 4px apart
within a meter, a 6x6 round clip indicator, 3px between clip and bar, the ends of the bars and
the clip indicator drawn in the unit's corner shades, ground `--meter-track-wide`.
The two places share one rule.

What sits on the rail does not shrink when its neighbors push it (`flex-shrink: 0` on `.side > *`).
Fixing the height of the part that grows is not enough while another part can shrink, since the whole
rail moves.

## Toolbar icon row

HOME's icon row (SETUP / microSD / MONITOR / HOME) stays on the screens one level from HOME. Those are
the channel view (p095-1) and the Sends destination sheet (p052-1), declared with `toolbar: "home"` on
`ScreenDef`. The channel bank button belongs to a separate declaration (`bankButton`), and HOME, the
Sends destination sheet and the bank list show it. Around the Sends destination sheet and the bank list,
which carry both declarations as well, what shows through the dark answers no touch but for the button
lit there ("Sheets over the screen", "Channel bank layout").

The row reaches the right edge of the screen, lays out 40px cells 4px apart, and has a 1px divider
before HOME (the box is x297..479; the glyph centers are 318.5 / 362.5 / 406.5 / 455.5). The title is
centered on the screen, not on the remaining width. When a screen shows something left of the icon
row, it returns it as `headerRight` in `ScreenBody` (microSD's card eject button, x329..374 / y2..38).

The BRIGHTNESS and PERIPHERAL titles are upper case throughout. p057-1 and p062-1 draw them as `Brightness` and
`Peripheral`, but the unit shows upper case for both, and those two figures are treated as wrong (p056-1, in the same
chapter, draws `LANGUAGE` in upper case). Operation Mode's title and the SETUP box caption are mixed case as p043-1
and wide/p042-1 draw them, matching the unit.

## Toolbar back arrow

The back arrow is for going back to the screen beneath, and does not appear on a screen that has only
HOME beneath it. SETUP, microSD and MONITOR opened from the toolbar icons and SCENE opened from the scene
name show just the HOME icon (wide/p075-1, p083-1, p068-1). The channel view one level from HOME shows no
back arrow either, and keeps HOME's icon row (SETUP / microSD / MONITOR / HOME) up ("Toolbar icon row",
p095-1). What the bar shows follows the screen's declaration on `ScreenDef` and the stack depth together.
A screen declared with `toolbar: "home"` keeps the icon row at any depth (the channel view, the Sends
destination sheet and the bank list, each one level from HOME, "Toolbar icon row"). A screen declared
with `shellExits: false` and no `dimsBehind` (Operation Mode, USER DEFINED KNOBS' assignment sheet,
DATE / TIME's popups for the date and time and for the time zone, and the title entry sheet, also when
it opens as `microsd.name`) shows neither the arrow nor HOME, and a tap on the bare screen around it
closes it, but for the title entry sheet, which is left through its own controls alone
(`leavesOnTouchAround: false`). The Sends destination sheet and the bank list declare
`shellExits: false` with `dimsBehind: true`, and the icon row shows through the dark around them
("Sheets over the screen", "Channel bank layout"): the icons answer no touch, and a tap on the dark
closes the sheet or the list. Any other screen shows just the HOME icon one level from HOME, and the arrow and a divider two or
more levels down (`nav.depth > 2`): VERSION, SCENE LIST, CH SETTING, INPUT and so on (p054-1, p076-1,
p040-1, p106-1). `Escape` goes back on every screen.

## SETUP screen

Measured on wide/p042-1. `SETUP` sits at the center of the toolbar with the section name `GENERAL` below it,
14px in the regular weight and a pixel left of the screen's center, their tops at y13 and y38. At the left end is the
Operation Mode box (x7..130 / y2..41, face `--surface`, a 3px shadow at the bottom, the `Operation Mode`
line and the mode name line centered). The `Operation Mode` caption is 9px at weight 500 in `--caption-pale`, and
the mode name is in the regular weight (wide/p042-1).

The four GENERAL items sit on a tray of their own (x31..448 / y54..107, face `--menu-tray`), as 100x46
buttons 3px apart. The rest are stacked in three 120px columns (13px apart) from x47, 46px high at
y112 / y166 / y220. The URX22 has no Date/Time, and leaves its place empty with [Software Integration] at the
right end of the same row (confirmed on a URX22). A name on two lines leads 18px (the left column of the second row in wide/p053-1, its ink
starting at y120 and y138). A name on one line, in the middle column of the third row, has its ink at
y236..245 on a face (without the band) of y222..260 (wide/p053-1). Every name stands a pixel below where the
button centres it (the ink of GENERAL's `Version` at y74..83, wide/p053-1).

While microSD playback holds a file, playing or paused, [Sampling Frequency] and the Operation Mode box take the face of
a button that cannot be used (face `--surface-disabled`, words `--menu-text-disabled`) and open nothing when pressed
(confirmed on a URX44V with System firmware 1.3.1.0, playing and paused). They come back once the file is let go,
by [■] or at the end of the file. [Sampling Frequency] in recording mode is in the recording mode paragraph of
"RECORDER".

The Operation Mode screen spaces its toolbar title 0.05em apart and sets it a pixel higher than other screens do
(x184..294 / y16..29 in p043-1).

Over the mode options stand two frames for each mode's HOME drawn small (x31..230 on the left and x250..448 on the right, both
y54..166 in p043-1). Standard Mode's frame on the right holds a still of the current HOME at 0.4146 times its size, and Simple
Mode's frame on the left is a 1px `--surface` line alone (Simple Mode's HOME is left out). The still is a copy of a shell drawn
from the same store and then let go; it carries no ids, is hidden from assistive technology and holds no Tab stop. Simple Mode is left out, so its
option is disabled for good, drawn as an entry out of reach (face `--surface-disabled`, ink `--menu-text-disabled`, band
`--btn-bevel-disabled`), where p043-1 shows it chosen.

LICENSE takes the text's first line as its heading, 15px bold over a 1px `--text` rule (x31..372 / y79 in p055-1), and sets
the rest as paragraphs at 12px leading 17px, a line's worth apart. The text starts at x32 (p055-1). The words are the
simulator's own terms.

Auto Power Off ships on on the URX44V and off on the URX44 and URX22 (the URX44V from the NOTE under the user
guide's "Turning the power on/off", the URX22 checked on the unit as it left the factory, and the URX44
as a simulator default). SAMPLING FREQUENCY's [Follow USB] ships on on every model (checked on the URX44V and
URX22 as they left the factory). While it is on, the row of frequencies cannot be taken.

POWER MANAGEMENT turns Time with the fourth knob (p064-1). [Enable] sets its name at 13.5px and, unlit, takes the face
`--surface-btn` and band `--btn-bevel-plain` HDMI's [Enable] takes (x18..103 / y101..140 in p064-1). A value card's knob at the bottom of its range keeps a lit dot at
the start of its track (x357..359 / y223..225 in p064-1); a channel screen's knob shows no such dot at the bottom (p124-1).

DATE / TIME sets the date and the time on [Date/Time] at 12px, the city on [Time Zone] at 13.5px in the middle of its box,
and the format lists' values at 12.5px, and stands the `Date` / `Time` headings over the two lists at 13px, 2px above
them (p065-1). The [Time Zone] box stands a pixel right of the [Date/Time] box (x145..366 and x144..365 in p065-1).

The clock keeps a moment that runs with the computer's clock and shows it in the time zone [Time Zone] is set to,
so a new zone moves the date and time on the button; a unit as it ships is on Tokyo. A city keeps one time ahead of
or behind UTC, the same all year and in every year, with no summer time, as the unit does
([known-issues.md](known-issues.md)). [OK] on the
[Date/Time] dialog sets the clock to the start of the minute the dialog holds, in that zone, and it runs on from
there. The dialog's Day stops at the last day of the month its Year and Month hold (28 in February 2026), and a
Day past it comes down to that day as the Year or Month turns (both confirmed on the unit). The dialog's Year runs
from 2000 to 2099 and turns round: the step after 2099 is 2000, and the one before 2000 is 2099. The clock itself runs
on out of that range (past the end of 2099, or back before the start of 2000 under a zone further west), and the button
and the dialog read the year it is in; a step of the dialog's Year takes that year into the range, which repeats every
hundred years (from 2100, up to 2001 and down to 2099). What the unit's screens read across those turns of the year is in
[known-issues.md](known-issues.md). The clock keeps running through a reload, and a settings file does not carry it (it
carries the time zone and the display formats).

SOFTWARE INTEGRATION sets `Post Fader Send for FX` at 13px in the middle of the band's width (x18..401) and `for FX1` /
`for FX2` at 12.5px from x136, both in `--peripheral-text`, and sets its toolbar title at 12.5px (p066-1).

LANGUAGE sets a button's name as two 13px lines, 日本語 over Japanese, and the chosen language's button
carries its name in `--ink-on-lit` (p056-1).

## CONSOLE LOCK

System firmware V1.5. SETUP carries [Console Lock] on its bar, left of HOME (x298..421 / y2..41, p126-1): the
Operation Mode box's face and size, a padlock 10x13 and the name at 12.5px, 5px apart.

CONSOLE LOCK (p067-1) holds the button that locks the unit (x113..366 / y62..195, face `--surface`, corners of
`--radius-lg`, the 3px band) and [Change Password] (x311..406 / y205..252, a menu button with the copy mark in
`--field-mark` 5px in from its top right). The button carries a padlock 44x58 (x218..261 / y74..131, a 6px shackle
over a body with 6px walls and a round keyhole), `CONSOLE LOCK` at 13.5px and weight 500, and `A password is
required if one is set.` at 12.5px. The words of both screens are as the figures have them (confirmed on a URX44V).

The lock screen covers the whole glass, toolbar included, and has no figure; its words, its layout and its
timings were read off a URX44V. On black it sets `CONSOLE LOCK` at 22px and weight 500 (its ink centred on
y35), `Touch and Hold the Screen to Unlock the Console.` at 15.5px (y80) and `A password is required if one is
set.` at 12.5px (y116), with CONSOLE LOCK's own padlock at x218..261 / y144..201. A touch on it puts a faint
circle round the padlock; held for 1.2 s, the circle grows out of the padlock over the screen, the padlock opens
(its shackle swung to the right), and HOME comes back 0.9 s later. A shorter touch leaves the unit locked (confirmed on a
URX44V), and so
does Escape. Enter or Space held stands for a held touch. The colour of the circle is not measured. Nothing keeps
the lock, so a reload starts the simulator unlocked, as the unit starts unlocked after it is switched off and on.

[Change Password] opens a sheet on the confirmation dialog's frame: a padlock and `Change Password` at its top
left, `New Password:` and `Confirm Password:` beside a field each (137x36, the rename mark at its top right), and
[Cancel] / [OK]. A field opens the title keyboard, which shows an asterisk for each character and takes up to
eight (user guide, "Console Lock menu"). [OK] with the two the same sets the password, and both left empty take it
away; either way `Password Changed.` stands for 2 s and CONSOLE LOCK comes back. With the two different, `Entered
Password do not match, please re-enter.` stands for 2 s and the sheet comes back as it was. The messages carry the
information mark and no button. The sheet's words, its layout and the 2 s the message about two different passwords
stands follow the unit (confirmed on a URX44V).

With a password set, the unlock asks for it once the padlock has opened: `Type the password` on the same sheet,
with a `Password:` field. The wrong password brings `Incorrect password entered.` for 2 s and the sheet back with
what was typed; [Cancel], or any other way off it, leaves the unit locked on the lock screen; the right one goes to
HOME. [Change Password] asks for it in the same way before its own sheet. These are as a URX44V does them
(confirmed on a URX44V). The simulator keeps the password for the session only.

## VERSION screen

VERSION lists two rows, departing from p054-1 by decision: Total Version, the firmware version of the unit
the simulator stands for (V1.5.0.1), and APP Version, the shortened commit the simulator was built from
(`__URX_LCD_SIM_COMMIT__`, which `vite.config.ts` defines). They stand where p054-1 sets its left column's first two rows: names from
x28, colons at x124 and values from x129, the rows 36px apart with the ink of the Total Version row starting
at y73. Names and values are the same 13px in the regular weight. The title and Total Version's value match the unit
(confirmed on a URX44V).

## USER DEFINED KNOBS and LANGUAGE screens

Under each USER DEFINED KNOBS column stands a 55x54 picture of the knob, left edges at x26 / 130 / 238 / 342
and y208..261 (p058-1). Its rim runs from `--udk-dial-rim-top` down to `--udk-dial-rim-bottom`, and the face
inset 9px inside it from `--udk-dial-face-top` through `--udk-dial-face-mid` and `--udk-dial-face-low` to
`--udk-dial-face-bottom`, edged 1px in `--udk-dial-edge`. The picture is drawn on the screen, so it is not
the unit's physical knob; it turns nothing.

LANGUAGE offers only English: the simulator's messages are in English, so [Japanese] and [Chinese,
Simplified] are disabled for good, drawn as an entry out of reach (face `--surface-disabled`, name
`--menu-text-disabled`, band `--btn-bevel-disabled`), where p056-1 draws them usable. The one the
unit is set to stays lit, on the lit face [English] takes, so a unit set to Japanese leaves a button lit.

## Section bands

A section heading stands on a pale, square-cornered band `--dialog-sheet` in the dark ink `--surface-dim`,
13.5px in the regular weight. OUTPUT PATCH (ANALOG / USB), Peripheral (USB Main / HDMI), POWER MANAGEMENT
and SOFTWARE INTEGRATION set it at x18..401 / y56..79 (p060-1, p062-1, p064-1, p066-1), and DELAY sets
`Delay Time` over its cells at x12..411 / y110..133 (p124-1).

On OUTPUT PATCH the output captions are 13px in `--text` over their buttons, and [Default] is an
86x40 button at x314..399 / y225..264 with its name 13px at weight 600 (p060-1). [Default] asks first ([Cancel] /
[OK]), and [OK] takes the outputs on its own tab alone back to the sources they ship on (b under "Output Patch menu"
in the user guide; confirmed on a URX44V, on the USB tab); [Cancel] changes nothing. The dialog carries the i mark and `Reset to Default?`, the same on
either tab (confirmed on a URX44V). On Peripheral's USB Main
the caption stands at x63 / y94..106 and the note at x66 / y165..177, both in `--peripheral-text`, the
caption 13px at weight 600 (p062-1). On HDMI the HDCP caption stands at x45 / y87..95 over an 86x40
[Enable] at x18..103 / y101..140, drawn on the plain face `--surface-btn` with the band `--btn-bevel-plain`
while off, and Input Audio Channels stands at x63 / y157..169 over its pair at x62..359 / y178..217 (p063-1).

## Button shadows

A button's bottom 3px is a shadow band, and its name is centered on the face excluding that band. This
holds for menu items, language and Operation Mode options, dropdowns and plain buttons (measured on
wide/p042-1 / p083-1).

The band's colour follows the face. Under a (74,81,90) face it is `--btn-bevel`, (49,57,58). A button that cannot be
used takes `--btn-bevel-disabled`, a source button on the sunk face `--btn-bevel-sunk`, and [Follow USB] and a USER
DEFINED KNOBS knob card `--btn-bevel-plain`. An unlit block button's (214,206,214) face stands on a band 27% darker,
(156,150,156). CH SETTING's Color options and the channel bank list's items (the bank on display included) stand on
their face taken down by `--px-band-cast` (31%).

A control with a band (a button, or a panel such as a channel view block or a UDK card) sinks while a pointer holds it,
and while Enter or Space is held down on it with the focus: the band goes, and the face above it slides down the band's
depth (3px, 4px for [ON] / [CUE] / [PRE]) over 30ms to cover where the band was, the ground showing over it. The cut
runs along the control's own edges: pixel-drawn corners draw the face's top corners again at its sunk foot, and a part
rounded by the browser has the cut rounded at its four corners as the face is. While a key holds it down, the focus ring
stays where the control stands. When the screen is drawn again while the key is down, the control the focus comes back to sinks in
its place. When the focus moves elsewhere while the control the key went down on is still on the screen (a dialog the
key opened taking the focus to its [Cancel], say), that control comes back up and the one the focus moved to does not sink.
Each pointer holds down the control it pressed until that pointer is let go or cancelled: a second finger on another
control sinks that one too and leaves the first finger's down, and a control two fingers hold comes up when the last of
them is let go. When the same screen of the same channel is drawn again while a control is held down, the control drawn
in its place stands down at once, with no slide (`is-carried`), until the pointers holding it are let go, where it and
the boxes around it carry the same names: HOME stepping to another bank under a finger on CH 1's [ON] leaves the [ON]
drawn there, another channel's, up.
The shell reads which control has a band from its computed `box-shadow` at the moment it is pressed
(`src/ui/press.ts`), so a control given a band sinks with nothing more to do. A control out of reach does not sink.
Under `prefers-reduced-motion` the slide is not animated.

microSD's [USB Storage Mode] has the same face as other buttons, and turns `--accent-selected` while
the mode is on (p083-1 shows the mode on). While the mode is on the toolbar's HOME keeps its usual look and goes HOME,
and the other screens open (confirmed on a URX44V; how the user guide differs is under "What
the unit itself does not do" in [known-issues.md](known-issues.md)).

## RECORDER

A Record tab slot's meter shows the level of the slot's source whether or not a take is recording (c under Record
in the user guide's "RECORDER menu"). A pair is metered channel by channel, a bus in stereo. p084-2 is not
recording: the meter of the slot set to STEREO is lit, and the slots set to CH pairs stay dark. The toolbar's
[Track Count] stands at x7..130 / y2..38, its name near the left and its ▼ against the right (p084-2).
Its list prints all eight in two columns of four (p084-3). How many tracks the recorder carries is set
by the sampling frequency — 16 at 44.1 / 48 kHz, 8 at 88.2 / 96 kHz and 2 at 176.4 / 192 kHz. The
counts it cannot carry stay in the list, drawn on a face that takes nothing, and a list left up while the frequency
or the count moves is drawn again under the ceiling and lighting the count of that moment. **Raising the frequency
lowers the count to that ceiling, and lowering the frequency again does not raise it back.** The drop
happens when the frequency moves, and three paths move it — the SAMPLING FREQUENCY screen, a settings
file being loaded, and a unit coming back from storage. This [Track Count] is the only way back up. The copy mark on a slot's Source button is drawn the softened way the unit
draws it, each pixel mixing `--rec-copy-mark` into the face at a share of its own (`Icons.copySoft`), 1px in from the
button's top right (x378..387 / y185..194 in p084-2). The mark's top right pixel lies on the button's corner cut, so its
share is the one that gives the figure's colour over the cut. A take
moves through four states in turn. When the screen opens it is stopped, and the middle transport button carries the
green triangle, which does nothing when pressed. A press on [●] arms the recorder, and the ● fades out and back in over
two seconds (half the pace of a held EQ band's triangles). A press on the middle triangle while armed starts the take,
and the ● stops lit. While a take records, the sampling frequency (x15..59) and the running time (x187..233) stand over
the progress bar at y235..244, and the middle button carries the pause's two white bars instead of the green triangle
(x320..331 / y243..256 in p084-1). The running time moves on every second while the take records, rewritten in place
without rebuilding the screen. A press on the bars pauses the take; while paused the running time stands still and the
bars are the ●'s red, `--transport-rec`, and a press on the red bars records again, the running time going on from
where it stood. A press on [■] ends recording and returns the screen to the state it opened in. A second press on [●]
while armed does the same as [■], and [●] does nothing while a take records or is paused. On a card with nearly all its
room free, the unit's Record tab progress bar is an empty groove from end to end and stays one while a take records. The
simulator keeps it an empty groove whatever room the card has (f under Record in the user guide's "RECORDER menu" says
it shows the remaining free space on the microSD card).

Armed, recording or paused, the recorder is in recording mode. [Track Count] and the eject button keep what they show
on the face of a button that cannot be used (`--surface-disabled`, their name and mark `--menu-text-disabled`) and do
nothing when pressed, and the Record / Play / Edit tabs and the slots' Source buttons look as they did and do nothing when
pressed. Recording mode goes on off the RECORDER screen, and a 14px dot of `--transport-rec` stands at the lower right of
the microSD icon on the HOME and channel view toolbars (x364..377 / y22..35) and left of the name on the microSD menu's
[Recorder] (x62..75, 4px from the name). On the microSD menu everything but [Recorder] ([Save/Load], [Tools], [USB Storage Mode] and the eject
button) takes the face of a button that cannot be used and does nothing when pressed. SETUP's [Sampling Frequency] takes
that face too, as the unit does, and does not open the SAMPLING FREQUENCY screen (with a take paused too, confirmed on a URX44V).

While playback holds a file, playing or paused, the microSD icon on the HOME and channel view toolbars carries a
triangle of `--transport-play` pointing right where recording mode puts its dot (d under "Toolbar" in the user guide;
paused as well as playing, in the same shape and place, and on a channel view's toolbar, playing and
paused, confirmed on a URX44V). The triangle stands on the dot's rows and is as tall, 14px
(y22..35), and 10px wide 3px in from the dot's left (x367..376). It goes once the file is let go, by [■] or at the
end of the file ("What is on the card").

Moving to the Play or Edit tab holds up a `Loading...` modal for 2 seconds before the tab changes, and the Record tab comes up at once.

TOOLS carries the card-eject button on its toolbar as well (p092-1). [Format microSD] on the Format tab opens the
same keyboard screen the title entry uses, under the title `Volume Label`, with the card's volume label in the
field; it takes up to 11 characters, and [OK] goes on with the field empty too (the volume label is then
`Untitled`). [OK] brings up a warning with the dialog's frame and mark in `--dialog-caution`, and the warning's
[OK] holds up `Formatting in progress...` for 5 seconds, then empties the card and makes what is typed its volume
label. [Test microSD] on the Test tab holds up the modal `Loading...` uses, reading `Testing in progress...`, for
3 seconds. Once the test has run, `Result : A` stands
right of the button, and below it Card specs, BUS Interface, UHS Speed Class, Speed Class, 2 Tracks Recording and
Multi Tracks Recording, one line every 25px, the grade and the two recording lines in `--test-pass` (p093-2). The
report's values are the ones the guide's figure shows. The report stays through other screens and a format, and goes
once the card is taken out, as the unit does.

[Play/Pause] plays the file selected in the list; pressed while it plays, it pauses, and pressed again it goes back to
playing that file. Another file plays once [■] has stopped this one (the NOTE under Play in the user guide's "RECORDER
menu"). What plays is a two-track file on a card in the slot; with a folder or a file of four tracks or more selected,
the button does nothing (the NOTE under Record in the same section).

[Play/Pause] keeps its (74,81,90) face whether a file plays or not, and changes its mark. While a file plays the mark
is the pause's two white bars (x320..331 / y243..256 in p086-1); while nothing plays it is a green triangle. The
triangle follows the picture in the guide's description, the same image as the Record tab's play button.

The counter and the sampling frequency show over the progress bar only while playback holds a file, playing or
paused. Their line keeps its height while they do not show, so the bar stays where it is (confirmed on a
URX44V). The button left of the bar (three lines and a ▶) carries a white mark while a file is held, and a touch on
it brings the cursor to that file (f under Play in the user guide's "RECORDER menu"). With no file held it stays on
the plain face with its mark greyed, as [↑] does, and a touch on it does nothing. While a file is held, a touch on a
folder on the Play tab only brings the cursor to it and does not open it, [↑] on the path field takes the face of a
button that cannot be used and does nothing when pressed (playing and paused, confirmed on a URX44V), and
the Record and Edit tabs take the face of a tab that cannot be used and do nothing when pressed, as the unit does (with a file
playing, two touches on a folder open nothing, the Edit tab does nothing, and playback goes on, confirmed on a URX44V). [■]
lets the file go, as the end of the file does, and they come back.

While playback holds a file, playing or paused, the card-eject button cannot be used (a dimmed face in p086-1, the
plain face in p088-1; paused on RECORDER's Play tab as well, confirmed on a URX44V). On the microSD top,
while a file is held, playing or paused, everything but [Recorder] ([Save/Load], [Tools], [USB Storage Mode] and the
eject button) takes the face of a button that cannot be used and does nothing when pressed, as the unit does
([Save/Load] and [Tools] confirmed on a URX44V). SETUP's [Sampling Frequency] and Operation Mode box are
out of reach for the same time ("SETUP screen"). The
Play tab lists folders and the files that play, and leaves a file of four tracks or more off; its marks are a folder,
a file that plays, and the file playing or paused (a speaker). The Edit tab lists a file of four tracks or more as well, marked
`4tr` to `16tr` (List icons under Play and Edit in the user guide's "RECORDER menu"). Neither tab lists a file recorded
at another sampling frequency than the unit is running (the NOTE under Play in the user guide; on a URX44V a 48 kHz
take was on neither tab at 44.1 kHz and back at 48 kHz). Changing the frequency lets go of
a paused file too (checked on SETUP's Sampling Frequency). SAVE/LOAD marks a file with a
page, its corner folded down, carrying two lines (p089-1).

## What is on the card

The card carries three kinds of entry (`src/model/card.ts`): folders, the takes the recorder writes
(`.wav`) and the settings files SAVE/LOAD writes (`.urxf`). Folders stand first, and each group by
name, in the English order of letters whatever language the browser runs in. The simulator ships with a card named `test` in the slot and nothing on it.

[■] leaves the take on the card. Its name comes from the unit's clock as `YYYYMMDD_HHMMSS.wav`, its
length from the counter, its track count from [Track Count] and its place from the folder the card
browser is open on; a name the card already carries, in any case, takes the next second that is free, and a take
shorter than a second leaves nothing. A take stops, saying nothing, at the moment it fills what the card has left,
and is left on the card within that room; with no room for a second of take at the recorder's [Track Count] and
frequency, [●] does nothing (see [known-issues.md](known-issues.md)). RECORDER's `Time` column is the take's length, and
SAVE/LOAD's `Date/Time` column is when the file was written. Its date is printed in the order DATE / TIME's Display
Format Date is set to each time the list is drawn (a file written before the format changed reads in the format as it
now stands), and its time on the 24-hour clock whatever Time is set to (see [known-issues.md](known-issues.md)).

The free space is the card's capacity less what is on it. The capacity is the 125,000,000,000 bytes a
formatted 128 GB card leaves; a take costs its seconds × the sampling frequency it was recorded at (48,000 for
an older take that carries no frequency) × 3 bytes × its tracks (the guide's
specifications give the microSD card slot as WAV, 24-bit), and a settings file 28,696 bytes plus 21,972 bytes for each scene stored under
01 to 63 when it was written (files the unit wrote measured 28,696, 50,668 and 72,640 bytes with none, one and two
scenes stored; confirmed on a URX44V). It is printed over 1024³ to one decimal, as `116.4GB Free` (p088-1, p092-1).
The card's name, the volume label it was formatted under, stands on a line above it, the two lines top right and
set left from x313 (x313..387 / y58..81). Every card screen puts them in the same place (confirmed on a
URX44V): SAVE/LOAD's p089-1 and TOOLS' p092-1 show both lines, and RECORDER's p086-1 and p088-1 show the name
line empty. The name's line runs to the main area's right edge (x418), and a name that does not fit ends in `…`.
With no card none of these screens
is open: the microSD top takes their place. A touch on the eject button first asks `Eject the microSD card?` under the
circled i mark, with [Cancel] and [OK], as the unit does (confirmed on a URX44V). Its [OK] brings up the unit's
dialog `Now you may safely remove the microSD card.` with [OK] alone: the text on one line, the circled i
mark to its left and [OK] at the lower right (confirmed on a URX44V). That [OK] stands for the
card being pulled out (see [known-issues.md](known-issues.md)).

The first touch on a folder brings the cursor to it, and a touch on the folder the cursor stands on
opens it (not on RECORDER's Play tab while a file is held, "RECORDER"); the list then carries what is in it (the guide's "File list" under the RECORDER menu).
[↑] climbs one level and stands out of reach at the root, and on RECORDER while a file is held ("RECORDER"). The path field shows where the browser
stands from the root, and a path too long for it is shown from its end (the same section's "Folder
name display"). A new folder and a [Save as] settings file are made in the folder that is open.
A name too long for the File Name column ends in `…`, its extension cut off with the rest
(SAVE/LOAD, confirmed on a URX44V); RECORDER's list is the same list and ends it the same way, which has not been compared with the unit.

On the Edit tab, [Delete] asks `Delete the selected file?` before it takes the entry off, and
[Rename] and [New folder] open the same sheet SCENE's title opens, on the card's keyboard ("The title
entry sheet"). [Delete] and [Rename] take a file alone and stand out of reach with a folder under the cursor, as on
the unit, whose LCD has no way to delete or rename a folder (confirmed on a URX44V). [Rename] onto a name the folder
already carries brings up `File already exists.` with the i mark and [OK] alone, as the unit does,
and renames nothing: [OK] goes back to the sheet as it was typed (on SAVE/LOAD's and RECORDER's
Edit tabs alike). Names are compared without regard to case, so a name that differs from another
entry's in case alone is refused the same way (a file's name on SAVE/LOAD and a take's,
confirmed on a URX44V). The name is
compared as it will stand, its extension on: a settings file renamed `qz` beside the folder `Qz` becomes `qz.urxf`, one
renamed `take` beside `take.wav` becomes `take.urxf`, and one renamed `Fold` beside the folder `fold.urxf` is refused
(confirmed on a URX44V). The extension goes on whatever is typed, so `new.urxf` typed becomes `new.urxf.urxf`,
and so does `zz.urxf` typed beside the folder `zz.urxf`; a name typed as a file of the folder is named, in any case, is refused as well,
`mix.urxf` typed beside `mix.urxf` and `CC.urxf` typed beside `cc.urxf` (confirmed on a URX44V). A take renamed with RECORDER's [Rename] takes `.wav` after what is typed and is
listed under that name (`rn1` typed lists as `rn1.wav`, confirmed on a URX44V). A file renamed onto its own name in other case takes it (a settings
file, confirmed on a URX44V). [New folder] under a name the folder already carries, a folder's or a file's, spelt the same or
in other case, brings up `Directory already exists.` with the i mark and [OK] alone and makes nothing, and [OK] goes
back to the name sheet, as the unit does (a file's name spelt the same and in other case, and a folder's in other case
and spelt the same, confirmed on a URX44V). The sheet holds the name as it was typed, as it does
after [Rename], as on the unit (confirmed on a URX44V). TOOLS' [Format] leaves the card
with nothing on it. On SAVE/LOAD, [Save] writes the unit's settings over the selected settings file,
[Save as] writes them under the name that is typed with `.urxf` after it, and [Load] puts a file
back on the unit. Writing over a file that is already there, or a [Save as] under the name of a folder in the folder
that is open, asks `File already exists. Replace it?` first; loading asks nothing. Under a folder's name, [OK] leaves
the folder as it is and writes nothing, as the unit does. A [Save as] name that differs from a settings file's in the folder
that is open in case alone asks nothing and writes over that file, which keeps its name as it was spelt, as the unit does; one
that differs from a folder's in case alone asks nothing and writes nothing. The name is compared with its `.urxf` on: `wk`
typed beside the folder `Wk` writes `wk.urxf` (confirmed on a URX44V). On a card with no room for one more settings
file, a [Save as] under a new name writes nothing and shows nothing, and writing over a settings file there goes
through only where the room the file written over takes, handed back, holds the new one (an overwrite that grows by
more scenes than the card has room for writes nothing, by [Save], by [Save as] under the same name and under the
name in other case alike; what the unit does with a full card is in `known-issues.md`). [Save] and [Load] stand out of reach until a settings file is under the
cursor. A settings file carries every value but the screen's own state (`ui.` bar the destination HOME's [Sends]
shows, and the tabs OUTPUT PATCH, PERIPHERAL and SCENE LIST's Standard / Simple stand on), the card itself (`sd.`), the clock
("SETUP screen"), what a linked pair's COMP hears (`pair.`, "The three dynamics screens (GATE / COMP / DUCKER)")
and each strip's [CUE], which a file the unit writes carries none of. A load leaves those tabs where they stand, as on the
unit (confirmed on a URX44V), and the cues as well, unless the file switches the CUE Mode: then every cue goes
out and the remembered outputs are forgotten, as a switch on MONITOR's CUE tab does. SCENE LIST's
cursor is in the file, and a load puts it back on the row it stood on when the file was saved, as on
the unit (confirmed on a URX44V, on Standard's list). Where the tab standing open does not
list that row, SCENE LIST opens the tab that does; a row both tabs list leaves the open tab where it
stands (confirmed on a URX44V, for Simple's P02 and 09 loaded with Standard open, and Standard's 00 loaded with Simple open). The bank USER DEFINED KNOBS
stands on is in the file, and a load brings back the bank the file was saved on, as on the unit
(confirmed on a URX44V). A load brings [Sends] back to the destination the file was saved on,
as on the unit (confirmed on a URX44V, for a file saved on MIX 1 and loaded over FX 1, and one
saved on ST at 192 kHz and loaded over FX 2 at 48 kHz). A source the file holds no D.Gain for comes back
to 0 dB when it is loaded, a BALANCE the file holds none for comes back to the centre, [Sends] comes back
on ST from a file that names no destination, and a scene number the file holds nothing under comes back
empty (confirmed on a URX44V).

A playback runs against the take's length, writing the counter and the bar in place once a second.
At the end of the file playback lets the file go, as [■] does: the triangle leaves the microSD icon, and RECORDER's card-eject
button and the microSD top's [Save/Load] and [Tools] come back in reach, as the unit does (confirmed on a
URX44V), as do the microSD top's card-eject button and [USB Storage Mode]. The Play tab shows what it
showed before the file played, the counter and the bar gone, and the cursor stays where it stood: on the unit, standing
on the file that played, it stayed there, after a visit to the microSD top as well, and taken to a folder while the file
played, it stayed on the folder.

## The SCENE LIST list

The Standard and Simple tabs are one grouped button rounded at its two ends only, like SAMPLING FREQUENCY's frequencies.
The Standard tab lists 00 Initial Data and the numbers 01 to 63, and the Simple tab the factory presets P01 to P03 followed by the
numbers Standard holds no scene under (Scene list and its NOTE in the user guide's "SCENE screen"). Since System firmware V1.5 the
Standard tab lists the factory presets P04 Music Production, P05 DAW Streaming, P06 Sing&Talk Stream and P07 Game Streaming
between 00 and 01 (p076-1, and confirmed on a URX22 and a URX44V), and the Simple tab does not list them (confirmed on a
URX22). A number with nothing stored under it has an empty title. A list that starts afresh (opened, or on the other tab)
scrolls by whole rows until the selected row stands in it entire, and so does a list drawn again in its place once the
selection has moved from outside the list (the cursor of a connected unit, a settings file); a glass that cannot be shown at
that moment does it once it can. A row touched on the list stays where it was touched, and so does a row the touches stood on
that a refusal of their write puts back; a move the unit makes of its own is followed onto any row, the one a touch waits on
included, and the touches after it start from the row it moved to. A list scrolled by hand stays where it is while the selection does not move. The bar's thumb draws no shorter than 15px (y110..124 in both p076-1 and
p077-1). The HOME box and SCENE LIST's top-left box both name the scene picked on the list by the list's rules (the picked
02 in p077-1), `00 Initial Data` on a factory unit. While the row picked is not the recalled scene (the row with the ▶),
the number fades out and back in over two seconds, and the title stays (confirmed on the unit; for the HOME
box, picking P01 on the Simple tab blinks the number of `P01 Live Music 0`, and picking the recalled 07 on the
Standard tab shows `07 Initial Data` without a blink). Where motion is reduced (`prefers-reduced-motion: reduce`) the
number holds still, and either box instead puts the list's ▶ ahead of its number while it names the recalled scene. The
unit's box draws no ▶ (D0 p073-1's box names P01, which carries the ▶ on the list, without one). The number of P01 to P03 is
`--scene-preset` green on the list and in either box (D0 p073-1; for the HOME box, P01 picked on the Simple tab in Standard
Mode, confirmed on the unit), and that of P04 to P07 is drawn as a user scene's (P05 and P06 on the list and P04 in the box
in p076-1). A title longer than the box ends in `...` (`Music Prod...` in p076-1). The numbers on the list
and in SCENE LIST's top-left box are set at the title's size, on the title's baseline (02 and `01234-56789` both at
y162..170 in p077-1, and the box's P04 and `Music Prod...` at y18..26 and y17..26 in p076-1).

The ▶ of the last recalled scene stands left of its number on the Store/Recall tab (x12..19 / y124..131 in D0 p073-1).
The Edit tab (p077-1) does not draw it on the same row. The number starts at x23 with or without the ▶. The Lock cell
of a scene the unit ships with (00 and P01 to P07) carries a factory: a sawtooth roof, a chimney and three windows
(x344..363 / y118..137 in p076-1). A scene the unit ships with cannot be stored over or edited.
The heading `Title` starts at x122 rather than over the middle of its column, and `No.` and `Lock` stand over the
middle of their cells.

[Store] opens the title entry sheet on the last recalled scene's title, on a number with nothing stored and on a stored
one alike. The sheet's [OK] goes back to the list and asks `Store to "Scene Memory #05"?` (the number is the picked
scene's) with [Cancel] / [OK]; [OK] stores the typed title and the mixer under the number, makes it the recalled scene, and
holds a `Scene store is in progress...` modal up for 2 seconds, as long as a RECORDER tab's `Loading...`. On the unit
the modal stood for about 1 to 3 seconds, a little longer or shorter each time (confirmed on a URX44V), and
the simulator holds it the same 2 seconds each time. [Cancel] on the sheet and on the question
stores nothing.

[Recall] cannot be used on a number with nothing stored, and a press asks nothing. On a stored number and on a factory scene
it puts that scene's mixer back at once and makes it the recalled one, asking nothing first, as the unit does (confirmed
on a URX22 and a URX44V). A source the scene holds no D.Gain for comes back to 0 dB, and a BALANCE the scene holds
none for comes back to the centre. A number whose stored copy in the browser cannot be read as a mixer is not
recalled: the mixer and the recalled scene stay as they are. A recall leaves the destination HOME's [Sends] shows where it stands, as on the unit
(confirmed on a URX44V, for a scene stored on MIX 1 and recalled over FX 1). Since System firmware V1.5 a scene
holds the output patch and the streaming bus as well, but for the streaming bus's DELAY frame rate (confirmed on
a URX22 and a URX44V), and it holds no [CUE], so a recall leaves the cues where they stand (the guide's list of what
a scene does not save). 00 Initial Data puts the factory
mixer back, and the factory output patch with it (confirmed on a URX44V, for USB SUB set to MIX 1, which came back on
STEREO). Each MIX's GEQ Link is off in it, as on
a unit reset to the factory under System firmware V1.5 (both confirmed on a URX22 and a URX44V; P01 to P07 hold it off too). P01 puts the factory output
patch and streaming bus back as well (confirmed on a URX44V, for USB SUB and the streaming bus's source, both set to MIX 1,
which came back on STEREO). Each preset lays settings
of its own over 00 Initial Data (P01 to P03 confirmed on a URX22, P04 to P07 on a URX22 and a URX44V, on every value of the scene
but the SSMCS values of a channel whose COMP/EQ Type is not SSMCS and the BALANCE of an unlinked mono channel). The main ones are below; the whole of what a preset
changes is in `src/model/scene-presets.ts`. The table's channels go onto the mono and the stereo channels from the lowest
number up. On a URX22, CH 3/4 to 9/10 take the table's four stereo channels, and its two mono channels take two of the table's
four: CH 1 the table's CH 1 and CH 2, on its HI-Z connector, the table's CH 3 on P01 to P03; CH 3 and CH 4 on P04; CH 1 and CH 3
on P05; CH 1 and CH 2 on P06 and P07 (confirmed on a URX22).

| Preset | Mono channels | Stereo channels (lowest number first) |
| --- | --- | --- |
| P01 Live Music 0 | CH 1-4 `Dyn.Mic` (A.Gain +40 dB, HPF, COMP, 1-knob EQ) | AUX IN / USB MAIN A / USB SUB / None |
| P02 Streaming 0 | CH 1-2 `Dyn.Mic`, CH 3-4 `Gt./Ba.` (HI-Z, A.Gain +15 dB, EQ off) | AUX IN / USB MAIN A / USB SUB / None |
| P03 DAW Rec 0 | CH 1-2 `Dyn.Mic`, CH 3-4 `Gt./Ba.`, all with Rec Point at PRE GATE and EQ off | USB DAW 1/2 / None / None / None, all with Rec Point at PRE EQ |
| P04 Music Production | CH 1-2 `Keys L` / `Keys R` linked as a pair on its balance, CH 3 `Vocal` (A.Gain +40 dB, HPF, COMP, 1-knob EQ), CH 4 `E. Gt` (HI-Z, A.Gain +10 dB, Insert FX Clean), all with Rec Point at PRE GATE | USB DAW 1/2 / USB DAW 3/4 / USB DAW 5/6 / AUX IN, named `DAW PB 1`, `DAW PB 2`, `Click` and `AUX`, all with Rec Point at PRE EQ |
| P05 DAW Streaming | CH 1-2 `Vocal 1` / `Vocal 2` (A.Gain +40 dB, HPF, COMP, 1-knob EQ), CH 3 `EA. Gt` (HI-Z, A.Gain +15 dB), CH 4 `E. Gt` as on P04 | USB DAW 1/2 / USB DAW 3/4 / USB MAIN B / AUX IN, named `DAW PB 1`, `DAW PB 2`, `Music` (DUCKER on) and `AUX` |
| P06 Sing&Talk Stream | CH 1 `Talk` (as P04's `Vocal`), CH 2 `Singing` (likewise, on +48V at A.Gain +30 dB), CH 3-4 `Keys L` / `Keys R` linked as on P04 | USB MAIN A / USB MAIN B / USB SUB / AUX IN, named `Karaoke`, `Music` (DUCKER on), `SE` and `AUX` |
| P07 Game Streaming | CH 1 `Talk` (as on P06, with GATE on), CH 2-4 named `CH 2` to `CH 4` with their faders at the bottom | USB MAIN A / USB MAIN B / USB MAIN C / USB SUB, named `Game`, `Music`, `V. Chat` and `USB SUB` |

P01 to P03 put the channel and STEREO faders at the bottom, take the sends to MIX before the fader, make FX 1 a Rev-X Plate
named `Reverb` returned at 0 dB, switch FX 2 off with an empty name, name MIX 2 `MIX3`, set the D.Gain to 0 dB, and switch the
mono channels' SSMCS off. On P01 and P02 the 1-knob EQ keeps the gains its Level scales with HIGH alone at +7 dB, while the
HIGH band shows 0 dB.

P04 to P07 put the STEREO fader at the bottom, name FX 1 `Reverb` and FX 2 `Delay`, return both at 0 dB, set the level of
their sends to both MIX buses at 0 dB, and name the MIX buses `Monitor1` and `Monitor2` (`Monitor` and `V. Chat` on P07). P04 and
P05 take the sends before the fader. P07 switches off the FX returns' and the stereo channels' sends to MIX 2 and `Talk`'s send
to MIX 1, and leaves the other mono channels' sends to MIX 2 on at the bottom of their level: right after it is recalled,
`Talk` alone reaches MIX 2 (`V. Chat`, which USB MAIN C carries), and the stereo channels reach MIX 1 and not MIX 2. Their voice channels keep the gains the 1-knob EQ's Level scales at the bands' own, the
Level standing at 50. P05 to P07 put USB MAIN A and USB SUB on STREAMING, and P06 and P07 USB MAIN B and C on MIX 1 and MIX 2.
P06 runs STEREO through Insert FX's M.B.Comp.

The Edit tab (p077-1) sets glyph-only buttons [Protect], [Delete] and [Title] along the foot in place of [Store] /
[Recall] (faces at x6..95, x149..238 and x291..380; glyphs a padlock 16x21, a bin 16x18 and a rename mark 20x20).

- [Protect] turns a stored scene's protection on and off. A protected scene's Lock cell takes the `--scene-protect`
  face under a `--list-selected-mark` padlock (01 in p077-1, the cell at x327..380 / y110..145, the padlock at
  x346..361 / y117..137). While a scene is protected, [Delete], [Title] and [Store] on the Store/Recall tab cannot be used.
- [Delete] asks `Delete "Scene Memory #05"?` (the number is the picked scene's) with [Cancel] / [OK], and deletes the
  scene on [OK]. The recalled scene can be deleted too; the scene box then keeps its number with an empty title.
- [Title] opens the title entry sheet.
- On a number with nothing stored and on a scene the unit ships with, [Protect], [Delete] and [Title] cannot be used.
- While Operation Mode is Standard Mode, the Simple tab's list can be recalled from only; [Store] and the Edit tab
  cannot be used (the NOTE under Edit in the user guide's "SCENE screen"). Switching from the Standard tab to the Simple
  tab with the Edit tab open moves to the Store/Recall tab. On the Standard tab, the Store/Recall and Edit tabs can be
  switched between whichever number is picked (confirmed on the unit).
- While Operation Mode is Simple Mode, only the Simple tab's list opens and the Standard tab cannot be used. The Edit tab
  can be used. With the Edit tab open on the Simple tab, setting Operation Mode to Standard Mode opens SCENE LIST on the
  Simple tab's Store/Recall tab, with the Edit tab unusable (confirmed on the unit).

## RECALL SAFE

System firmware V1.5. SCENE's menu carries [Recall Safe] beside [Scene List] (p75), and it opens RECALL SAFE, which
says what a scene recall leaves as it stands. The side menu switches between Input, Output and Others (p079-1,
p080-1), and the side rail carries nothing else. The tabs carry no glyph, stand 60 apart and 57 high, and set their
names in the middle. The guide says Recall Safe works in Standard Mode alone: in Simple
Mode the menu's [Recall Safe] is out of reach, and a recall keeps nothing.

- Input lists CH 1 to CH 4 a row each, a stereo input one row for its pair, and FX 1 and FX 2 a row each. Output
  lists MIX 1, MIX 2, ST and STR. `ST` and `STR` are written so, and `FX 1` and `FX 2` with a space (confirmed on a
  URX44V). A URX22 lists its own channels the same way (CH 1, CH 2, CH 3/4 to CH 9/10; its rows
  confirmed on a URX22, its columns not). The list on a URX44 is unconfirmed. A row's name box (x11..68, 36 high) puts the channel's fixed name over the name
  the user gave it, on a square of the channel's colour that stands for its icon (confirmed on a URX44V). A name
  longer than the box ends in `…`. On the Input tab, CH 1 named `WWWWWWWW` showed as `WWWW…` (confirmed on a URX44V). Its left
  corners are round and its right corners square (p079-1). A tap on it selects the row, and the selected row's box
  is framed in white with all four corners round; a tap on the framed box keeps it framed, and the
  frame stays across a switch to another tab and back. One row is selected across the tabs: selecting MIX 1 on
  Output takes the frame off CH 2 on Input. Left for SCENE and opened again, it opens on the tab it was left on with the
  same row framed. A stereo-linked pair (CH 1 and CH 2, CH 3 and CH 4) carries HOME's stereo-link mark, smaller, on
  a disc of the panel's grey, across the middle of the gap between its two names (confirmed on a URX44V). Switched off and on, the unit opens it on Input, and the row framed before stays framed
  (confirmed on a URX44V).
- A settings file carries what RECALL SAFE is set to, and a load puts it back (confirmed on a URX44V). A scene
  memory does not carry it, so a recall leaves it as it stands.
- Input's columns are Safe, All, Name, Source, HA, Processing, Rec Point, To MIX, To FX, CH ON, CH Level and To
  ST/Pan; Output's are Safe, Incoming Sends, All, Name, Source, Processing, CH ON, CH Level and To ST/Bal
  (confirmed on a URX44V). Safe,
  Incoming Sends and All stay, and the columns from Name onward scroll sideways under a bar at the foot, four in
  view on Output (p079-1) and five on Input. Seven headings break as the unit breaks them (`Process-` / `ing`,
  `Rec` / `Point`, `CH` / `Level`, `To` / `ST/Pan`) (confirmed on a URX44V). Every column's cells stand under its
  heading button, scrolled or not (confirmed on a URX44V). The rows scroll under the bar beside them, three in view.
- A cell with no button is black: HA on every row until its Source is selected; Source, HA, Processing, Rec Point
  and To FX on FX 1 and FX 2; Incoming Sends on ST and STR; Source on MIX 1, MIX 2 and ST; CH ON, CH Level and To
  ST/Bal on STR (confirmed on a URX44V).
- [Safe] reads `ON`, in a row name box's colour while off and green while on. A parameter button carries no words: dark grey while
  not selected and teal once selected. On a row whose [Safe] is on, a button not selected is paler and a selected
  one cyan. [All] and the headings read `All` on the dark face while none of theirs is selected, `...` while some
  are and `All` lit once all are, and the headings take a Safe row's faces while any row's [Safe] is on. The
  heading over Safe reads `ALL` in a row name box's colour, `...` cyan while some rows are on, and `ALL` green once all are
  (confirmed on a URX44V).
- Source goes by the input source's pair: CH 1 with CH 2 and CH 3 with CH 4. Selecting it opens the pair's HA, which
  goes by channel, and clearing it clears HA. A stereo input's Source goes by its own row and opens its own HA the
  same way. The two rows of a stereo-linked mono pair select as one: [Safe], CH ON and CH Level pressed on CH 1's row
  turn on with CH 2's, and a recall keeps the pair whole (confirmed on a URX44V). Linking a pair gives CH 2's row CH 1's [Safe] and
  selections, made before the link, and a selection CH 2's row held alone goes (confirmed on a URX44V). The other columns
  select together the same way (confirmed on a URX44V), and are taken to carry over at a link the same way. A
  recall that links a pair carries neither row onto the other, so a linked pair's rows can differ, and a parameter
  pressed on either row then gives the other row the pressed row's whole selection, [Safe] apart: with CH 3's row on
  Name and CH 4's on [Safe] alone, CH Level pressed on CH 4's row left CH 3's on CH Level alone (confirmed on a
  URX44V). A row's [All] selects every parameter, its HA included, then clears them. A heading selects its column on
  every row, and the heading over Safe turns Safe on every row of the tab, the other tab's rows left alone (confirmed
  on a URX44V).
- A recall keeps a channel's parameter only where the row's [Safe] is on and the parameter is selected, and keeps the
  sends into a MIX bus where its [Safe] and [Incoming Sends] are both on; [Safe] alone keeps nothing (confirmed on a
  URX44V). A kept HA keeps the channel's polarity, a stereo input's L and R alike, and the D.Gain of the channel's own
  input source, and no other source's: with USB MAIN A's kept, USB MAIN B's and USB SUB's went back (confirmed on a
  URX44V). A mono pair's
  Signal Type and a MIX bus's Pan Link are kept by any parameter the row keeps, whichever it is: [Safe] with no
  parameter selected keeps neither (confirmed on a URX44V). A pair's link is decided channel by channel: each row keeps its own channel's
  Signal Type, and the pair comes out of a recall linked only where both channels would come out STEREO, and with both
  MONO x 2 otherwise (both read MONO after a linked pair came apart with one row kept, confirmed on a URX44V).
  Recalling a scene with the pair linked onto the pair unlinked, one row alone with [Safe] and a parameter kept it
  unlinked (confirmed on a URX22 and a URX44V, with each row alone), and recalling a scene with the pair unlinked onto
  the pair linked kept it linked only with both rows (confirmed on a URX22 with both rows, and on a URX44V, where the
  first row alone and the second alone each let it unlink). A kept HA also keeps +48V, A.Gain and Clip Safe, which the
  guide's table puts under HA, and Hi-Z, which the table does not name (confirmed on a URX44V).
- Others lays out three bands, EFFECT, BUS TYPE and OTHERS (x10..389, 20 high), with the buttons four to a row
  under each (86 by 40, 12 apart): FX 1, FX 2, INS FX (Input), INS FX (Output); MIX1, MIX2; Output Patch (p080-1).
  A button is in a row name box's colour under white words while off and green while on (confirmed on a URX44V),
  and a lit one keeps what it names through a recall, whatever the rows' [Safe] are: an FX channel's effect, the
  inserts on the input or the output channels, a MIX bus's BUS Type, or the output patch. A lit [FX 1] kept FX 1's
  effect parameter while FX 2's, not lit, was recalled (confirmed on a URX44V); the other buttons are taken to work
  the same way.

## The title entry sheet

The sheet that [Title] and [Store] open covers the glass with the `--dialog-sheet` face. [Cancel] stands at the top left and [OK] at
the top right (the buttons of the DATE / TIME dialog), a black field under the gap between them (x124..361 / y49..89,
the title in 15px bold, a clear button at its right end), and the keyboard across the foot. The keys stand in four rows
(y96..135, y137..176, y178..217, y219..257) on forty columns, four to a key (x7..470, 2px between keys, 15px type).

| Layout | Row 1 | Row 2 | Row 3 |
|---|---|---|---|
| Letters | `qwertyuiop` | `asdfghjkl` from half a key in | [Shift], `zxcvbnm`, backspace (two keys wide) |
| Numbers | `1234567890` | `-/:;()\&` from the second key | [#+-], `.,?!'` from the third key, backspace |
| Symbols | `[]{}#%^*+=` | `_\|~<>$\"` from the second key | [123], `.,?!'` from the third key, backspace |

Row 4 runs the same in the letters, numbers and symbols layouts: the lead key ([123] or [ABC], one and a half keys
wide), space (three keys wide), `@`, `.`, and `<` and `>` (one and three quarter keys wide). [123] turns to the numbers,
[#+-] to the symbols and [ABC] to the letters.

[Shift] turns on and off at each tap; while on, its face is `--accent-selected` and the letter keys draw and type
capitals. A title takes up to 16 characters, and a key typed past that changes nothing. `<` and `>` move the cursor a character at a time, and typing and backspace act at the cursor.
A title wider than the field shows its end, and a cursor moved back past the start of what shows stands at the field's left edge. The clear
button empties the field. The sheet opens on the letters with Shift off; [OK] on [Title]'s sheet writes the title, and
[OK] on [Store]'s goes on to the question before storing. [OK] does nothing while the field is empty, and [Cancel] writes
nothing.

A name on the card ([Save as], [New folder] and [Rename] on SAVE/LOAD, and [Rename] on RECORDER) opens the sheet on
the card's keyboard. Its letters and row 4 are the title's, and its numbers and symbols run as below (the same on [New folder]
and on RECORDER's [Rename], confirmed on a URX44V). A row shorter
than the title's stands centred between the keys at its ends, as the title's rows do.

| Layout | Row 1 | Row 2 | Row 3 |
|---|---|---|---|
| Numbers | `1234567890` | `-;()&` | [#+-], `.,!'`, backspace |
| Symbols | `[]{}#%^+=` | `_~$` | [123], `.,!'`, backspace |

A browser's keyboard types no more than those keys type. The extension (`.urxf` for a settings file, `.wav` for a
take) is not in the field: it stands outside it on the right, bold like the field's type, and [OK] puts it after the
name typed. [Save as] takes 14 characters, [Rename] 255 less the extension's (250 for `.urxf`, 251 for `.wav`) and
[New folder] 255, and a key typed past that changes nothing. TOOLS' [Format microSD] opens the volume label on the
title's keyboard.

## The focus frame

Of the controls the unit's knob turns, only the one touched holds the focus, shown in magenta (`--accent-focus`). None
holds it when a screen opens or after moving to another screen, with these exceptions: EQ opens holding the band picked
last (LOW at first), one band shared by every channel's EQ, which a reload keeps and [Initialize All Memories] brings back to
LOW; SSMCS EQ opens holding the band picked last there (MID at first), one band shared by every channel and kept apart
from EQ's; the COMP and EQ screens with 1-knob on open with the focus pinned on the level (below); an effect's page on
INS FX or an FX channel opens, and is stepped to, with its first knob's value framed (M.B.Comp's with the value it sets
out in a box, and Compander-H and Compander-S with none); and BRIGHTNESS, whose only turnable value is Screen, opens
holding it.

- Value boxes: a frame and a fill (`--accent-focus-fill`). A popup's values (DATE / TIME's date and time), HOME's strip
  levels and the knob readout along the bottom of the screen take none.
- Scroll bars: touching the list or text, or the bar, turns the rim magenta. SCENE LIST, microSD's lists, LICENSE, the
  input source sheet, SSMCS's Sweet Spot Data sheet, DATE / TIME's TIME ZONE and USER DEFINED KNOBS' assignment columns
  (only the column touched).
  A pulldown's option list and the pulldown box take none.
- The dynamics handles and EQ's band rings: the rim, and triangles blinking on both sides of the way the value moves
  (left and right for LOW and HIGH, above and below for LOW MID and HIGH MID).
- The channel view's blocks: the value box, framed as a value box is (DELAY's included, x405..464 / y92..113 in p103-2). EQ
  under 1-knob takes a frame a pixel clear of its panel (x300..381 / y83..128 in p101-4). Touching another value moves the
  focus away, and no more than one frame stands on the screen.
- The level on the COMP and EQ screens while 1-knob is on: framed from the moment the screen opens until it changes.
  Touching another control moves nothing, and no other value turns, the knobs along the bottom included. The USER
  DEFINED KNOBS cells still turn their assignments.

## Button corners

A button's corners are drawn as fixed pixels, not as the browser's curve. A radius of 4 takes three pixels out of the
button and lets the ground through the two beside them, `--px-cut-out` (40%) and `--px-cut-in` (8%). Nothing is painted
there, so a light face gets no dark rim and a sunk button shows no colour of its own at the corners; while it is sunk the
cut at the foot rises with the face, so the outline is the one it has at rest. A band is the face taken down by
`--px-band-cast` (31%), and the step where the face meets the band turns on the same two shares. The three come from the
figures (a face of 74,81,90 bands at 49,57,58 and one of 132,223,255 at 90,158,181; the corners were fitted over both a
sheet ground and a black one). The radius of 3 on [ON] / [CUE] / [PRE] is three shades over four rows, fixed for each
pairing of face, band and ground, so each set is a group of tokens (`--corner-*` in `design-tokens.md`). The bank buttons of USER DEFINED KNOBS and the
frequencies of SAMPLING FREQUENCY and CH SETTING's PAN and BAL join into one row, rounded at its two ends only (p058-1, p059-1,
p098-1). An effect's Cho, Off and Vib are such a row too, and Gate and Sync, each standing alone, turn all four corners in
the same pixels. The ends of RECORDER's
progress bars, and of their played part, are 12-row half-rounds drawn a pixel at a time too (p084-2, p086-1).
The rows of USER DEFINED KNOBS' assignment sheet (wide/p041-1), MONITOR's [Source] (p070-1), a RECORDER slot's Source
button (p084-2) and the panel a dropdown's list stands on (p084-3) round with the same radius-4 cut. The rows and the panel
carry no band, so no step onto one either. Both Source buttons step onto their band over three rows, the outer two pixels
in the band's colour and those inside them in `--corner-source-step-*` (p070-1, p084-2). Pitch Fix's keyboard panel has no figure and takes the same cut. The toolbar's channel box turns its top corners and its band's foot with the same cut, and
the channel's colour band climbs both sides of the box over three rows. The row just above the band carries the band's
colour on its outer two pixels and lays a mix of 87% band and 13% black at 45% on the third; the next carries the band's
colour on its outer pixel and lays 67% band and 33% black at 9% on the second; the one above lays 57% band and 43% black
at 42% on its outer pixel (shares fitted to the blue band of p095-1 and the orange one of p098-2).

The switch (`--pb-*`) and the title badge (`--pt-*`) draw their corners in the same 46 places, each from shades of its own.
The list of 46 layers stands in two rules because one rule can hold only one order of layers, and reordering either one moves
pixels on the rounded controls beside it (measured: 21 pixels on ch.eq, one step per channel, and 3 pixels on ch.comp with
1-knob lit). That the two agree on the places is guarded by "the two corner maps" in `src/style/columns.test.ts`. [1 1-knob]
lit draws the switch's places over the 1-knob panel in the `--corner-oneknob-lit-*` shades (p111-2).

A box's corners are drawn the same way, in a shape set by the kind of box.

- A sunk cell (the parameter cells, OSC's output, the channel view's PAN / LEVEL cells, DELAY's cells, an effect's panels, the dynamics screens' settings rows (p105-1)) and a channel view block
  round each corner over five pixels, in the ground and three shades. A block's bottom corners are drawn twice: the foot where
  the band meets the ground, and the step where the face turns onto the band (p057-1, p095-1). INPUT's panels take the same shape
  in two shades of their own (p106-1), and the 1-knob panel in three of its own (`--corner-oneknob-panel-*`, p111-2).
- SSMCS's Sweet Spot Data button rounds its top corners in the sunk cells' five-pixel shape, its band's foot over four
  pixels and the step from the face onto the band over five rows, in the `--corner-data-*` shades (p115-1).
- A value box and a well (RECORDER's slots, SCENE LIST's box, a box that only names its screen) round over three
  pixels, a well with one more shade inside the corner (p095-1, p069-1, p084-2). INPUT's value boxes carry no shade and
  turn in two steps of the panel alone (p106-1).
- A focused value box runs its 1px frame round the corner, turning in the frame's shades over the ground and over the fill
  (p095-1, p106-1).
- The frames of the EQ, GATE, COMP and DUCKER graphs round each corner over three pixels, in the ground and two shades laid
  over the frame (p113-1, p105-1, p121-1).
- The card's path field (SAVE/LOAD, RECORDER's Play and Edit) rounds its two right corners over three pixels and marks its two left
  corners with one shade where it meets the well beside it (p089-1, p086-1, p088-1). SETUP's GENERAL tray rounds each corner over
  five pixels in the ground and four shades (wide/p042-1).
- The knob toggle's top left corner and the knob readout bar's two top corners draw their 2px edge thickening round the turn
  (p046-1, p057-1, p038-4).
- A sheet's way out draws its bottom left corner in the `--sheet-back-corner-*` shades and its top right corner in the
  `--sheet-back-top-corner-*` ones (p106-2; see "Sheets over the screen").
- A HOME strip that is not selected turns its name panel's top corners in the raised face's shades and its bottom corners
  in its rail's colour: the foot mixes the rail over the glass at 36% / 74% / 80%, and the step climbing the side mixes it
  over the face at 100% / 92% / 60% / 23% / 18% (the same ratios on three strips in D0 p047-1). The selected strip keeps a
  rounded box, since its frame runs round a curve. A MONITOR strip draws its head's top corners and its banded bottom
  corners the same way (p069-1).

The colours are `--corner-sunk-*`, `--corner-block-*`, `--corner-well-*`, `--corner-focus-*`, `--corner-toggle-*` and
`--corner-readout-*`, `--corner-raised-*`, `--corner-mon-*`, `--corner-panel-*`, `--corner-plot-*`, `--corner-path-*` and `--corner-tray-*` in `design-tokens.md`.

## The three screens opened from toolbar icons

SETUP, microSD and MONITOR, the three screens the icons at the toolbar's top right open, do not show
the USER DEFINED KNOBS toggle at the bottom right (captures: p083-1 for microSD, p068-1 for MONITOR).
The screens hanging below them (VERSION, RECORDER, MONITOR's Level and so on) show it. Each screen
declares it with `knobToggle: false` on `ScreenDef`, and the shell draws accordingly. Besides the three
screens, the declaration also leaves it out of Operation Mode, USER DEFINED KNOBS' assignment sheet,
DATE / TIME's popups for the date and time and for the time zone, and the title entry sheet (also when
it opens as `microsd.name`). The Sends destination sheet and the channel bank list carry no declaration
and draw HOME's toggle showing through the dark around them, where a touch on it closes the sheet or the
list as a touch on the dark does.

## Dropdowns

A box that picks a value (Signal Type / Rec Point / COMP and EQ in CH SETTING, SETUP's Date/Time
format, Software Integration's destination, COMP's Knee, DUCKER's Ducker Source, DELAY's Frame rate)
opens a list of options on the screen when tapped, and closes when one is picked. It is not a control
that sends one value per tap. The glass holds five options; a longer list opens on the sheet the unit
opens a long list on (DELAY's Frame rate). A list laid out in a panel of its own stays on the screen
with more than five: DUCKER's Ducker Source opens as the panel three rows by eight under the box ("Head
amp column in the channel view"), and a delay's Note as three rows of five. A card on USER DEFINED KNOBS
is not such a box: a tap on it opens USER DEFINED KNOBS' assignment sheet.

A list or a sheet left up while the unit moves the value the box holds, or what it can take — Rec Point
losing PRE EQ to the morphing strip, Pitch Fix's Scale under MIDI Control — is drawn again with the choices
it offers then, lighting the value held then. The focus stays on the choice it stood on, and goes to the
one held where that choice has gone, or to the first where none is held.

A list's panel sets its choices 4px inside it on every edge, with 4px between them (measured on
p084-3: the panel runs y46..225, its first tile starts at y50 and its last ends at y221).

The box has face `--surface`, a 3px shadow band at the bottom and 12px padding on the left. A white 9x8
downward triangle stands 6px in from the right edge, its tip a pixel wide (measured on D0 p092-1 and p105-1).
COMP's Knee sets it 10px in from the right edge (x399..407).

The boxes and marks that differ by screen:

- DELAY's Frame rate: a 9x6 `--drop-mark` (p124-1).
- The Date/Time formats: a 10x6 `--drop-mark`, 12px (date) and 13px (time) in from the right edge
  (x246..255 and x344..353 / y209..214 in p065-1). The box has a 4px band, and the date box spans x144..267.
- Software Integration's destinations: a white 10x6 mark 11px in from the right edge (x265..274 in p066-1).
  The box is 40px high, the two rows are 11px apart, and the value starts 16px in.

The list opens directly below the box, and is pulled inward where it would cross the edge of the
screen. One that would run off the foot stands on the foot of the glass, as COMP's and SSMCS COMP's Knee
hangs from its box down to the foot (confirmed on a URX44V). CH SETTING's lists stand on BUS Type's 31px rows:
Rec Point opens beside its box with its second row level with the box (PRE COMP on a mono channel, PRE FADER
on a stereo one), COMP / EQ hangs under its box, and Signal Type hangs under its box down to the foot of the
glass (confirmed on a URX44V). A list taller than the
screen scrolls. It closes on a tap on an item, a tap outside the list,
or `Escape`, and also when the screen changes. It is implemented in one place, `openOptions()` in
`src/ui/widgets.ts`, shared by `pulldown()` (a box showing a value) and `dropdown()` (a box showing a
setting name).

## The send knob on a HOME strip

The knob at the foot of a strip turns the send to the destination the [Sends] tab is showing (g under
"Channel area" in the user guide). The channel's own fader is what feeds the stereo bus, so the fader
stands there instead (p048-1 reads the factory fader's `0.00`, p166-1 the send's `-∞` under MIX 1). The FX 1-2 faders ship at the bottom, `-∞`.
The tab names the stereo bus short, `ST`, and a numbered bus with the space, `MIX 1` (p048-1, p166-1).

While that send is switched off on the SEND screen, the knob's face and its lit arc take
`--send-off` and the value `--send-off-ink`. The knob still turns, and what it sets does not leave the
channel. The value alone stays light because it has to be read: 4.5:1 over the well it stands in (`--surface-well`).

## HOME strip layout

The selected strip's frame stands 2px **outside** the box (measured on D0 p047-1). It takes the near 2px
of the 8px gap between unselected strips, and for a strip at the edge of the screen it also appears in
the 2px margin outside the main area (left x0-1, top y48-49, bottom y270-271). `.main` lets it
overflow by that much (`overflow: clip` + `overflow-clip-margin`). A browser without
`overflow-clip-margin` (WebKit) cuts at the box's edge and loses the top, bottom and left sides, so
there `.main` is not clipped at all (`@supports not`). Nothing in `.main` reaches past the margin,
and its lists and graphs clip what they hold (`e2e/clip.spec.ts` holds all four sides in WebKit as
well). The strip itself has no border;
`padding` makes the inner margin.

A strip that is not selected draws its corners in the pixels of [Button corners](#button-corners). The selected
strip keeps a rounded box on a radius of its own (`--radius-strip`: fitting a circle to the unit's corner gives
5.98px, so 6px), since its frame runs round a curve.

The color rail at the bottom of a strip reaches the box's edges and meets the outer frame with no gap
(measured on p046-1 / p048-1). Its thickness is 4.0px at the middle of the strip (measured), and at the
two ends it turns upward along the corners. On a strip that is not selected, the turn is drawn in pixels
of the rail's colour mixed over the face and the glass, with the rail itself on the layer below. On the
selected strip it is drawn as "the strip's outline raised by the rail's thickness" (`box-shadow: inset 0
-4px` inside a frame with rounded corners). The rail's color is the strip's channel color, passed in the
`--rail` custom property.

The heights and gaps of a strip's contents also follow the unit's measured values. One strip's 220px
(the main area's height) breaks down as follows, with 6px margins left and right.

| Row | Height | Gap before |
| --- | --- | --- |
| Name panel (a `--surface-raised` band reaching the strip's edges) | 36 | — |
| Indicators and meter | 69 | 6 |
| ON / CUE (40 square each, 6 apart) | 40 | 7 |
| PAN slider | 4 | 9 |
| Level (38 square rotary and a 38x22 readout) | 36 | 5 |
| Bottom margin (the rail overlaps the bottom 4px) | 8 | — |

The indicator row is spread across the block, not packed to the left, and the row carrying GATE stands
a pixel lower (HPF / GATE at y115..123 in p048-1). The name panel's two lines end at x94 (p048-1). The block and the meter are 4px
apart, and the meter takes room for two lanes (8px) even for mono, so the block is 74px.

A stereo input's first name line reads `CH 5/6` with both numbers, the one its channel screens do not open on drawn in
`--strip-id-other` (the second line does not change). On the selected stereo input a tap on the name area swaps the channel
they open on and leaves the selection alone; on a stereo input that is not selected it selects the strip and leaves the channel
as it was (confirmed on a URX44V). A channel stepped to with `‹` `›` on those screens stays on HOME too. FX, MIX, STEREO and STREAMING have no
such choice, and HOME opens them on L. A tap on the indicator rows selects the strip, and opens the channel view on a strip already
selected.

The STREAMING strip has no [ON], PAN slider or level, and keeps [CUE] alone in the right half
(p049-5). No multi-function knob is assigned to the STREAMING position either.

ON / CUE have a dark shadow of their own color in the bottom 4px (on the unit CUE's face is
(214,206,214) and its shadow (156,150,156), which is 27% black laid over it). It is drawn as an inner
shadow, not a border. The level readout is centered in a box with a 4px corner radius; on the unit,
too, the margins left and right of the value are even.

The value box is exactly the width the rotary leaves, and does not change with the number of
characters. Checking the captures of HOME where the box is in the part the user guide shows (four
strips in D0 p036-1, p046-1, p048-1 and p052-4, the first strip in p049-1, p049-2, p049-4, p049-5 and
p050-1, and the second strip in p049-3), the box is the 38px at x56..93 in each (106px further right
for each following strip), with `0.00` and `-5.20` in the same box (D0 p045-1). 6px inner margin + rotary
38 + 10 + box 38 + 6px makes the strip's 98px.

Faders show one decimal place at -10 dB and below (`-10.0` / `-25.6` / `-96.0`). The top is `10.00` and
the bottom `-∞`, and any value the travel stops at fits in 5 characters, so the box does not need to
change width with the character count.

The name's second line, ON / CUE and the level value are `--fs-lg`, the name's first line (the channel number) is 12.5px, and the
indicator badges are 12.5px (on the unit they stand at about 9px and one step below that).

"the rows a HOME strip is cut into" in `src/style/columns.test.ts` pins the height breakdown and the
text sizes.

## Channel bank layout

Confirmed on the unit's HOME (confirmed on a URX44V). The toolbar's INPUT / OUTPUT buttons open the bank
list, and the bank to show is picked from the list. There is no path by which one tap of the button
advances one bank. The user guide's p48 names two ways to change the bank, touching the channel bank
selection button on the toolbar and swiping left or right in the main area, and its NOTE says a swipe
cannot move between the input and output banks.

In the simulator, a press on HOME's main area off the parts that answer a touch (a strip's name, its
indicator rows, [ON] / [CUE] and the level), by a mouse, a finger or a pen, let go on the main area 40px
or more of the page to the left or right of where it was pressed, moves one bank within the side on
display, left to the next bank and right to the one before, and stops at the side's last and first
bank. A press let go off the main area, or cancelled, moves none, and leaves nothing behind for the next
press; a second finger pressed while the first is down neither starts a swipe nor ends the first
finger's. On a URX44V, swipes to the left went from `CH 1 - 4` to `CH 5 - 12` and `FX 1 - 2` and stayed
on `FX 1 - 2`, swipes to the right came back to `CH 1 - 4` and stayed there, and the output side's one
bank stayed.

| Side | Bank | Strips |
| --- | --- | --- |
| INPUT | 1 | CH 1, CH 2, CH 3, CH 4 |
| INPUT | 2 | CH 5/6, CH 7/8, CH 9/10, CH 11/12 |
| INPUT | 3 | FX1, FX2 |
| OUTPUT | 1 | MIX 1, MIX 2, STEREO, STREAMING |

The bank list names a bank by the range of numbers in it, `CH 1 - 4`, `CH 5 - 12` and `FX 1 - 2` (a URX22's are `CH 1 - 6` and
`CH 7 - 10` over `FX 1 - 2`; confirmed on a URX22). The output side reads `MIX, ST` over `STREAMING`.

The marks inside a bank button are one per bank, and the mark of the bank on display is wider than the
others (25px against 14px, 6px apart, 15 rows high; on the INPUT side a bank not on display is
`--accent-bank-cell`, p048-1). The down mark right of the name is a 9x6 triangle drawn a row at a time
(`--drop-mark`), and [Sends] carries the same mark. On a side with two banks, though (the URX22's INPUT has two, CH 1, CH 2, CH 3/4, CH 5/6 and CH 7/8,
CH 9/10, FX1, FX2), the two marks are the same width and split the row in half. On a side of one bank (OUTPUT)
the mark stands 24px from both edges of the button.

The strip list in `src/model/units.ts` and `STRIPS_PER_BANK = 4` produce this arrangement.
"lays the URX44V banks out the way the unit does" in `src/model/units.test.ts` pins it.

The list is split in two by `INPUT` and `OUTPUT` bands, and item names are built from the bank's
contents (`bankName`). On the URX44V they are `CH 1 - 4` / `CH 5 - 12` / `FX 1 - 2` and `MIX, ST` +
`STREAMING` split over two lines, four items. Item names are white, as on HOME's bank button (p048-1), and
only the bank on display takes black. Around the list, HOME (the scene name box, the toolbar's icons
and the side rail) shows through darkened, as it does around the [Sends] list, and only the bank button
that opened the list stays lit. Nothing under the dark answers a touch, and the list closes on a second
tap on the bank button, a tap on the item of the bank on display, or a tap on the dark around it
(`Escape` goes back, as on any screen). How the outside looks and that a tap on the dark closes the
list were checked on the unit (a URX44V).

The user guide shows only part of each p49 figure (p049-1 to p049-6): x0..101 / y49..271 of p049-1,
p049-2, p049-4 and p049-5 (the first strip), and x106..207 / y49..271 of p049-3 and p049-6 (the second
strip), without the toolbar above y49. Outside those ranges the extracted files also hold the toolbar
and the other strips, and the toolbars of p049-1, p049-2, p049-3, p049-4 and p049-6 carry an icon at
x265..284 / y11..30 that is not in HOME's icon row (SETUP / microSD / MONITOR / HOME). The pixels
outside those ranges are not used as a basis for the implementation.

The user guide's "Channel view variations" figure (p049-3) shows one strip, FX1, at
x106..207 / y49..271, and no PAD strip. The extracted file p049-3 holds a PAD strip outside that range
(its name's ink at x74..95 / y56..80). The unit's third bank is FX 1 and FX 2, and PAD does not appear
among HOME's strips.

The URX44 has the same input strips as the URX44V and so the same three banks; the URX22 has two fewer
mono channels and so two banks. The URX22's two banks were checked on the unit by the names in its bank list
(`CH 1 - 6` and `CH 7 - 10` over `FX 1 - 2`). The URX44's arrangement is derived from
the confirmed "four strips per bank".
