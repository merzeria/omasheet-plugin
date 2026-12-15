.pragma library

// Class resources (Second Wind, Rage, Grit), hit dice and rests, as the
// Omasheet app keeps them. What's used lives in a character's
// extras.table, shared with the app:
//   used         {"Second Wind": 1}
//   custom       [{"name": "Luck", "max": 3, "recharge": "long"}, {"name": "Grit"}]
//   hitDiceUsed  2
// recharge: "short" (all back on a short rest), "shortOne" (one back on a
// short rest, all on a long rest), or "long".

// BEGIN rules: generated from the Omasheet app's rules.json by its
// bin/sync-plugin. Change them there.
var HIT_DIE = {"artificer": 8, "barbarian": 12, "bard": 8, "cleric": 8, "druid": 8, "fighter": 10, "monk": 8, "paladin": 10, "ranger": 10, "rogue": 8, "sorcerer": 6, "warlock": 8, "wizard": 6}
var RULES = [
  {"name": "Second Wind", "rules": "2014", "recharge": "short", "class": "fighter", "uses": [[1, 1]]},
  {"name": "Second Wind", "rules": "2024", "recharge": "shortOne", "class": "fighter", "uses": [[1, 2], [4, 3], [10, 4]]},
  {"name": "Action Surge", "rules": "both", "recharge": "short", "class": "fighter", "uses": [[2, 1], [17, 2]]},
  {"name": "Indomitable", "rules": "both", "recharge": "long", "class": "fighter", "uses": [[9, 1], [13, 2], [17, 3]]},
  {"name": "Rage", "rules": "2014", "recharge": "long", "class": "barbarian", "uses": [[1, 2], [3, 3], [6, 4], [12, 5], [17, 6], [20, 0]]},
  {"name": "Rage", "rules": "2024", "recharge": "shortOne", "class": "barbarian", "uses": [[1, 2], [3, 3], [6, 4], [12, 5], [17, 6]]},
  {"name": "Bardic Inspiration", "rules": "both", "recharge": "long", "class": "bard", "ability": "cha", "shortFrom": 5},
  {"name": "Channel Divinity", "rules": "2014", "recharge": "short", "class": "cleric", "uses": [[2, 1], [6, 2], [18, 3]]},
  {"name": "Channel Divinity", "rules": "2024", "recharge": "shortOne", "class": "cleric", "uses": [[2, 2], [6, 3], [18, 4]]},
  {"name": "Wild Shape", "rules": "2014", "recharge": "short", "class": "druid", "uses": [[2, 2]]},
  {"name": "Wild Shape", "rules": "2024", "recharge": "shortOne", "class": "druid", "uses": [[2, 2], [6, 3], [17, 4]]},
  {"name": "Ki", "rules": "2014", "recharge": "short", "class": "monk", "times": 1, "from": 2},
  {"name": "Focus Points", "rules": "2024", "recharge": "short", "class": "monk", "times": 1, "from": 2},
  {"name": "Lay on Hands", "rules": "both", "recharge": "long", "class": "paladin", "times": 5},
  {"name": "Divine Sense", "rules": "2014", "recharge": "long", "class": "paladin", "ability": "cha", "plus": 1},
  {"name": "Channel Divinity", "rules": "2014", "recharge": "short", "class": "paladin", "uses": [[3, 1]]},
  {"name": "Channel Divinity", "rules": "2024", "recharge": "shortOne", "class": "paladin", "uses": [[3, 2], [11, 3]]},
  {"name": "Favored Enemy", "rules": "2024", "recharge": "long", "class": "ranger", "uses": [[1, 2], [5, 3], [9, 4], [13, 5], [17, 6]]},
  {"name": "Sorcery Points", "rules": "both", "recharge": "long", "class": "sorcerer", "times": 1, "from": 2},
  {"name": "Innate Sorcery", "rules": "2024", "recharge": "long", "class": "sorcerer", "uses": [[1, 2]]},
  {"name": "Arcane Recovery", "rules": "both", "recharge": "long", "class": "wizard", "uses": [[1, 1]]},
  {"name": "Flash of Genius", "rules": "both", "recharge": "long", "class": "artificer", "ability": "int", "from": 7},
  {"name": "Grit", "rules": "both", "recharge": "short", "subclass": "Gunslinger", "ability": "wis"},
  {"name": "Superiority Dice", "rules": "both", "recharge": "short", "subclass": "Battle Master", "uses": [[3, 4], [7, 5], [15, 6]]}
]
// END rules

