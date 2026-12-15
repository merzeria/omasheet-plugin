# Changelog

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
