// node tests/models.test.js — checks the pure dice and character logic.
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert")
function load(file) {
  const src = fs.readFileSync(path.join(__dirname, "..", file), "utf8").replace(/^\.pragma library\s*$/m, "")
  const ctx = {}; vm.createContext(ctx); vm.runInContext(src, ctx); return ctx
}
const Dice = load("Dice.js"), C = load("Characters.js")
const same = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b))
const seq = vals => { let i = 0; return () => vals[i++ % vals.length] }   // values in [0,1)
const face = (v, s) => (v - 0.5) / s                                     // rng value giving face v on dS

// parsing
for (const ok of ["d20", "2d6+3", "4d6kh3", "2d20kl1", "4d6dl1", "d%", "1d8 + 1d6 - 1", "-2+d4", "3D6"]) assert(Dice.parse(ok).ok, ok)
for (const bad of ["", "2d", "d1", "4d6kh5", "1d20+", "2d6 3", "101d6", "1d1001", "abc", "<img src=x>", "4d6dl4"]) assert(!Dice.parse(bad).ok, bad)
assert.strictEqual(Dice.parse("4d6dl1").notation, "4d6dl1")
assert.strictEqual(Dice.parse("d%").terms[0].sides, 100)

// rolling and keeping
let r = Dice.roll(Dice.parse("4d6kh3"), seq([face(6,6), face(1,6), face(4,6), face(3,6)]))
assert.strictEqual(r.total, 13); assert.strictEqual(Dice.breakdown(r), "[6, (1), 4, 3]")
r = Dice.roll(Dice.parse("4d6dl1"), seq([face(2,6), face(2,6), face(5,6), face(1,6)]))
assert.strictEqual(r.total, 9)
r = Dice.roll(Dice.parse("2d20kl1+5"), seq([face(18,20), face(1,20)]))
assert.strictEqual(r.total, 6); assert.strictEqual(r.natural, 1); assert.strictEqual(Dice.outcome(r), "outcome.fumble")
r = Dice.roll(Dice.parse("d20+d4"), seq([face(20,20), face(2,4)]))
assert.strictEqual(r.natural, null)
r = Dice.roll(Dice.parse("1d20-2"), seq([face(20,20)]))
assert.strictEqual(r.total, 18); assert.strictEqual(Dice.outcome(r), "outcome.crit")
assert.strictEqual(Dice.roll(Dice.parse("d6"), () => 0.999999).total, 6)
assert.strictEqual(Dice.roll(Dice.parse("d6"), () => 0).total, 1)


// tray pool
let pool = Dice.addDie(Dice.addDie(Dice.addDie({}, 6, 1), 6, 1), 20, 1)
assert.strictEqual(Dice.poolNotation(pool, 3, "normal"), "1d20+2d6+3")
assert.strictEqual(Dice.poolNotation({ 20: 1 }, -1, "adv"), "2d20kh1-1")
assert.strictEqual(Dice.poolNotation({ 20: 1 }, 0, "dis"), "2d20kl1")
assert.strictEqual(Dice.poolNotation({}, 2, "normal"), "1d20+2")
assert.strictEqual(Dice.poolNotation({}, 0, "adv"), "2d20kh1")
assert(Dice.poolIsEmpty(Dice.addDie({ 6: 1 }, 6, -1)))
for (const s of ["2d20kh1-1", "1d20+2d6+3"]) assert(Dice.parse(s).ok)
let h = []; for (let i = 0; i < 15; i++) h = Dice.pushHistory(h, { total: i })
assert.strictEqual(h.length, 10); assert.strictEqual(h[0].total, 14)

// levels
assert.strictEqual(C.levelForXp(0), 1); assert.strictEqual(C.levelForXp(299), 1); assert.strictEqual(C.levelForXp(300), 2)
assert.strictEqual(C.levelForXp(6500), 5); assert.strictEqual(C.levelForXp(355000), 20); assert.strictEqual(C.levelForXp(9e6), 20)
assert.strictEqual(C.nextThreshold(1), 300); assert.strictEqual(C.nextThreshold(20), -1)
assert.strictEqual(C.levelProgress(600), 0.5); assert.strictEqual(C.levelProgress(400000), 1)
same([1, 4, 5, 9, 13, 17, 20].map(C.proficiencyBonus), [2, 2, 3, 4, 5, 6, 6])
assert.strictEqual(C.applyXpInput("300", 100).xp, 400)
assert.strictEqual(C.applyXpInput("+1,200", 0).xp, 1200)
assert.strictEqual(C.applyXpInput("-500", 100).xp, 0)
assert.strictEqual(C.applyXpInput("=6500", 100).xp, 6500)
assert(!C.applyXpInput("abc", 0).ok); assert(!C.applyXpInput("", 0).ok); assert(!C.applyXpInput("1e9", 0).ok)

// names and the store are untrusted
assert.strictEqual(C.cleanText("--exec rm\n-rf", 40), "exec rm -rf")
assert.strictEqual(C.cleanText("<img src=x>", 40), "<img src=x>")      // kept literally; shown as PlainText
assert.strictEqual(C.cleanPath("relative.pdf"), ""); assert.strictEqual(C.cleanPath("/a/b.txt"), "")
assert.strictEqual(C.cleanPath("/sheets/Thorin.PDF"), "/sheets/Thorin.PDF")
const store = C.parseStore(JSON.stringify({ characters: [
  { id: "thorin", name: "Thorin", className: "Fighter", xp: 450, pdf: "/x/t.pdf" },
  { id: "thorin", name: "Dupe", xp: 1 }, { id: "../bad", name: "x" }, { id: "ok", name: "" }, null,
  { id: "neg", name: "Neg", xp: -40, pdf: "../evil.pdf" }] }))
