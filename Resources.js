.pragma library

// Class resources (Second Wind, Rage, Grit), hit dice and rests, as the
// Character Keeper app keeps them. What's used lives in a character's
// extras.table, shared with the app:
//   used         {"Second Wind": 1}
//   custom       [{"name": "Luck", "max": 3, "recharge": "long"}, {"name": "Grit"}]
//   hitDiceUsed  2
// recharge: "short" (all back on a short rest), "shortOne" (one back on a
// short rest, all on a long rest), or "long".

// BEGIN rules: generated from the Character Keeper app's rules.json by its
// bin/sync-plugin. Change them there.
var HIT_DIE = {"artificer": 8, "barbarian": 12, "bard": 8, "blood": 10, "cleric": 8, "druid": 8, "fighter": 10, "monk": 8, "mystic": 8, "paladin": 10, "ranger": 10, "rogue": 8, "sorcerer": 6, "warlock": 8, "wizard": 6}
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
  {"name": "Superiority Dice", "rules": "both", "recharge": "short", "subclass": "Battle Master", "uses": [[3, 4], [7, 5], [15, 6]]},
  {"name": "Blood Maledict", "rules": "2014", "recharge": "short", "class": "blood", "uses": [[1, 1], [6, 2], [13, 3], [17, 4]]},
  {"name": "Psi Points", "rules": "2014", "recharge": "long", "class": "mystic", "uses": [[1, 4], [2, 6], [3, 14], [4, 17], [5, 27], [6, 32], [7, 38], [8, 44], [9, 57], [10, 64], [18, 71]]}
]
var CONDITIONS = [
  {"name": "Blinded", "text": "Can't see; fails any check that needs sight. Attacks against it have advantage; its attacks have disadvantage."},
  {"name": "Charmed", "text": "Can't attack the charmer or target it with harmful abilities or spells. The charmer has advantage on social checks against it."},
  {"name": "Deafened", "text": "Can't hear; fails any check that needs hearing."},
  {"name": "Frightened", "text": "Disadvantage on ability checks and attacks while the source of its fear is in sight. Can't willingly move closer to it."},
  {"name": "Grappled", "text": "Speed 0, with no bonus to speed. Ends if the grappler is incapacitated or it's moved out of reach.", "text2024": "Speed 0. Disadvantage on attacks against anyone but the grappler. The grappler can drag or carry it, at extra movement cost."},
  {"name": "Incapacitated", "text": "Can't take actions or reactions.", "text2024": "Can't take actions, bonus actions or reactions; concentration breaks; can't speak. Disadvantage on Initiative."},
  {"name": "Invisible", "text": "Can't be seen without magic or a special sense; heavily obscured for hiding. Attacks against it have disadvantage; its attacks have advantage.", "text2024": "Advantage on Initiative. Unaffected by effects that need sight of it. Attacks against it have disadvantage; its attacks have advantage, unless the other can see it."},
  {"name": "Paralyzed", "text": "Incapacitated; can't move or speak. Fails Strength and Dexterity saves. Attacks against it have advantage, and a hit from within 5 feet is a critical hit."},
  {"name": "Petrified", "text": "Turned to stone: incapacitated, can't move or speak, unaware. Attacks against it have advantage; fails Strength and Dexterity saves; resistance to all damage; immune to poison and disease (they're suspended)."},
  {"name": "Poisoned", "text": "Disadvantage on attack rolls and ability checks."},
  {"name": "Prone", "text": "Can only crawl, or spend half its speed to stand. Disadvantage on its attacks. Attacks against it have advantage within 5 feet, disadvantage from farther."},
  {"name": "Restrained", "text": "Speed 0. Attacks against it have advantage; its attacks have disadvantage. Disadvantage on Dexterity saves."},
  {"name": "Stunned", "text": "Incapacitated; can't move; can speak only falteringly. Fails Strength and Dexterity saves. Attacks against it have advantage."},
  {"name": "Unconscious", "text": "Incapacitated; can't move or speak; unaware; drops what it holds and falls prone. Fails Strength and Dexterity saves. Attacks against it have advantage, and a hit from within 5 feet is a critical hit."}
]
var EXHAUSTION = {"2014": ["Disadvantage on ability checks", "Speed halved", "Disadvantage on attack rolls and saving throws", "Hit point maximum halved", "Speed reduced to 0", "Death"], "2024": "Each level: −2 to every d20 test (attacks, checks, saves) and −5 feet of speed. At level 6, death. A long rest removes one level."}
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

