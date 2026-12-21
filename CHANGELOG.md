# Changelog

## 1.7.0

The Omasheet app is now [Character Keeper](https://github.com/merzeria/charkeep), and the bar follows it there:

- Characters are read from `~/Documents/CharKeep`, and the app's settings from `~/.config/charkeep/charkeep.ini`, so a folder chosen there or its sample party is still followed.
- Middle click, `e` and *Level up in Character Keeper* open the `charkeep` app, and bring its window forward when it's already open.
- The sheet helper is the app's current one, and keeps its downloads in `~/.cache/charkeep`, shared with the app.
- The Blood Hunter's Blood Maledict and the Mystic's psi points are counted, as in the app.

## 1.6.1

- The shots and misfires kept for each gun use only names of the weapon's
  own (never one a JavaScript object already has), and keep the latest 24,
  so a long campaign never grows the character past what the list holds.

## 1.6.0

- Guns: shots left in a weapon with Reload, counted on each attack and
  reloaded with a click; burst fire spends ten; a Gunslinger's firearm
  misfires on its Misfire score and waits to be repaired.
- Ammunition is counted only when the Omasheet app's *Count ammunition*
  switch is on, off by default: bullets, arrows, bolts and the rest, spent
  by attacks and reloads, with − / + / +10 on the Sheet tab.

## 1.5.1

A change of characters folder (in the Omasheet app or the plugin's
settings) now waits until every sheet write under way is done and recorded
in the list it was made for, and hit points waiting to be written are
written first. 1.5.0 could drop the record of a level-up already written to
the sheet, and offer it again.

## 1.5.0

Settings, in a new ⚙ tab:

- **Bar button:** the die (as before), the character's round portrait, or
  their hit points, turning to the warning colour at a quarter or less.
- **Opens on:** the last tab (as before), or always Dice, Characters or Sheet.
- **Last roll on the bar:** on (as before) or off.
- **Characters folder:** the bar now follows the Omasheet app's folder,
  so a folder chosen in the app's Settings, and its sample party, show here
  too. A folder can also be set for the bar alone.

They're kept with the widget in the bar's `shell.json`, and `omarchy bar set`
changes them as well. Nothing changes until a setting does.

Weapon mastery (the 2024 rules): a mastered weapon has a button with its
mastery on the Sheet tab, whose tooltip says what it does. After an attack
with one, the mastery is offered: **Vex** gives the next attack Advantage,
**Graze** deals its damage on a miss, **Topple** shows its saving throw DC,
and the others say what to do. Masteries come from the Omasheet app, or
from the sheet ("Rapier (Vex)"). Every weapon the app knows of is listed,
up to twelve: those carried, those mastered and any the sheet lists.

## 1.4.0

A character given pictures in the Omasheet app (1.5) shows their round
portrait on their card and on the Sheet tab; a click opens the full picture
in the image viewer. Only the app's own picture files for that character, in
the pictures folder beside the list, are shown.

If the portrait doesn't show after updating, restart the shell
(`omarchy restart shell`) or log out and back in: a panel that was already
open keeps the plugin's old code until then.

## 1.3.5

The class line shows the subclass beside the class: "Fighter (Gunslinger)
· Level 3", or "Fighter 3 (Gunslinger) / Wizard 2" for several classes. The
Omasheet app now reads a subclass from a D&D Beyond sheet, so a character
imported from one shows it too.

## 1.3.4

Writing to a character sheet is atomic. The new sheet and the current one
swap places in one step (`renameat2` with `RENAME_EXCHANGE`), so the sheet's
name never points at nothing or at a half-written file. If the version
swapped out isn't the one that was read, because the Omasheet app saved in
between, it's swapped back the same way.

A version of the user's sheet is only ever moved, never deleted: if it can't
go where it belongs, it's kept beside the sheet as
`<sheet>.kept-<time>.pdf`. The only file ever removed is the save's own
staged copy. Drives that can't swap (FAT) move the sheet aside instead, and
put it back if writing the new one fails.

## 1.3.3

Writing to a character sheet replaces it only if it still holds the version
that was read. The sheet is moved aside in one step and compared; if another
program (the Omasheet app) saved it in between, that version goes back and
nothing is written. If it can't go back because yet another file has
appeared, it's kept beside the sheet under its own name. The `.bak` backup
is exactly the version that was replaced.

Saving the character list keeps changes the Omasheet app made after the
panel read it: the list is read again just before writing, and every
character this save didn't touch is taken as the app left it.

## 1.3.2

A new character sheet is put in place by a rename that never replaces a
file, also on drives without hard links. Where even that isn't possible, a
copy that fails is cleaned up only while the file is still the one it made,
so nothing another program put there is removed. The one-time move of the
character list from ~/.local/share/omasheet no longer follows a link at its
new place, and a character id has to start with a letter or digit.

## 1.3.1

Making a character sheet on a drive without hard links (FAT, as on many USB
sticks) no longer leaves a partial PDF behind if copying it into place fails,
so trying again works.

## 1.3.0

Characters with several classes, as the Omasheet app now keeps them: the
panel shows "Fighter 3 / Wizard 2", hit dice count every class's dice
("3d10 + 2d6", the largest spent first), spell slots follow the multiclass
spellcaster table with a warlock's pact slots apart, and resources come
from each class at its own level. A level-up here goes to the first class,
and the sheet keeps every class in its class box; taking up a new class is
done in the app.

The Spells tab shows each casting class's save DC and attack, and with
several classes only spells of a class that prepares (Cleric, Druid, Wizard,
Paladin, Artificer) need preparing.

## 1.2.0

The Sheet tab tracks class resources and hit dice, as the Omasheet app does,
and both show the same. Each resource the class and subclass have at that
level (Second Wind, Action Surge, Rage, Ki, Grit, Superiority Dice and more)
has a box per use: *Use* (or `1`–`9`) spends one, the arrow gives one back.
*Hit die* (`d`) rolls one with Constitution and heals by it. *Short rest*
(`r`) brings back what recharges on one; *Long rest* (`l`) now also brings
back resources and hit dice: all of them in the 2024 rules, half in 2014.

A Features tab lists the features on the character's sheet by name, the
way D&D Beyond's export groups them: the class's, the subclass's, the
species' and the feats'. Click one, or press Enter on it, to read what it
does, with any choices made within it (a Gunslinger's trick shots, weapon
masteries) underneath. `omarchy-shell io.github.merzeria.omasheet features`
opens it. Features added in the Omasheet app come after the sheet's, under
"The character's own", and those hidden there are left out here too. A
character without a sheet shows what the app's character builder gave it.

A Spells tab lists the character's spells by level, read from their sheet
(a D&D Beyond export's spell pages) or, for a character made in the Omasheet
app, its builder's, with any added in the app after them. On top is a box for
each spell slot (a warlock's pact slots too); click one to use it or give it
back. Open a spell to read what it does, looked up on the wiki for the
character's rules (and kept, shared with the app), and to cast it: a button
for each slot level it can use, the pact slot, or *Ritual* for a ritual. `c`
casts the highlighted spell with its lowest slot. Spells the app marks
prepared (or the sheet's P, until then) show as such; `v` lists only those.
A long rest brings every slot back, a short rest a warlock's.
`omarchy-shell io.github.merzeria.omasheet spells` opens it. The tabs show
their names only when open, so all five fit.

The Sheet tab keeps death saves and conditions, as the Omasheet app does.
At 0 hit points it counts successes and failures: *Death save* (`0`) rolls
a d20 (10 or more succeeds, a 1 is two failures, a 20 brings the character
back with 1 hit point), damage while down is a failure, healing ends them,
and a click on a circle marks one by hand. Conditions (Poisoned, Prone,
Grappled and the rest) show with what each does in the character's rules,
and *Change* (`k`) switches them on or off, with the level of exhaustion.
A long rest takes a level of exhaustion away.

The dice tray is D&D's only: the Monster of the Week mode (2d6 + rating,
and its switch at the top of the Dice tab) is gone. Any roll can still be
typed or built from the dice.

The Omasheet app is a click away: middle click the d20, press `e`, or use
the *Omasheet* button at the top of the Characters and Sheet tabs. It opens
on the character you're looking at, or, when the app is already open, its
window switches to that character and comes to the front.

The Sheet tab rolls with the app's numbers for a character the app has
saved: weapons carried in the app (a pistol bought there is on the Sheet
tab), Armor Class, initiative, saves and skills with feats and magic items.
They're kept beside the character as `extras.app` and used while they're for
the character's level; otherwise, as before, the sheet's. `omarchy-shell
io.github.merzeria.omasheet app` opens the app, for a keybinding.

`sheet.py` follows the app's: on Windows its cache is in
`%LOCALAPPDATA%\Omasheet\cache`, and making a new sheet works on a drive
without hard links, such as a FAT USB stick.

## 1.1.1

Writing a sheet is safer. If another program saved the sheet after Omasheet
read it, nothing is written and the panel says so, rather than the other
program's changes being lost. The `.bak` copy is now made from the file as
it was read, and a symlink with that name is replaced rather than written
through.

## 1.1.0

Characters now live in `~/Documents/Omasheet`, where they are easy to find,
back up and copy to another computer. A list in the old hidden place moves
there by itself the first time, and the old file is kept as
`characters.json.old`. Sheets inside the folder stay linked when it moves.

## 1.0.0

First release: the dice tray, ability score rolls, the character tracker with
hit points and rolls from the sheet, XP and levels written into PDF sheets,
and level-ups worked out from the wikis.