same(store.map(c => c.id), ["thorin", "neg"]); assert.strictEqual(store[1].xp, 0); assert.strictEqual(store[1].pdf, "")
same(C.parseStore("not json"), [])
same(C.parseStore(C.serializeStore(store)), store)
const added = C.fromSheet({ name: "", className: "Rogue", xp: 900 }, "/sheets/Wren Sheet.pdf", store)
assert.strictEqual(added.name, "Wren Sheet"); assert.strictEqual(added.id, "wren-sheet")
assert.strictEqual(C.makeId("Thorin", store), "thorin-2")
assert.strictEqual(C.replaceCharacter(store, "neg", { xp: 5 })[1].xp, 5)
assert.strictEqual(C.removeCharacter(store, "neg").length, 1)
// milestone characters
const brannoc = C.fromSheet({ name: "Brannoc", className: "Fighter", level: 3, xp: 0, milestone: true }, "/sheets/brannoc.pdf", [])
assert.strictEqual(brannoc.milestone, true); assert.strictEqual(C.levelOf(brannoc), 3)
assert.strictEqual(C.levelOf(C.normalizeCharacter({ id: "a", name: "A", xp: 6500 })), 5)
assert.strictEqual(C.levelOf(C.normalizeCharacter({ id: "a", name: "A", milestone: true, level: 40 })), 20)
assert.strictEqual(C.applyLevelInput("+1", 3).level, 4)
assert.strictEqual(C.applyLevelInput("7", 3).level, 7)
assert.strictEqual(C.applyLevelInput("=2", 3).level, 2)
assert.strictEqual(C.applyLevelInput("-5", 3).level, 1)
assert(!C.applyLevelInput("300xp", 3).ok)
same(C.parseStore(C.serializeStore([brannoc])), [brannoc])

// What the Character Keeper app records at a level-up survives the plugin's own saves,
// checked: only wiki links, plain names, no duplicates.
const leveled = C.normalizeCharacter({ id: "brannoc", name: "Brannoc", milestone: true, level: 4,
  subclass: { name: "Gunslinger", url: "https://dnd5e.wikidot.com/fighter:gunslinger" },
  feats: ["Tough", "Tough", "<b>Alert</b>", 7], spells: "Shield" })
same(leveled.subclass, { name: "Gunslinger", url: "https://dnd5e.wikidot.com/fighter:gunslinger" })
same(leveled.feats, ["Tough", "<b>Alert</b>", "7"])
same(leveled.spells, [])
same(C.normalizeCharacter({ id: "a", name: "A", subclass: { name: "X", url: "javascript:alert(1)" } }).subclass, { name: "X", url: "" })
same(C.normalizeCharacter({ id: "a", name: "A", subclass: "Champion" }).subclass, null)

// The app's build and equipment survive a save from the plugin as they are.
var carried = { weapons: [{ name: "Pistol", magic: 1 }], coins: { gp: 12 }, magic: [{ name: "Cloak of Protection", attuned: true }] }
var kept = C.parseStore(C.serializeStore([C.normalizeCharacter({ id: "g", name: "G", equipment: carried, build: { species: "Giff" } })]))[0]
same(kept.equipment, carried)
same(kept.build, { species: "Giff" })
same(C.normalizeCharacter({ id: "a", name: "A", equipment: [1, 2] }).equipment, null)
same(C.normalizeCharacter({ id: "a", name: "A", build: { notes: "x".repeat(40000) } }).build, null)
same(C.parseStore(C.serializeStore([leveled])), [leveled])
// pending level-ups
const g2 = C.fromSheet({ name: "Brannoc", className: "Fighter", level: 3, milestone: true, rules: "2024" }, "/x/g.pdf", [])
assert.strictEqual(C.rulesOf(g2), "2024"); assert.strictEqual(g2.sheetLevel, 3); assert(!C.needsLevelUp(g2))
const g3 = C.replaceCharacter([g2], g2.id, { level: 4 })[0]
assert(C.needsLevelUp(g3)); assert(!C.needsLevelUp(Object.assign({}, g3, { pdf: "" })))
assert.strictEqual(C.rulesOf(C.normalizeCharacter({ id: "a", name: "A", rules: "1999" })), "2014")
assert.strictEqual(C.normalizeCharacter({ id: "a", name: "A", xp: 900 }).sheetLevel, 3)   // old stores: nothing pending
console.log("models: all tests passed")

// ---- stats, HP and rolls from them
{
  const raw = { abilities: { str: { score: 12, mod: 1 }, dex: { score: 18, mod: 4 } },
    saves: { str: { value: 3, prof: 1 } }, skills: { stealth: { value: 4, prof: 0 }, acrobatics: { value: 6, prof: 1 } },
    weapons: [{ name: "Unarmed Strike", atk: 3, damage: "2 Bludgeoning" }, { name: "<img src=x>", atk: "x", damage: "1d8+3 Slashing" }, { name: "" }],
    initiative: 4, ac: 14, maxHp: 36, speed: "30 ft.\nSwim", spellAtk: null }
  const st = C.normalizeStats(raw)
  assert.strictEqual(st.weapons.length, 2); assert.strictEqual(st.weapons[1].name, "<img src=x>"); assert.strictEqual(st.weapons[1].atk, null)
  assert.strictEqual(st.speed, "30 ft. Swim"); assert.strictEqual(st.spellAtk, null)
  assert.strictEqual(C.skillBonus(st, "acrobatics"), 6); assert.strictEqual(C.skillBonus(st, "athletics"), 1)   // falls back to STR mod
  assert.strictEqual(C.saveBonus(st, "dex"), 4); assert.strictEqual(C.saveBonus(st, "str"), 3)
  assert.strictEqual(C.normalizeStats("nope"), null)

  let hp = C.normalizeHp(null, 36); same(hp, { max: 36, current: 36, temp: 0 })
  hp = C.applyHpInput("t5", hp).hp; same(hp, { max: 36, current: 36, temp: 5 })
  hp = C.applyHpInput("t3", hp).hp; assert.strictEqual(hp.temp, 5)
  hp = C.applyHpInput("8", hp).hp; same(hp, { max: 36, current: 33, temp: 0 })
  hp = C.applyHpInput("-40", hp).hp; assert.strictEqual(hp.current, 0)
  hp = C.applyHpInput("+50", hp).hp; assert.strictEqual(hp.current, 36)
  hp = C.applyHpInput("=20", hp).hp; assert.strictEqual(hp.current, 20)
  hp = C.applyHpInput("max 44", hp).hp; same(hp, { max: 44, current: 20, temp: 0 })
  same(C.longRest({ max: 44, current: 3, temp: 7 }), { max: 44, current: 44, temp: 0 })
  assert(!C.applyHpInput("lots", hp).ok)
  same(C.normalizeHp({ max: 30, current: 99, temp: -3 }, null), { max: 30, current: 30, temp: 0 })
  const stored = C.normalizeCharacter({ id: "g", name: "G", stats: raw, hp: { current: 20, temp: 2 } })
  same(stored.hp, { max: 36, current: 20, temp: 2 }); same(C.parseStore(C.serializeStore([stored])), [stored])

  assert.strictEqual(Dice.checkNotation(4, "normal"), "1d20+4"); assert.strictEqual(Dice.checkNotation(-1, "adv"), "2d20kh1-1")
  assert.strictEqual(Dice.checkNotation(0, "dis"), "2d20kl1")
  assert.strictEqual(Dice.damageNotation("1d8+3 Slashing"), "1d8+3"); assert.strictEqual(Dice.damageNotation("2 Bludgeoning"), "2")
  assert.strictEqual(Dice.damageNotation("2d6 + 1d4 - 1 fire"), "2d6+1d4-1"); assert.strictEqual(Dice.damageNotation("Special"), "")
  assert.strictEqual(Dice.critNotation("1d8+3"), "2d8+3"); assert.strictEqual(Dice.critNotation("2d6+1d4"), "4d6+2d4")
  const scores = Dice.rollAbilityScores(() => 0.999)
  assert.strictEqual(scores.length, 6); assert.strictEqual(scores[0].total, 18); assert.strictEqual(scores[0].mod, 4)
  console.log("stats: all tests passed")
}