var CLASS_WORDS = ["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger",
                   "rogue", "sorcerer", "warlock", "wizard", "artificer"]

// The class a "Fighter 3" or "Gunslinger Fighter" is.
function classKey(className) {
  var text = String(className || "").toLowerCase()
  for (var i = 0; i < CLASS_WORDS.length; i++)
    if (new RegExp("\\b" + CLASS_WORDS[i] + "\\b").test(text)) return CLASS_WORDS[i]
  return ""
}

function rulesOf(c) { return c && c.rules === "2024" ? "2024" : "2014" }

function levelOf(c) {
  var n = Number(c && (c.sheetLevel || c.level)) || 1
  return Math.max(1, Math.min(20, Math.floor(n)))
}

// As the app works it out: a score it built first, then the sheet's.
function modOf(c, ability) {
  var built = c && c.build && c.build.abilities && c.build.abilities[ability]
  if (typeof built === "number") return Math.floor((Math.max(1, Math.min(30, built)) - 10) / 2)
  var a = c && c.stats && c.stats.abilities && c.stats.abilities[ability]
  if (!a) return 0
  if (typeof a.mod === "number") return a.mod
  return typeof a.score === "number" ? Math.floor((a.score - 10) / 2) : 0
}

function tableOf(c) {
  var t = c && c.extras && c.extras.table
  return t && typeof t === "object" && !Array.isArray(t) ? t : {}
}

function same(a, b) { return String(a).toLowerCase() === String(b).toLowerCase() }

function known(name, rules) {
  var fallback = null
  for (var i = 0; i < RULES.length; i++) {
    var r = RULES[i]
    if (!same(r.name, name)) continue
    if (r.rules === rules) return r
    if (r.rules === "both" || !fallback) fallback = r
  }
  return fallback
}

function maxOf(r, level, c) {
  if (level < (r.from || 1)) return 0
  if (r.uses) {
    var n = 0
    for (var i = 0; i < r.uses.length; i++) if (level >= r.uses[i][0]) n = r.uses[i][1]
    return n
  }
  if (r.ability) return Math.max(1, modOf(c, r.ability) + (r.plus || 0))
  if (r.times) return level * r.times
  return Math.max(0, Math.floor(Number(r.max) || 0))
}

function rechargeOf(r, level) {
  if (r.shortFrom && level >= r.shortFrom) return "short"
  return r.recharge === "short" || r.recharge === "shortOne" ? r.recharge : "long"
}

// The character's resources at their level: the class's, the subclass's,
// and any added in the app.
function list(c) {
  var rules = rulesOf(c), level = levelOf(c), cls = classKey(c && c.className)
  var subclass = c && c.subclass && c.subclass.name ? c.subclass.name : ""
  var table = tableOf(c), used = table.used && typeof table.used === "object" ? table.used : {}
  var out = [], seen = {}
  function add(r, custom) {
    var name = String(r.name || "").slice(0, 40)
    var max = maxOf(r, level, c)
    if (name === "" || max <= 0 || seen[name.toLowerCase()]) return
    seen[name.toLowerCase()] = true
    var spent = Math.max(0, Math.min(max, Math.floor(Number(used[name]) || 0)))
    out.push({ name: name, max: max, used: spent, left: max - spent, recharge: rechargeOf(r, level), custom: custom })
  }
  for (var i = 0; i < RULES.length; i++) {
    var r = RULES[i]
    if (r.rules !== "both" && r.rules !== rules) continue
    if ((r["class"] && r["class"] === cls) || (r.subclass && subclass !== "" && same(r.subclass, subclass))) add(r, false)
  }
  var custom = Array.isArray(table.custom) ? table.custom : []
  for (var j = 0; j < custom.length && j < 20; j++) {
    var own = custom[j] || {}
    var k = known(own.name, rules)
    if (k && own.max === undefined) {
      var rule = Object.assign({}, k)
      delete rule.from
      add(rule, true)
    } else {
      add({ name: own.name, max: Math.max(1, Math.min(99, Math.floor(Number(own.max) || 1))), recharge: own.recharge }, true)
    }
  }
  return out
}