// ---- Several classes, as the Character Keeper app keeps them in build.classes:
// [{name: "Fighter", level: 3, subclass: {name}}, {name: "Wizard", level: 2}].
// The character's className, subclass and level stay the first class's and
// the total; when the total moved on without the list (a level-up here),
// the first class takes the difference, as in the app.
function classesOf(c) {
  var total = levelOf(c)
  var raw = c && c.build && Array.isArray(c.build.classes) ? c.build.classes : []
  var out = [], sum = 0, seen = {}
  for (var i = 0; i < raw.length && out.length < 13; i++) {
    var e = raw[i] || {}
    var key = classKey(e.name)
    if (key === "" || seen[key]) continue
    seen[key] = true
    var level = Math.max(1, Math.min(20, Math.floor(Number(e.level) || 1)))
    out.push({ name: String(e.name).slice(0, 40), level: level,
               subclass: e.subclass && typeof e.subclass === "object" ? e.subclass : null })
    sum += level
  }
  if (out.length < 2)
    return [{ name: c && c.className || "", level: total, subclass: c && c.subclass || null }]
  if (c.className) out[0].name = c.className
  if (c.subclass && typeof c.subclass === "object") out[0].subclass = c.subclass
  var diff = total - sum
  var first = Math.max(1, out[0].level + diff)
  diff -= first - out[0].level
  out[0].level = first
  for (var j = out.length - 1; j > 0 && diff < 0; j--) {
    var give = Math.min(out[j].level - 1, -diff)
    out[j].level -= give
    diff += give
  }
  return out
}

function multiclassed(c) { return classesOf(c).length > 1 }

// "Fighter 3 / Wizard 2".
function classText(c) {
  return classesOf(c).map(function(e) { return e.name + " " + e.level }).join(" / ")
}

// The character as though it had only this class, at that class's level.
function asClass(c, e) {
  var one = Object.assign({}, c, { className: e.name, sheetLevel: e.level, level: e.level, subclass: e.subclass })
  return one
}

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
  var rules = rulesOf(c), level = levelOf(c)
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
  // Each class's, at that class's level.
  var classes = classesOf(c)
  for (var e = 0; e < classes.length; e++) {
    var cls = classKey(classes[e].name)
    var subclass = classes[e].subclass && classes[e].subclass.name ? classes[e].subclass.name : ""
    level = classes[e].level
    for (var i = 0; i < RULES.length; i++) {
      var r = RULES[i]
      if (r.rules !== "both" && r.rules !== rules) continue
      if ((r["class"] && r["class"] === cls) || (r.subclass && subclass !== "" && same(r.subclass, subclass))) add(r, false)
    }
  }
  level = levelOf(c)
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