// The app's hand-added bonuses, feats and traits survive too.
var extras = { bonuses: { attack: 1 }, traits: ["Firearms Mastery"], profs: [{ type: "language", name: "Giant" }] }
same(C.parseStore(C.serializeStore([C.normalizeCharacter({ id: "x", name: "X", extras: extras })]))[0].extras, extras)
same(C.normalizeCharacter({ id: "y", name: "Y", extras: "nope" }).extras, null)

// The folder travels: a sheet inside it is saved by its place there.
{
  const folder = "/home/a/Documents/CharKeep"
  const moved = C.parseStore(JSON.stringify({ characters: [
    { id: "a", name: "A", pdf: "A.pdf" }, { id: "b", name: "B", pdf: "/elsewhere/B.pdf" }, { id: "c", name: "C", pdf: "../up.pdf" }] }), folder)
  assert.strictEqual(moved[0].pdf, folder + "/A.pdf")
  assert.strictEqual(moved[1].pdf, "/elsewhere/B.pdf")
  assert.strictEqual(moved[2].pdf, "")
  const saved = JSON.parse(C.serializeStore(moved, folder)).characters
  assert.strictEqual(saved[0].pdf, "A.pdf")
  assert.strictEqual(saved[1].pdf, "/elsewhere/B.pdf")
  same(C.parseStore(C.serializeStore(moved, folder), folder), moved)
  console.log("folder: all tests passed")
}

// resources, hit dice and rests (Resources.js), kept as the app keeps them
{
  const R = load("Resources.js")
  const gunslinger = {
    name: "Test", className: "Fighter", sheetLevel: 3, rules: "2014",
    subclass: { name: "Gunslinger" },
    stats: { abilities: { wis: { score: 14, mod: 2 }, con: { score: 12, mod: 1 } } },
    extras: { other: "kept", table: { used: { "Second Wind": 1, Grit: 1 }, hitDiceUsed: 2 } }
  }
  const byName = c => Object.fromEntries(R.list(c).map(r => [r.name, r]))
  let res = byName(gunslinger)
  same(Object.keys(res), ["Second Wind", "Action Surge", "Grit"])
  same([res["Second Wind"].left, res["Second Wind"].max, res["Second Wind"].recharge], [0, 1, "short"])
  same([res.Grit.max, res.Grit.left], [2, 1])                       // Wisdom +2
  same(R.hitDice(gunslinger), { die: 10, total: 3, used: 2, left: 1, text: "3d10" })

  // Using one, and nothing past the maximum.
  const after = Object.assign({}, gunslinger, { extras: R.use(gunslinger, "Action Surge", 1) })
  assert.strictEqual(byName(after)["Action Surge"].left, 0)
  assert.strictEqual(R.use(after, "Action Surge", 1), null)
  assert.strictEqual(after.extras.other, "kept")
  assert.strictEqual(gunslinger.extras.table.used["Action Surge"], undefined)  // the original is untouched

  // A short rest brings back short-rest ones; hit dice wait for a long rest.
  let rest = R.rest(after, false)
  same(rest.back, ["Second Wind", "Action Surge", "Grit"])
  same(rest.extras.table.used, {})
  assert.strictEqual(rest.extras.table.hitDiceUsed, 2)
  // A 2014 long rest brings back half the hit dice, at least one.
  rest = R.rest(gunslinger, true)
  assert.strictEqual(rest.extras.table.hitDiceUsed, 1)
  rest = R.rest(Object.assign({}, gunslinger, { rules: "2024" }), true)
  assert.strictEqual(rest.extras.table.hitDiceUsed, undefined)

  // 2024's Second Wind: one back on a short rest.
  const fighter24 = { className: "Fighter", sheetLevel: 4, rules: "2024", extras: { table: { used: { "Second Wind": 3 } } } }
  same([byName(fighter24)["Second Wind"].max, byName(fighter24)["Second Wind"].recharge], [3, "shortOne"])
  assert.strictEqual(R.rest(fighter24, false).extras.table.used["Second Wind"], 2)

  // Spending a hit die rolls it with Constitution.
  const spend = R.spendHitDie(gunslinger)
  same([spend.notation, spend.extras.table.hitDiceUsed], ["1d10+1", 3])
  assert.strictEqual(R.spendHitDie(Object.assign({}, gunslinger, { extras: { table: { hitDiceUsed: 3 } } })), null)

  // Built scores come first, as in the app; added resources, known or not.
  const bard = { className: "Bard", sheetLevel: 5, build: { abilities: { cha: 16 } },
                 extras: { table: { custom: [{ name: "Grit" }, { name: "Luck", max: 3, recharge: "long" }, { name: "<b>x</b>", max: 500 }] } } }
  res = byName(bard)
  same([res["Bardic Inspiration"].max, res["Bardic Inspiration"].recharge], [3, "short"])   // short from level 5
  same([res.Grit.max, res.Grit.custom, res.Luck.max, res["<b>x</b>"].max], [1, true, 3, 99])
  same(R.list({ className: "Commoner", sheetLevel: 1 }).length, 0)
  same(R.list(null), [])
}
console.log("resources ok")