function hitDice(c) {
  var die = HIT_DIE[classKey(c && c.className)] || 0
  var total = levelOf(c)
  var used = Math.max(0, Math.min(total, Math.floor(Number(tableOf(c).hitDiceUsed) || 0)))
  return { die: die, total: total, used: used, left: total - used }
}

// A copy of the character's extras with the table changed.
function withTable(c, change) {
  var extras = Object.assign({}, c && c.extras && typeof c.extras === "object" ? c.extras : {})
  var table = JSON.parse(JSON.stringify(tableOf(c)))
  change(table)
  extras.table = table
  return extras
}

function setUsed(table, name, n) {
  var used = table.used && typeof table.used === "object" ? table.used : {}
  if (n > 0) used[name] = n
  else delete used[name]
  table.used = used
}

// Uses one (or with a negative count gives back one): the new extras, or
// null when there's nothing to use.
function use(c, name, count) {
  var all = list(c)
  for (var i = 0; i < all.length; i++) {
    var r = all[i]
    if (r.name !== name) continue
    var now = Math.max(0, Math.min(r.max, r.used + (count || 1)))
    if (now === r.used) return null
    return withTable(c, function(t) { setUsed(t, name, now) })
  }
  return null
}

// What a rest brings back: {extras, back: [names]}. A long rest also brings
// back hit dice: all in the 2024 rules, half (at least one) in the 2014 ones.
function rest(c, isLong) {
  var all = list(c), back = [], slots = false
  var extras = withTable(c, function(t) {
    // Spell slots: all on a long rest, a warlock's pact slots on a short one too.
    var slotsUsed = t.slotsUsed && typeof t.slotsUsed === "object" && Object.keys(t.slotsUsed).length > 0
    if ((isLong && slotsUsed) || Number(t.pactUsed) > 0) slots = true
    if (isLong) delete t.slotsUsed
    delete t.pactUsed
    for (var i = 0; i < all.length; i++) {
      var r = all[i]
      if (r.used <= 0) continue
      var now = isLong || r.recharge === "short" ? 0 : r.recharge === "shortOne" ? r.used - 1 : r.used
      if (now === r.used) continue
      back.push(r.name)
      setUsed(t, r.name, now)
    }
    if (isLong) {
      var dice = hitDice(c)
      var regained = rulesOf(c) === "2024" ? dice.total : Math.max(1, Math.floor(dice.total / 2))
      var left = Math.max(0, dice.used - regained)
      if (left > 0) t.hitDiceUsed = left
      else delete t.hitDiceUsed
    }
  })
  return { extras: extras, back: back, slots: slots }
}

// ---- Spell slots, as the app keeps them in extras.table:
//   slotsUsed  {"1": 2, "3": 1}
//   pactUsed   1   (a warlock's Pact Magic, back on a short rest)

// The slots a full caster has at each level, 1st to 9th; half and third
// casters use the row for their level divided, rounded up. The same table
// as the app's spells.cpp.
var FULL_CASTER = [
  [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]
]

