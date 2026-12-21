# Omasheet

A d20 in the [Omarchy](https://omarchy.org) bar: a dice tray and a D&D 5e
character tracker that writes XP and level into each character's PDF sheet.

![The Characters, Sheet and Dice tabs, with made-up characters](preview.png)

- **Left click** opens the tray, **right click** rolls the tray's current dice,
  **middle click** opens the [Character Keeper app](https://github.com/merzeria/charkeep) on
  the character last looked at (also *Character Keeper* in the panel, `e`, or
  `omarchy-shell io.github.merzeria.omasheet app`). The panel and the app share
  one character list, and each follows the other's changes as they're saved; the
  Sheet tab rolls with the app's numbers, so a weapon added in the app is there.
- **Dice:** click a die to add it, right click to take one away; modifier,
  advantage/disadvantage, natural 20s and 1s called out.
  Type any roll: `4d6kh3`, `2d20kl1+5`, `4d6dl1`, `d%`, `1d8+1d6-1`.
- **Scores:** rolls ability scores, 4d6 drop the lowest, six times, with modifiers.
- **Sheet:** one character at a time. Hit points (type `7` for damage, which temp
  HP soak first, `+5` to heal, `t5` for temp HP, `=30` to set, `max 40`),
  written to the sheet a moment after the last change. Class resources (Second
  Wind, Action Surge, Rage, Ki, Grit and more, with a box per use; `1`–`9` uses
  one) and hit dice (`d` rolls one with Constitution and heals by it); a short
  rest (`r`) and a long rest (`l`) bring back what the rules say. Resources you
  added in the Character Keeper app show here too. Every
  ability check, save and skill, initiative, weapon attacks and damage, and spell
  attacks roll with the sheet's own numbers, under advantage or disadvantage;
  a natural 20 on an attack doubles that weapon's next damage dice.
- **Features:** every feature on the character's sheet (class, subclass,
  species, feats) by name, with how often it can be used; click one, or
  `↑↓` and Enter, to read what it does, choices like trick shots included.
  Read from the sheet each time the tab opens, so a new D&D Beyond export
  shows straight away. Features added in the Character Keeper app are there too, and
  those hidden in the app are left out.
- **Spells:** the character's spells by level, from their sheet or the
  Character Keeper app, with a box for each spell slot (click to use one or give it
  back). Open a spell to read what it does, looked up once on the wiki, and
  cast it with a slot of its level or higher, the pact slot, or as a ritual;
  `c` casts the highlighted one with its lowest slot. Prepared spells are
  marked as the app (or the sheet) has them, and `v` lists only those. Rests
  bring slots back.
- **Weapon mastery** (2024 rules): a mastered weapon shows its mastery
  beside its attack (hover for what it does). After an attack with it the
  mastery is offered: Vex gives your next attack Advantage, Graze deals its
  damage on a miss, Topple shows its save DC. Masteries come from the
  Character Keeper app or the sheet ("Rapier (Vex)").
- **Guns:** a weapon with Reload shows the shots left in it (`12/15`);
  each attack spends one, an empty gun won't fire, and a click on the count
  reloads it. Burst fire spends ten. A Gunslinger's firearm misfires on its
  Misfire score or less, and fires again once marked repaired. Ammunition
  itself is only counted when the Character Keeper app's *Count ammunition* switch
  is on (it's off by default, as many tables play): then attacks with a bow
  or sling spend it, and reloads take from it.
- **Death saves and conditions:** at 0 hit points the Sheet tab counts
  death saves; `0` rolls one, damage while down is a failure, and healing
  ends them. Conditions and exhaustion show with what they do; `k` switches
  them on or off. Shared with the Character Keeper app.
- **Portraits:** a character given a picture in the Character Keeper app shows its
  round portrait on their card and on the Sheet tab; clicking it opens the
  full picture in the image viewer.
- **Characters:** *Add from PDF* reads name, class, level and XP from a sheet.
  Works with the official fillable 5e sheet and D&D Beyond exports. A sheet whose
  XP says "(Milestone)" makes a milestone character, levelled up with the arrow.
  Giving XP (`300`, `-50`, `=6500`) or a level works out the level and rewrites
  the sheet's XP, Class & Level and Proficiency Bonus. The file before each
  write is kept as `<sheet>.pdf.bak`.
- **Settings** (the ⚙ tab):
  - **Bar button:** the die, the character's round portrait, or their hit
    points ("23/36", or "23+5/36" with temporary ones), in the warning colour
    at a quarter or less.
  - **Opens on:** the tab you left it on, or always Dice, Characters or Sheet.
  - **Last roll on the bar:** whether a roll's total shows beside the die
    for a few seconds.
  - **Characters folder:** follows the Character Keeper app, so a folder chosen in
    its Settings (OneDrive, say), and its sample party, show here too.
    Without the app it's `~/Documents/CharKeep`. Another folder can be set
    for the bar alone.

  They're kept with the widget in `~/.config/omarchy/shell.json`, so
  `omarchy bar set io.github.merzeria.omasheet button portrait` works too
  (`button`: `die`, `portrait`, `hp`; `openOn`: `last`, `dice`, `characters`,
  `sheet`; `flash`: `true` or `false` with `--json`; `folder`: a whole path,
  or `""` to follow the app).

## Install

```bash
omarchy plugin add https://github.com/merzeria/omasheet-plugin.git --enable
omarchy pkg add python-pypdf   # only needed for writing to PDF sheets
```

Update with `omarchy plugin update io.github.merzeria.omasheet`, and remove
it with `omarchy plugin remove io.github.merzeria.omasheet`. Removing it
leaves your characters and sheets in `~/Documents/CharKeep` (or the folder
the app uses); delete that folder yourself if you want them gone too.

**What it touches.** The character list in `~/Documents/CharKeep`, or the
folder chosen in the Character Keeper app or the plugin's settings, and the
PDF sheets you link to it, which it writes only when you give XP, a level or
hit points, or press *Write*, keeping the file as it was before each write as
`<sheet>.pdf.bak`. It reads class tables from the wikis named under
*Level-ups* only when a level-up needs one, and keeps them in
`~/.cache/charkeep`. It reads the Character Keeper app's settings
(`~/.config/charkeep/charkeep.ini`) to find the app's folder, and changes no
configuration but its own settings in the bar's entry for it.

## Level-ups

 When a character with a sheet gains a level, their card shows
what the level brings before anything is written:

- new features and class table values (Second Wind 2 → 3, Sneak Attack 2d6 → 3d6),
  taken from the class table on the community wiki: dnd5e.wikidot.com for the
  2014 rules, dnd2024.wikidot.com for 2024 (set per character, read from the
  sheet where it says PHB-2024);
- hit points: the average or a roll in the tray (hit die + CON, plus Tough,
  Dwarven Toughness or Draconic Resilience when the sheet lists them);
- reminders for the choices that are yours: ASI or feat, subclass, new spells.

*Write level-up to sheet* then sets class & level, proficiency bonus, Max HP,
hit dice, spell slots, every proficient save and skill, passive scores, weapon
attack bonuses and spell save DC/attack (when the proficiency bonus changes),
and adds the new features with a link to the wiki page.

*Level up in Character Keeper* appears when the separate [Character Keeper desktop app](https://github.com/merzeria/charkeep) is
installed, and opens it on the character, for the level-ups with choices: an
ability increase (carried through to everything it affects) or a feat, the
subclass and its features, and new spells, written to the sheet at the end.
The app and this panel share the character list.

The wiki is only contacted when a level-up needs a class table it has not
seen, or when a spell is opened whose page it has not read; each page is
kept in `~/.cache/charkeep` for 30 days (shared with the app). From a class
table only feature names and table values are used; from a spell's page, its
level, casting lines and text, shown as plain text. Without the wiki
everything except the feature names and spell descriptions still works.

Characters are saved in `~/Documents/CharKeep/characters.json`, beside the
sheets the Character Keeper app makes. To move to another computer, copy the whole
`CharKeep` folder across: sheets kept inside it stay linked wherever the
folder ends up. Sheets elsewhere keep their full path, so copy those to the
same place, or move them into the folder first and link them again.
Sheet updates need pypdf: `omarchy pkg add python-pypdf`.

IPC: `omarchy-shell io.github.merzeria.omasheet toggle | dice | characters | sheet | roll "2d6+3"`

## Developing

The installed folder is a git clone, and the bar reloads the plugin whenever a
file in it is saved, so the loop is: edit, look, test, commit.

```bash
cd ~/.config/omarchy/plugins/io.github.merzeria.omasheet
node tests/models.test.js                  # dice and character logic
omarchy plugin validate .                  # the manifest
omarchy agent look plugin .                # the widget, rendered offscreen
omarchy-shell io.github.merzeria.omasheet toggle   # the panel, on the real bar
bin/preview                                # remakes preview.png from made-up characters
```

- `Dice.js` and `Characters.js` hold the logic, free of QML, so they're
  tested with plain Node. Put new logic there, with a test.
- `Panel.qml` is the panel, `BarWidget.qml` the d20 in the bar, and
  `i18n/en.json` every string the user sees.
- `sheet.py` reads and writes PDF sheets and reads the wikis. It's shared
  with the Character Keeper app, which keeps the original; copy changes across.
- Text from sheets, the wikis or the character file is shown as plain text,
  never rich text.

To release, raise `version` in `manifest.json`, note it in `CHANGELOG.md`,
commit, tag it (`git tag v1.1.0`) and push with `git push --follow-tags`.
Everyone who installed the plugin gets it with `omarchy plugin update`.

## License

MIT