// the app's numbers (extras.app) win while they're for the character's level
{
  const sheet = C.normalizeStats({ weapons: [{ name: "Unarmed Strike", atk: 4, damage: "1+2 bludgeoning" }], ac: 14, maxHp: 28 })
  const app = { level: 3, ac: 15, initiative: 4, weapons: [{ name: "Pistol", atk: 6, damage: "1d10+4 piercing" },
                { name: "<img src=x>".repeat(10), atk: "9; rm", damage: "x" }] }
  const c = { sheetLevel: 3, level: 3, stats: sheet, extras: { app: app } }
  const st = C.statsOf(c)
  same([st.ac, st.weapons[0].name, st.weapons[0].atk, st.maxHp], [15, "Pistol", 6, 28])
  assert(st.weapons[1].name.length <= 40)
  assert.strictEqual(st.weapons[1].atk, null)
  same(C.statsOf(Object.assign({}, c, { sheetLevel: 4 })).weapons[0].name, "Unarmed Strike")   // old numbers: the sheet's
  same(C.statsOf({ sheetLevel: 2, extras: { app: { level: 2, ac: 12 } } }).ac, 12)             // no sheet at all
  assert.strictEqual(C.statsOf({ level: 1 }), null)
  console.log("app numbers ok")
}

// the sheet's features, as sheet.py's traits gives them
{
  const raw = [
    { title: "Fighter <b>Features</b>", features: [
      { name: "Second\u0000Wind", source: "PHB 91", uses: ["2 / Long Rest", 5, ""], text: "One.\n\nTwo.\u0007", options: [] },
      { name: "Trick Shots", source: "CR", uses: "nope", text: null,
        options: [{ name: "Deadeye", uses: ["Special"], text: "x".repeat(5000) }] }] },
    { title: "Empty", features: [] },
    "junk"
  ]
  const t = C.normalizeTraits(raw)
  same(t.length, 1)
  same([t[0].title, t[0].features[0].name, t[0].features[0].uses], ["Fighter <b>Features</b>", "Second Wind", ["2 / Long Rest", "5"]])
  same(t[0].features[0].text, "One.\n\nTwo.")
  same([t[0].features[1].uses, t[0].features[1].text, t[0].features[1].options[0].text.length], [[], "", 4000])
  same(C.normalizeTraits(null), [])
  console.log("features ok")
}

// the app's own features and hidden ones (extras.traits, extras.hiddenFeatures)
{
  const c = { extras: {
    traits: ["Old trait", { name: "Lucky Coin", uses: "1 / Long Rest", text: "Reroll.\n\nOnce." }, { name: "" }, 42, null],
    hiddenFeatures: ["Tactical Mind", { x: 1 }] } }
  const own = C.ownFeatures(c)
  same(own.features.map(f => f.name), ["Old trait", "Lucky Coin", "42"])
  same([own.features[1].uses, own.features[1].text], [["1 / Long Rest"], "Reroll.\n\nOnce."])
  same(own.hidden[0], "Tactical Mind")
  same(C.ownFeatures({}).features, [])
  same(C.builtFeatures({ build: { features: ["Human: Skillful", "", 7] } }).map(f => f.name), ["Human: Skillful", "7"])
  same(C.builtFeatures(null), [])
  console.log("own features ok")
}

// spell slots (Resources.js), as the app's spells.cpp has them
{
  const R = load("Resources.js")
  const maxes = c => R.spellSlots(c).slots.map(s => s.max)
  same(maxes({ className: "Wizard", sheetLevel: 5 }), [4, 3, 2])
  same(maxes({ className: "Cleric", sheetLevel: 20 }), [4, 3, 3, 3, 3, 2, 2, 1, 1])
  same(maxes({ className: "Paladin", sheetLevel: 1 }), [])
  same(maxes({ className: "Paladin", sheetLevel: 1, rules: "2024" }), [2])
  same(maxes({ className: "Artificer", sheetLevel: 3 }), [3])
  same(maxes({ className: "Fighter", sheetLevel: 7, subclass: { name: "Eldritch Knight" } }), [4, 2])
  same(maxes({ className: "Fighter", sheetLevel: 7 }), [])
  // The sheet's own counts win, a multiclass character's among them.
  same(R.spellSlots({ className: "Fighter", sheetLevel: 7 }, [4, 2, 0, 0, 0, 0, 0, 0, 0]).slots.map(s => s.max), [4, 2])
  same(R.spellSlots({ className: "Warlock", sheetLevel: 11 }).pact, { level: 5, max: 3, used: 0, left: 3 })
  assert(R.preparesSpells({ className: "Wizard" }) && !R.preparesSpells({ className: "Sorcerer" }))

  let c = { className: "Wizard", sheetLevel: 3, extras: { keep: 1, table: { used: { "Arcane Recovery": 1 } } } }
  c = Object.assign({}, c, { extras: R.useSlot(c, null, 1) })
  c = Object.assign({}, c, { extras: R.useSlot(c, null, 2, 5) })
  same(c.extras.table.slotsUsed, { "1": 1, "2": 2 })
  assert.strictEqual(R.useSlot(c, null, 2), null)          // none left
  assert.strictEqual(R.useSlot(c, null, 3), null)          // no such slot
  assert.strictEqual(c.extras.keep, 1)
  same(R.spellSlots(c).slots[1], { level: 2, max: 2, used: 2, left: 0 })
  const back = Object.assign({}, c, { extras: R.useSlot(c, null, 1, -1) })
  same(back.extras.table.slotsUsed, { "2": 2 })
  // A short rest keeps them; a long rest brings them back.
  let r = R.rest(c, false)
  same(r.extras.table.slotsUsed, { "1": 1, "2": 2 }); assert(!r.slots)
  r = R.rest(c, true)
  assert(!("slotsUsed" in r.extras.table) && r.slots)
  // A warlock's pact slots come back on a short rest.
  let w = { className: "Warlock", sheetLevel: 5, extras: {} }
  w = Object.assign({}, w, { extras: R.useSlot(w, null, -1) })
  assert.strictEqual(w.extras.table.pactUsed, 1)
  r = R.rest(w, false)
  assert(!("pactUsed" in r.extras.table) && r.slots)
  console.log("spell slots ok")
}