// Hit dice of every class, spent largest first as in the app: die is the
// next one to roll, text "3d10 + 2d6".
function hitDice(c) {
  var all = [], count = {}
  var classes = classesOf(c)
  for (var i = 0; i < classes.length; i++) {
    var d = HIT_DIE[classKey(classes[i].name)] || 0
    if (d <= 0) continue
    for (var n = 0; n < classes[i].level; n++) all.push(d)
    count[d] = (count[d] || 0) + classes[i].level
  }
  all.sort(function(a, b) { return b - a })
  var total = all.length
  var used = Math.max(0, Math.min(total, Math.floor(Number(tableOf(c).hitDiceUsed) || 0)))
  var die = used < total ? all[used] : (all.length ? all[0] : 0)
  var text = Object.keys(count).map(Number).sort(function(a, b) { return b - a })
                   .map(function(d) { return count[d] + "d" + d }).join(" + ")
  return { die: die, total: total, used: used, left: total - used, text: text }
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
  var all = list(c), back = [], slots = false, exhausted = false
  var extras = withTable(c, function(t) {
    // Spell slots: all on a long rest, a warlock's pact slots on a short one too.
    var slotsUsed = t.slotsUsed && typeof t.slotsUsed === "object" && Object.keys(t.slotsUsed).length > 0
    if ((isLong && slotsUsed) || Number(t.pactUsed) > 0) slots = true
    if (isLong) delete t.slotsUsed
    delete t.pactUsed
    // A long rest: the saves are over, and a level of exhaustion goes.
    if (isLong) {
      delete t.deathSaves
      var tired = Math.max(0, Math.min(6, Math.floor(Number(t.exhaustion) || 0)))
      if (tired > 0) exhausted = true
      if (tired > 1) t.exhaustion = tired - 1
      else delete t.exhaustion
    }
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
  return { extras: extras, back: back, slots: slots, exhaustion: exhausted }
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

// With several classes, the Player's Handbook's multiclass caster level:
// full casters' levels, half a paladin's or ranger's (down), half an
// artificer's (up), a third of an Eldritch Knight's or Arcane Trickster's.
function multiclassCasterLevel(c) {
  var classes = classesOf(c)
  if (classes.length < 2) return casterLevel(c)
  var sum = 0
  for (var i = 0; i < classes.length; i++) {
    var cls = classKey(classes[i].name), level = classes[i].level
    var sub = classes[i].subclass && classes[i].subclass.name ? String(classes[i].subclass.name) : ""
    if (["bard", "cleric", "druid", "sorcerer", "wizard"].indexOf(cls) >= 0) sum += level
    else if (cls === "artificer") sum += Math.ceil(level / 2)
    else if (cls === "paladin" || cls === "ranger") sum += Math.floor(level / 2)
    else if ((cls === "fighter" || cls === "rogue") && /eldritch knight|arcane trickster/i.test(sub)) sum += Math.floor(level / 3)
  }
  return sum
}

function preparesSpells(c) {
  return classesOf(c).some(function(e) {
    return ["cleric", "druid", "wizard", "paladin", "artificer"].indexOf(classKey(e.name)) >= 0
  })
}

// {slots: [{level, max, used, left}], pact: {...} or null}. A sheet's own
// slot counts (D&D Beyond writes "4 Slots OOOO"), when it has them, win: they
// count a multiclass character's right.
function spellSlots(c, sheetSlots) {
  var table = tableOf(c)
  var used = table.slotsUsed && typeof table.slotsUsed === "object" && !Array.isArray(table.slotsUsed) ? table.slotsUsed : {}
  var row = multiclassCasterLevel(c)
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
  var warlock = classesOf(c).filter(function(e) { return classKey(e.name) === "warlock" })[0]
  if (warlock) {
    var level = warlock.level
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

// ---- Death saves, conditions and exhaustion, as the app keeps them in
// extras.table:
//   deathSaves  {"success": 1, "fail": 2}   (only while at 0 hit points)
//   conditions  ["Poisoned", "Prone"]
//   exhaustion  2

function deathSaves(c) {
  var s = tableOf(c).deathSaves
  s = s && typeof s === "object" ? s : {}
  var success = Math.max(0, Math.min(3, Math.floor(Number(s.success) || 0)))
  var fail = Math.max(0, Math.min(3, Math.floor(Number(s.fail) || 0)))
  var hp = c && c.hp ? c.hp : {}
  return { down: hp.max > 0 && hp.current === 0, success: success, fail: fail, stable: success >= 3, dead: fail >= 3 }
}

// A death save with this d20: {extras, outcome, hp} (hp only on a 20, which
// brings the character back with 1), or null when they aren't making them.
function deathSave(c, d20) {
  var now = deathSaves(c)
  if (!now.down || now.stable || now.dead) return null
  var outcome, success = now.success, fail = now.fail
  if (d20 >= 20) outcome = "revived"
  else if (d20 <= 1) { outcome = "two"; fail = Math.min(3, fail + 2) }
  else if (d20 >= 10) { outcome = "success"; success++ }
  else { outcome = "failure"; fail++ }
  var extras = withTable(c, function(t) {
    if (outcome === "revived") delete t.deathSaves
    else t.deathSaves = { success: success, fail: fail }
  })
  return { extras: extras, outcome: outcome, success: success, fail: fail,
           hp: outcome === "revived" ? { max: c.hp.max, current: 1, temp: c.hp.temp || 0 } : null }
}

// One more success or failure by hand, or one taken back (count -1).
function markDeathSave(c, success, count) {
  var now = deathSaves(c)
  return withTable(c, function(t) {
    var s = Math.max(0, Math.min(3, now.success + (success ? count : 0)))
    var f = Math.max(0, Math.min(3, now.fail + (success ? 0 : count)))
    if (s === 0 && f === 0) delete t.deathSaves
    else t.deathSaves = { success: s, fail: f }
  })
}

// What a change of hit points does to the saves: above 0 they end; damage
// taken while already at 0 is a failure. `extras` are the ones about to be
// saved (a rest's), or the character's own.
function afterHp(c, hp, extras, damage) {
  var base = { extras: extras || (c && c.extras) || {}, hp: c && c.hp }
  if (hp.current > 0) {
    if (!tableOf(base).deathSaves) return extras || null
    return withTable(base, function(t) { delete t.deathSaves })
  }
  var before = c && c.hp ? c.hp.current : 0
  if (damage && before === 0 && hp.max > 0) {
    var fail = Math.min(3, deathSaves(base).fail + 1)
    return withTable(base, function(t) { t.deathSaves = { success: deathSaves(base).success, fail: fail } })
  }
  return extras || null
}

function conditionsOf(c) {
  var list = Array.isArray(tableOf(c).conditions) ? tableOf(c).conditions : []
  var out = []
  for (var i = 0; i < list.length && i < 20; i++) {
    var known = conditionRule(list[i])
    if (known && out.indexOf(known.name) < 0) out.push(known.name)
  }
  return out
}

function conditionRule(name) {
  for (var i = 0; i < CONDITIONS.length; i++) if (same(CONDITIONS[i].name, name)) return CONDITIONS[i]
  return null
}

function conditionText(name, c) {
  var r = conditionRule(name)
  if (!r) return ""
  return rulesOf(c) === "2024" && r.text2024 ? r.text2024 : r.text
}

function exhaustionOf(c) { return Math.max(0, Math.min(6, Math.floor(Number(tableOf(c).exhaustion) || 0))) }

function exhaustionText(c) {
  var level = exhaustionOf(c)
  if (rulesOf(c) === "2024") return EXHAUSTION["2024"]
  return EXHAUSTION["2014"].slice(0, level).join(" · ")
}

function toggleCondition(c, name) {
  var known = conditionRule(name)
  if (!known) return null
  var on = conditionsOf(c)
  var i = on.indexOf(known.name)
  if (i >= 0) on.splice(i, 1)
  else on.push(known.name)
  return withTable(c, function(t) {
    if (on.length > 0) t.conditions = on
    else delete t.conditions
  })
}

function setExhaustion(c, level) {
  var n = Math.max(0, Math.min(6, Math.floor(Number(level) || 0)))
  return withTable(c, function(t) {
    if (n > 0) t.exhaustion = n
    else delete t.exhaustion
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

// ---------------------------------------------------------------- guns

// Per-weapon records are keyed by the weapon's name, which comes from the
// sheet: only a name of the weapon's own, never one an object already has,
// and at most this many, the oldest going first.
var GUN_RECORDS = 24

function gunKey(weapon) {
  var name = weapon && typeof weapon.name === "string" ? weapon.name : ""
  if (name === "" || name.length > 40 || name in {}) return ""
  return name
}

function recordOf(table, field) {
  var r = table[field]
  return r && typeof r === "object" && !Array.isArray(r) ? r : {}
}

function ownValue(record, key) {
  return key !== "" && Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined
}

// A copy with `key` set last (or left out), and no more than GUN_RECORDS.
function withRecord(record, key, value) {
  var out = {}
  var keys = Object.keys(record).filter(function(k) { return k !== key && !(k in {}) })
  if (value !== undefined) keys = keys.slice(Math.max(0, keys.length - (GUN_RECORDS - 1)))
  for (var i = 0; i < keys.length; i++) out[keys[i]] = record[keys[i]]
  if (value !== undefined) out[key] = value
  return out
}

// Shots left before a weapon with Reload must be reloaded: what the table
// last counted, or a full load.
function shotsLeft(c, weapon) {
  if (!weapon || !(weapon.shots > 0)) return 0
  var n = Number(ownValue(recordOf(tableOf(c), "shots"), gunKey(weapon)))
  return isFinite(n) && n >= 0 ? Math.min(weapon.shots, Math.floor(n)) : weapon.shots
}

// Counting ammunition is a table's choice, made in the Character Keeper app; many
// play without it. Reloading is counted either way.
function countsAmmo(c) { return !!(c && c.equipment && c.equipment.countAmmo === true) }

function ammoOf(c, kind) {
  var ammo = tableOf(c).ammo
  var n = ammo && typeof ammo === "object" ? Number(ammo[kind]) : NaN
  return isFinite(n) && n > 0 ? Math.min(9999, Math.floor(n)) : 0
}

function setAmmo(c, kind, n) {
  return withTable(c, function(t) {
    var ammo = t.ammo && typeof t.ammo === "object" ? t.ammo : {}
    ammo[kind] = Math.max(0, Math.min(9999, Math.floor(Number(n) || 0)))
    t.ammo = ammo
  })
}

// Whether the weapon can fire `count` shots now, and if not, why:
// "misfired", "empty" (reload first) or "out" (no ammunition left).
function canFire(c, weapon, count) {
  if (!weapon) return "empty"
  if (misfired(c, weapon)) return "misfired"
  if (weapon.shots > 0) return shotsLeft(c, weapon) >= count ? "" : "empty"
  if (countsAmmo(c) && weapon.ammo && ammoOf(c, weapon.ammo) < count) return "out"
  return ""
}

// Firing: a loaded weapon spends its shots, one without Reload spends
// ammunition when the table counts it. Null when it can't fire that many.
function fire(c, weapon, count) {
  if (canFire(c, weapon, count) !== "") return null
  if (weapon.shots > 0) {
    var key = gunKey(weapon)
    if (key === "") return null
    var left = shotsLeft(c, weapon) - count
    return withTable(c, function(t) { t.shots = withRecord(recordOf(t, "shots"), key, left) })
  }
  if (countsAmmo(c) && weapon.ammo) return setAmmo(c, weapon.ammo, ammoOf(c, weapon.ammo) - count)
  return null
}

// Reloading fills the weapon, from what's carried when ammunition is
// counted. Null when there's nothing to do.
function reload(c, weapon) {
  if (!weapon || !(weapon.shots > 0) || gunKey(weapon) === "") return null
  var left = shotsLeft(c, weapon)
  var need = weapon.shots - left
  var counted = countsAmmo(c) && !!weapon.ammo
  var take = counted ? Math.min(need, ammoOf(c, weapon.ammo)) : need
  if (take <= 0) return null
  return withTable(c, function(t) {
    t.shots = withRecord(recordOf(t, "shots"), gunKey(weapon), left + take)
    if (counted) {
      var ammo = t.ammo && typeof t.ammo === "object" ? t.ammo : {}
      ammo[weapon.ammo] = ammoOf(c, weapon.ammo) - take
      t.ammo = ammo
    }
  })
}

// A Gunslinger's firearm misfires when the d20 shows its Misfire score or
// less; it fires again once repaired.
function misfires(weapon, natural) {
  return !!weapon && weapon.misfire > 0 && natural > 0 && natural <= weapon.misfire
}

function misfired(c, weapon) {
  return ownValue(recordOf(tableOf(c), "misfired"), gunKey(weapon)) === true
}

function setMisfired(c, weapon, on) {
  var key = gunKey(weapon)
  return withTable(c, function(t) {
    if (key !== "") t.misfired = withRecord(recordOf(t, "misfired"), key, on ? true : undefined)
  })
}