function casterLevel(c) {
  var cls = classKey(c && c.className), level = levelOf(c)
  var sub = c && c.subclass && c.subclass.name ? String(c.subclass.name) : ""
  if (["bard", "cleric", "druid", "sorcerer", "wizard"].indexOf(cls) >= 0) return level
  if (cls === "artificer") return Math.ceil(level / 2)
  if (cls === "paladin" || cls === "ranger") return rulesOf(c) !== "2024" && level < 2 ? 0 : Math.ceil(level / 2)
  if ((cls === "fighter" || cls === "rogue") && /eldritch knight|arcane trickster/i.test(sub) && level >= 3)
    return Math.ceil(level / 3)
  return 0
}

function preparesSpells(c) {
  return ["cleric", "druid", "wizard", "paladin", "artificer"].indexOf(classKey(c && c.className)) >= 0
}

// {slots: [{level, max, used, left}], pact: {...} or null}. A sheet's own
// slot counts (D&D Beyond writes "4 Slots OOOO"), when it has them, win: they
// count a multiclass character's right.
function spellSlots(c, sheetSlots) {
  var table = tableOf(c)
  var used = table.slotsUsed && typeof table.slotsUsed === "object" && !Array.isArray(table.slotsUsed) ? table.slotsUsed : {}
  var row = casterLevel(c)
  var maxes = row > 0 ? FULL_CASTER[Math.min(20, row) - 1] : []
  if (Array.isArray(sheetSlots) && sheetSlots.some(function(n) { return n > 0 })) maxes = sheetSlots
  var slots = []
  for (var i = 0; i < 9 && i < maxes.length; i++) {
    var max = Math.max(0, Math.min(9, Math.floor(Number(maxes[i]) || 0)))
    if (max <= 0) continue
    var spent = Math.max(0, Math.min(max, Math.floor(Number(used[String(i + 1)]) || 0)))
    slots.push({ level: i + 1, max: max, used: spent, left: max - spent })
  }
  var pact = null
  if (classKey(c && c.className) === "warlock") {
    var level = levelOf(c)
    var pmax = level >= 17 ? 4 : level >= 11 ? 3 : level >= 2 ? 2 : 1
    var pspent = Math.max(0, Math.min(pmax, Math.floor(Number(table.pactUsed) || 0)))
    pact = { level: Math.min(5, Math.ceil(level / 2)), max: pmax, used: pspent, left: pmax - pspent }
  }
  return { slots: slots, pact: pact }
}

// Uses a slot of a level (-1: a pact slot), or with a negative count gives
// one back: the new extras, or null when there's none to use.
function useSlot(c, sheetSlots, level, count) {
  var have = spellSlots(c, sheetSlots)
  var s = null
  if (level < 0) s = have.pact
  else for (var i = 0; i < have.slots.length; i++) if (have.slots[i].level === level) s = have.slots[i]
  if (!s) return null
  var now = Math.max(0, Math.min(s.max, s.used + (count === undefined ? 1 : count)))
  if (now === s.used) return null
  return withTable(c, function(t) {
    if (level < 0) {
      if (now > 0) t.pactUsed = now
      else delete t.pactUsed
      return
    }
    var used = t.slotsUsed && typeof t.slotsUsed === "object" && !Array.isArray(t.slotsUsed) ? t.slotsUsed : {}
    if (now > 0) used[String(level)] = now
    else delete used[String(level)]
    if (Object.keys(used).length > 0) t.slotsUsed = used
    else delete t.slotsUsed
  })
}

// Spends one hit die: {extras, notation} to roll and heal by, or null.
function spendHitDie(c) {
  var dice = hitDice(c)
  if (dice.die <= 0 || dice.left <= 0) return null
  var con = modOf(c, "con")
  return {
    extras: withTable(c, function(t) { t.hitDiceUsed = dice.used + 1 }),
    notation: "1d" + dice.die + (con > 0 ? "+" + con : con < 0 ? String(con) : "")
  }
}