// the spells a character has, and which are prepared (Characters.js)
{
  const book = C.normalizeSpellbook({ spells: [
    { name: "Sacred Flame", level: 0, prepared: "O" },
    { name: "Faerie Fire", level: 1, prepared: "P", "class": "Cleric (Always Prepared)" },
    { name: "Bless", level: 1, prepared: "P", notes: "1/LR" },
    { name: "Detect Magic [R]", level: 1, prepared: "O" },
    { name: "<b>x</b>", level: 12 }, { name: "", level: 1 }, null ],
    casting: [{ "class": "Cleric", ability: "WIS", dc: "14", attack: "+6" }], slots: [4, "2", -3, 99] })
  same(book.spells.map(s => s.name), ["Sacred Flame", "Faerie Fire", "Bless", "Detect Magic [R]"])
  same(book.slots, [4, 2, 0, 9, 0, 0, 0, 0, 0])
  same(C.normalizeSpellbook(null), { spells: [], casting: [], slots: null })
  const cleric = { pdf: "c.pdf", extras: { spellbook: { own: [{ name: "Shield", level: 1 }] } } }
  const all = C.spellsOf(cleric, book, {})
  same(all.map(s => s.name), ["Sacred Flame", "Faerie Fire", "Bless", "Detect Magic [R]", "Shield"])
  assert(all[4].own)
  // The sheet's P, until the app's choice; always-prepared ones aren't listed.
  same(C.preparedNames(cleric, all), ["bless"])
  same(C.preparedNames({ extras: { spellbook: { prepared: ["Detect Magic [R]"] } } }, all), ["detect magic [r]"])
  assert(C.isRitual(all[3]) && !C.isRitual(all[2]) && C.alwaysPrepared(all[1]))
  assert.strictEqual(C.spellKey("Detect Magic [R]"), "detect magic")
  // A character made in the app: the builder's spells, then names, whose
  // level comes from their wiki page.
  const built = { pdf: "", build: { spells: [{ name: "Armor of Agathys", level: 1 }] }, spells: ["Hex", "Eldritch Blast", "hex"] }
  const texts = { hex: { kind: "1st-level enchantment" }, "eldritch blast": { kind: "Evocation cantrip" } }
  same(C.spellsOf(built, null, texts).map(s => [s.name, s.level]), [["Armor of Agathys", 1], ["Hex", 1], ["Eldritch Blast", 0]])
  same(C.spellsOf(built, null, {}).map(s => s.level), [1, -1, -1])
  const t = C.normalizeSpellText({ kind: "1st-level", text: "a\u0000b\n\n\n\nc", junk: 1 })
  same([t.kind, t.text], ["1st-level", "a b\n\nc"])
  console.log("spells ok")
}

// death saves, conditions and exhaustion (Resources.js), as the app keeps them
{
  const R = load("Resources.js")
  let c = { className: "Fighter", sheetLevel: 3, rules: "2024", hp: { max: 20, current: 0, temp: 0 }, extras: { keep: 1 } }
  assert(R.deathSaves(c).down)
  assert.strictEqual(R.deathSave({ hp: { max: 20, current: 4 } }, 15), null)        // not down
  let r = R.deathSave(c, 12)
  same([r.outcome, r.success, r.fail, r.hp], ["success", 1, 0, null])
  c = Object.assign({}, c, { extras: r.extras })
  r = R.deathSave(c, 1)
  same([r.outcome, r.fail], ["two", 2])
  c = Object.assign({}, c, { extras: r.extras })
  // Damage while down is a failure; a third is death, and no more saves.
  const hurt = R.afterHp(c, { max: 20, current: 0, temp: 0 }, null, true)
  same(hurt.table.deathSaves, { success: 1, fail: 3 })
  assert(R.deathSaves(Object.assign({}, c, { extras: hurt })).dead)
  assert.strictEqual(R.deathSave(Object.assign({}, c, { extras: hurt }), 15), null)
  // Healing ends them; setting to 0 without damage doesn't fail one.
  assert(!("deathSaves" in R.afterHp(c, { max: 20, current: 3, temp: 0 }, null, false).table))
  assert.strictEqual(R.afterHp({ hp: { max: 20, current: 5 }, extras: {} }, { max: 20, current: 0, temp: 0 }, null, true), null)
  // A 20: back with 1 hit point.
  r = R.deathSave(c, 20)
  same([r.outcome, r.hp.current], ["revived", 1])
  assert(!("deathSaves" in r.extras.table) && r.extras.keep === 1)
  same(R.markDeathSave(c, false, -1).table.deathSaves, { success: 1, fail: 1 })

  // Conditions: only the rules' names, case as the rules write them.
  let e = R.toggleCondition(c, "poisoned")
  c = Object.assign({}, c, { extras: e })
  assert.strictEqual(R.toggleCondition(c, "Sleepy"), null)
  c = Object.assign({}, c, { extras: R.toggleCondition(c, "PRONE") })
  same(R.conditionsOf(c), ["Poisoned", "Prone"])
  c = Object.assign({}, c, { extras: R.toggleCondition(c, "Poisoned") })
  same(c.extras.table.conditions, ["Prone"])
  assert(/Speed 0/.test(R.conditionText("Grappled", c)) && /grappler/.test(R.conditionText("Grappled", c)))
  assert(/Ends if the grappler/.test(R.conditionText("Grappled", { rules: "2014" })))
  c = Object.assign({}, c, { extras: R.setExhaustion(c, 9) })
  assert.strictEqual(R.exhaustionOf(c), 6)
  same(R.exhaustionText({ rules: "2014", extras: { table: { exhaustion: 2 } } }), "Disadvantage on ability checks · Speed halved")
  // A long rest: a level of exhaustion off, the saves over, conditions kept.
  r = R.rest(c, true)
  same([r.extras.table.exhaustion, r.exhaustion, "deathSaves" in r.extras.table, r.extras.table.conditions], [5, true, false, ["Prone"]])
  assert(!R.rest(Object.assign({}, c, { extras: R.setExhaustion(c, 0) }), true).exhaustion)
  console.log("death saves and conditions ok")
}

// several classes (Resources.js), as the app keeps them in build.classes
{
  const R = load("Resources.js")
  const c = { className: "Fighter", sheetLevel: 5, level: 5, rules: "2014", subclass: { name: "Eldritch Knight" },
              build: { classes: [{ name: "Fighter", level: 3 }, { name: "Wizard", level: 2 }, { name: "Wizard", level: 9 }] },
              extras: { table: { hitDiceUsed: 1 } } }
  assert(R.multiclassed(c))
  same(R.classText(c), "Fighter 3 / Wizard 2")
  // A level-up here raised only the total: the first class takes it.
  same(R.classText(Object.assign({}, c, { sheetLevel: 6 })), "Fighter 4 / Wizard 2")
  same(R.hitDice(c), { die: 10, total: 5, used: 1, left: 4, text: "3d10 + 2d6" })
  same(R.hitDice(Object.assign({}, c, { extras: { table: { hitDiceUsed: 3 } } })).die, 6)
  // Caster level 1 + 2 = 3: four 1st-level slots and two 2nd.
  same(R.spellSlots(c).slots.map(s => s.max), [4, 2])
  const names = R.list(c).map(r => r.name)
  assert(names.includes("Second Wind") && names.includes("Action Surge"))
  // Paladin 2 / Sorcerer 3 / Warlock 2: caster level 4, pact slots apart.
  const p = { className: "Paladin", sheetLevel: 7, rules: "2024",
              build: { classes: [{ name: "Paladin", level: 2 }, { name: "Sorcerer", level: 3 }, { name: "Warlock", level: 2 }] } }
  same(R.spellSlots(p).slots.map(s => s.max), [4, 3])
  same([R.spellSlots(p).pact.max, R.spellSlots(p).pact.level], [2, 1])
  assert(R.preparesSpells(p))
  // One class is a list of one.
  same(R.classesOf({ className: "Rogue", sheetLevel: 4 }).length, 1)
  assert(!R.multiclassed({ className: "Rogue", sheetLevel: 4, build: { classes: [{ name: "Rogue", level: 4 }] } }))
  console.log("several classes ok")
}

// spells of several classes: own spells keep their class, and the app's
// numbers carry each casting class's
{
  const C = load("Characters.js")
  const c = { name: "M", className: "Wizard", sheetLevel: 3,
              build: { classes: [{ name: "Wizard", level: 2 }, { name: "Sorcerer", level: 1 }] },
              extras: { spellbook: { own: [{ name: "Chromatic Orb", level: 1, "class": "Sorcerer" }] },
                        app: { level: 3, castings: [{ "class": "Wizard", dc: 12, attack: 4 }, { "class": "Sorcerer", dc: 9, attack: 1 }, { "class": "<b>x</b>", dc: "no" }] } } }
  const own = C.spellsOf(c, null, {}).find(s => s.name === "Chromatic Orb")
  same(own["class"], "Sorcerer")
  const stats = C.statsOf(c)
  same(stats.castings, [{ "class": "Wizard", dc: 12, attack: 4 }, { "class": "Sorcerer", dc: 9, attack: 1 }])
  console.log("spells of several classes ok")
}

// an id from a hand-edited list can't pose as an option
{
  const C = load("Characters.js")
  same(C.normalizeCharacter({ id: "--help", name: "X" }), null)
  same(C.normalizeCharacter({ id: "-x", name: "X" }), null)
  same(C.normalizeCharacter({ id: "x-2", name: "X" }).id, "x-2")
  console.log("ids ok")
}

// saving after the app saved: each side's changes stay
{
  const C = load("Characters.js")
  const a = { id: "a", name: "A", xp: 0 }, b = { id: "b", name: "B", xp: 0 }, d = { id: "d", name: "D", xp: 0 }
  const base = [a, b, d]
  // The panel gives A XP and adds E; meanwhile the app levelled B, removed
  // D and added F.
  const ours = [Object.assign({}, a, { xp: 300 }), b, d, { id: "e", name: "E", xp: 0 }]
  const theirs = [a, Object.assign({}, b, { xp: 900 }), { id: "f", name: "F", xp: 0 }]
  same(C.mergeStore(base, ours, theirs).map(c => c.id + ":" + c.xp), ["a:300", "b:900", "f:0", "e:0"])
  // The panel removed B, which the app changed meanwhile: B stays, as the app has it.
  same(C.mergeStore(base, [a, d], theirs).map(c => c.id + ":" + c.xp), ["a:0", "b:900", "f:0"])
  // The panel changed D, which the app removed meanwhile: D stays, as the panel has it.
  same(C.mergeStore(base, [a, b, Object.assign({}, d, { xp: 5 })], [a, b]).map(c => c.id + ":" + c.xp), ["a:0", "b:0", "d:5"])
  console.log("merging saves ok")
}

// pictures: only the app's own files for that character, under the folder
{
  const pic = { token: "pictures/gunnar-token-1797427724101.png", full: "pictures/gunnar-full-1797427577302.jpg" }
  let p = C.picturesOf({ id: "gunnar", build: { picture: pic } }, "/home/a b/Documents/CharKeep")
  assert.strictEqual(p.token, "file:///home/a%20b/Documents/CharKeep/pictures/gunnar-token-1797427724101.png")
  assert.strictEqual(p.full, "file:///home/a%20b/Documents/CharKeep/pictures/gunnar-full-1797427577302.jpg")
  assert.strictEqual(p.portrait, "")
  p = C.picturesOf({ id: "mira", build: { picture: pic } }, "/d")
  assert.strictEqual(p.token, ""); assert.strictEqual(p.full, "")
  for (const bad of ["../gunnar-token-1.png", "/etc/gunnar-token-1.png", "pictures/../gunnar-token-1.png",
                     "pictures/gunnar-token-1.svg", "pictures/gunnar-full-1.png", "pictures/gunnar-token-1.png?x", "https://x/pictures/gunnar-token-1.png"])
    assert.strictEqual(C.picturesOf({ id: "gunnar", build: { picture: { token: bad } } }, "/d").token, "", bad)
  same(C.picturesOf({ id: "gunnar" }, "/d"), { token: "", full: "", portrait: "" })
  same(C.picturesOf(null, "/d"), { token: "", full: "", portrait: "" })
  assert.strictEqual(C.picturesOf({ id: "gunnar", build: { picture: pic } }, "").token, "")
  // the build survives parsing, so the pictures reach the panel
  const parsed = C.parseStore(JSON.stringify({ version: 1, characters: [{ id: "gunnar", name: "Gunnar", className: "Fighter", sheetLevel: 3, build: { picture: pic } }] }), "/d")
  assert.strictEqual(C.picturesOf(parsed[0], "/d").token, "file:///d/pictures/gunnar-token-1797427724101.png")
}


// the plugin's settings
{
  const d = C.readSettings(undefined)
  same([d.button, d.openOn, d.flash, d.folder], ["die", "last", true, ""])
  const s = C.readSettings({ button: "portrait", openOn: "sheet", flash: false, folder: "/home/a/OneDrive/CharKeep/" })
  same([s.button, s.openOn, s.flash, s.folder], ["portrait", "sheet", false, "/home/a/OneDrive/CharKeep"])
  const odd = C.readSettings({ button: "<b>", openOn: "spellbook", flash: "false", folder: "relative/path" })
  same([odd.button, odd.openOn, odd.flash, odd.folder], ["die", "last", false, ""])
  for (const bad of ["/home/a/../etc", "/a/..", "/a\nb".replace("\\n", "\n"), "~/x", ""]) assert.strictEqual(C.cleanFolder(bad), "", bad)

  // The app's settings file, as Qt writes it.
  const ini = '[General]\nfolder=/not/this\n\n[data]\nfolder="/home/x/OneDrive/Bj\u00f8rn \u00c6r\u00f8, \\"Zo\u00eb\\"; 100% ok\\\\here"\nsample=true\n\n[ui]\nmouseMode=true\n'
  const app = C.parseAppSettings(ini)
  assert.strictEqual(app.folder, '/home/x/OneDrive/Bj\u00f8rn \u00c6r\u00f8, "Zo\u00eb"; 100% ok\\here')
  assert.strictEqual(app.sample, true)
  same(C.parseAppSettings("[data]\nfolder=/plain/CharKeep\n"), { folder: "/plain/CharKeep", sample: false })
  same(C.parseAppSettings("[data]\nfolder=/old\\x00f8\n").folder, "/old\u00f8")
  same(C.parseAppSettings(""), { folder: "", sample: false })
  same(C.parseAppSettings("[data]\nfolder=../../etc\n").folder, "")

  // Where the characters are.
  const docs = "/home/a/Documents/CharKeep", home = "/home/a/.local/share"
  assert.strictEqual(C.dataFolderFor(d, { folder: "", sample: false }, docs, home), docs)
  assert.strictEqual(C.dataFolderFor(d, { folder: "/home/a/OneDrive/CharKeep", sample: false }, docs, home), "/home/a/OneDrive/CharKeep")
  assert.strictEqual(C.dataFolderFor(d, { folder: "/home/a/OneDrive/CharKeep", sample: true }, docs, home), home + "/charkeep/sample")
  assert.strictEqual(C.dataFolderFor({ folder: "/mnt/table" }, { folder: "/x", sample: true }, docs, home), "/mnt/table")

  // What the bar button shows.
  const hollis = { id: "hollis", hp: { current: 30, max: 36, temp: 0 },
                   build: { picture: { token: "pictures/hollis-token-1797430776407.png" } } }
  same(C.buttonFace("die", hollis, docs), { kind: "die" })
  same(C.buttonFace("portrait", hollis, docs), { kind: "portrait", url: "file://" + docs + "/pictures/hollis-token-1797430776407.png" })
  same(C.buttonFace("hp", hollis, docs), { kind: "hp", text: "30/36", low: false })
  same(C.buttonFace("hp", { hp: { current: 9, max: 36, temp: 5 } }, docs), { kind: "hp", text: "9+5/36", low: true })
  same(C.buttonFace("portrait", { id: "mira", hp: { current: 1, max: 1 } }, docs), { kind: "die" })   // no picture
  same(C.buttonFace("hp", { hp: { current: 0, max: 0 } }, docs), { kind: "die" })                     // hit points unknown
  same(C.buttonFace("hp", null, docs), { kind: "die" })
  same(C.buttonFace("hp", { hp: { max: 20 } }, docs), { kind: "hp", text: "0/20", low: true })      // no current yet
  same(C.buttonFace("hp", { hp: { current: "7", max: "20", temp: "x" } }, docs), { kind: "hp", text: "7/20", low: false })
  // Another folder waits for sheet writes; the first is taken at once.
  assert.strictEqual(C.mayChangeFolder("", "/a", true), true)
  assert.strictEqual(C.mayChangeFolder("/a", "/b", true), false)
  assert.strictEqual(C.mayChangeFolder("/a", "/b", false), true)
  assert.strictEqual(C.mayChangeFolder("/a", "/a", false), false)
  console.log("settings ok")
}

// weapon mastery
{
  same(C.splitMastery("Rapier (Vex)"), { name: "Rapier", mastery: "Vex" })
  same(C.splitMastery("Hand Crossbow (Extra)"), { name: "Hand Crossbow (Extra)", mastery: "" })
  assert.strictEqual(C.masteryName("TOPPLE"), "Topple")
  assert.strictEqual(C.masteryName("<b>"), "")
  const st = C.normalizeStats({ weapons: [
      { name: "Shotgun", atk: 5, damage: "2d8+3 piercing", mastery: "Push", mod: 3 },
      { name: "Rapier (Vex)", atk: 5, damage: "1d8+3" },
      { name: "Automatic Rifle", atk: 5, damage: "2d8+3" },
      { name: "Club", atk: 2, damage: "1d4", mastery: "<img>" }],
    masteries: [{ weapon: "automatic rifle", mastery: "slow" }] })
  same(st.weapons.map(w => [w.name, w.mastery]), [["Shotgun", "Push"], ["Rapier", "Vex"], ["Automatic Rifle", "Slow"], ["Club", ""]])
  assert.strictEqual(st.weapons[0].mod, 3)
  same([C.attackMode("normal", true), C.attackMode("dis", true), C.attackMode("adv", true), C.attackMode("dis", false)],
       ["adv", "normal", "adv", "dis"])
  assert(Object.keys(C.MASTERIES).length === 8)
  console.log("mastery ok")
}

// Guns: what a weapon fires and how often (Characters.js), and the shots,
// misfires and ammunition the table counts (Resources.js).
{
  const C = load("Characters.js"), R = load("Resources.js")
  const use = (name, notes, raw) => C.weaponUse(name, notes, raw)
  same(use("Semiautomatic Pistol", "Vex · Ammunition (50/150), Reload (15 shots), Firearm"),
       { shots: 15, burst: false, misfire: 0, ammo: "bullets" })
  same(use("Automatic Rifle", "Ammunition (80/240), Burst Fire, Reload (30 shots), Two-Handed"),
       { shots: 30, burst: true, misfire: 0, ammo: "bullets" })
  same(use("Pepperbox", "Ammunition (80/320), Reload 6, Misfire 2, Firearm"), { shots: 6, burst: false, misfire: 2, ammo: "bullets" })
  same(use("Pistol", "Ammunition (30/90), Loading, Firearm"), { shots: 0, burst: false, misfire: 0, ammo: "bullets" })
  same(use("Longbow", "Ammunition (150/600), Heavy, Two-Handed"), { shots: 0, burst: false, misfire: 0, ammo: "arrows" })
  same(use("Light Crossbow", "Ammunition, Loading"), { shots: 0, burst: false, misfire: 0, ammo: "bolts" })
  same(use("Laser Rifle", "Reload (30 shots)"), { shots: 30, burst: false, misfire: 0, ammo: "cells" })
  same(use("Longsword", "Versatile (1d10)"), { shots: 0, burst: false, misfire: 0, ammo: "" })
  same(use("Hand Cannon", "", { shots: 4, misfire: 1, burst: false, ammo: "bullets" }), { shots: 4, burst: false, misfire: 1, ammo: "bullets" })
  same(use("x", "Reload (9999 shots)", { shots: -3, ammo: "<b>" }).shots, 100)
  assert.strictEqual(use("x", "", { ammo: "<b>" }).ammo, "")
  // Through the stats as the app hands them over.
  const st = C.normalizeStats({ weapons: [{ name: "Shotgun", atk: 5, damage: "2d8+3", notes: "Push · Ammunition, Reload (2 shots)" }] })
  same([st.weapons[0].shots, st.weapons[0].ammo], [2, "bullets"])

  const shotgun = { name: "Shotgun", shots: 2, burst: false, misfire: 0, ammo: "bullets" }
  const rifle = { name: "Automatic Rifle", shots: 30, burst: true, misfire: 0, ammo: "bullets" }
  const bow = { name: "Longbow", shots: 0, burst: false, misfire: 0, ammo: "arrows" }
  const pepper = { name: "Pepperbox", shots: 6, burst: false, misfire: 2, ammo: "bullets" }
  let c = { equipment: {}, extras: {} }
  const apply = (extras) => { assert(extras, "a change"); c = Object.assign({}, c, { extras: extras }) }

  // A loaded gun fires its shots, then must be reloaded.
  assert.strictEqual(R.shotsLeft(c, shotgun), 2)
  apply(R.fire(c, shotgun, 1)); apply(R.fire(c, shotgun, 1))
  assert.strictEqual(R.shotsLeft(c, shotgun), 0)
  assert.strictEqual(R.canFire(c, shotgun, 1), "empty")
  assert.strictEqual(R.fire(c, shotgun, 1), null)
  apply(R.reload(c, shotgun))
  assert.strictEqual(R.shotsLeft(c, shotgun), 2)
  assert.strictEqual(R.reload(c, shotgun), null)          // already full
  // Burst fire takes ten.
  apply(R.fire(c, rifle, 10))
  assert.strictEqual(R.shotsLeft(c, rifle), 20)
  // Without counting, a bow never runs out, and firing it changes nothing.
  assert.strictEqual(R.canFire(c, bow, 1), "")
  assert.strictEqual(R.fire(c, bow, 1), null)
  // Counting: the bow spends arrows; a reload takes from the bullets.
  c = Object.assign({}, c, { equipment: { countAmmo: true } })
  assert.strictEqual(R.canFire(c, bow, 1), "out")
  apply(R.setAmmo(c, "arrows", 2))
  apply(R.fire(c, bow, 1))
  assert.strictEqual(R.ammoOf(c, "arrows"), 1)
  apply(R.fire(c, shotgun, 2))
  apply(R.setAmmo(c, "bullets", 1))
  apply(R.reload(c, shotgun))
  same([R.shotsLeft(c, shotgun), R.ammoOf(c, "bullets")], [1, 0])   // only one bullet to load
  assert.strictEqual(R.reload(c, shotgun), null)                      // and none left
  // A misfire stops the gun until it's repaired.
  assert(R.misfires(pepper, 2) && R.misfires(pepper, 1) && !R.misfires(pepper, 3) && !R.misfires(shotgun, 1))
  apply(R.setMisfired(c, pepper, true))
  assert.strictEqual(R.canFire(c, pepper, 1), "misfired")
  apply(R.setMisfired(c, pepper, false))
  assert.strictEqual(R.canFire(c, pepper, 1), "")
  // What other characters' tables hold is not touched, nor is what's odd.
  assert.strictEqual(R.shotsLeft({ extras: { table: { shots: { Shotgun: "x" } } } }, shotgun), 2)
  assert.strictEqual(R.shotsLeft({ extras: { table: { shots: { Shotgun: 99 } } } }, shotgun), 2)
  // Names an object already has are no keys; old records make way.
  const proto = { name: "__proto__", shots: 2, burst: false, misfire: 1, ammo: "bullets" }
  const ctor = { name: "constructor", shots: 2, burst: false, misfire: 1, ammo: "bullets" }
  let d = { equipment: {}, extras: {} }
  assert.strictEqual(R.fire(d, proto, 1), null)
  assert.strictEqual(R.shotsLeft(d, ctor), 2)
  assert.strictEqual(R.misfired(d, ctor), false)
  assert.strictEqual(R.setMisfired(d, proto, true).table.misfired, undefined)
  for (let i = 0; i < 40; i++) {
    d = Object.assign({}, d, { extras: R.fire(d, { name: "Gun " + i, shots: 6, burst: false, misfire: 0, ammo: "" }, 1) })
  }
  const kept = Object.keys(d.extras.table.shots)
  assert.strictEqual(kept.length, 24)
  assert.strictEqual(kept[23], "Gun 39")
  assert.strictEqual(kept[0], "Gun 16")
  console.log("guns ok")
}
