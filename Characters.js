.pragma library

// Characters, D&D 5e experience and levels, and the store they are saved in.
// A character levels either by XP, or by milestone: then its level is set
// directly and its XP is left out of it, as on a sheet whose XP reads
// "(Milestone)".

// XP needed to reach each level, 1 through 20 (Player's Handbook).
var XP_THRESHOLDS = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
                     85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000]

var MAX_XP = 10000000
var MAX_CHARACTERS = 50
var MAX_NAME = 40
var MAX_CLASS = 40
var MAX_PATH = 1024

function levelForXp(xp) {
  var level = 1
  for (var i = 1; i < XP_THRESHOLDS.length; i++) if (xp >= XP_THRESHOLDS[i]) level = i + 1
  return level
}

// XP needed for the next level, or -1 at level 20.
function nextThreshold(level) {
  return level >= 20 ? -1 : XP_THRESHOLDS[level]
}

function levelProgress(xp) {
  var level = levelForXp(xp)
  if (level >= 20) return 1
  var from = XP_THRESHOLDS[level - 1]
  var to = XP_THRESHOLDS[level]
  return Math.max(0, Math.min(1, (xp - from) / (to - from)))
}

function clampLevel(level) {
  var n = Math.round(Number(level))
  if (!isFinite(n)) return 1
  return Math.max(1, Math.min(20, n))
}

function levelOf(c) {
  return c.milestone ? clampLevel(c.level) : levelForXp(c.xp)
}

// Which rules a character's level-ups follow: "2014" unless set to "2024".
function rulesOf(c) {
  return c.rules === "2024" ? "2024" : "2014"
}

// A level gained since the sheet was last written waits for its level-up:
// hit points, features and the rest.
function needsLevelUp(c) {
  return c.pdf !== "" && levelOf(c) > c.sheetLevel
}

// For milestone characters: "4" or "=4" sets the level, "+1" and "-1" step it.
function applyLevelInput(text, current) {
  var t = String(text || "").replace(/\s/g, "")
  var m = /^([+=-]?)(\d{1,2})$/.exec(t)
  if (!m) return { ok: false }
  var n = parseInt(m[2], 10)
  var level = m[1] === "+" ? current + n : (m[1] === "-" ? current - n : n)
  return { ok: true, level: clampLevel(level) }
}

function proficiencyBonus(level) {
  return 2 + Math.floor((Math.max(1, Math.min(20, level)) - 1) / 4)
}

// "300" or "+300" adds, "-50" takes away, "=6500" sets. Commas, dots and
// spaces as thousands separators are ignored.
function applyXpInput(text, current) {
  var t = String(text || "").replace(/[\s,.'_]/g, "")
  var m = /^([+=-]?)(\d{1,8})$/.exec(t)
  if (!m) return { ok: false }
  var n = parseInt(m[2], 10)
  var xp = m[1] === "=" ? n : (m[1] === "-" ? current - n : current + n)
  return { ok: true, xp: clampXp(xp) }
}

function clampXp(xp) {
  var n = Math.round(Number(xp))
  if (!isFinite(n)) return 0
  return Math.max(0, Math.min(MAX_XP, n))
}

// Names reach notifications and command arguments, so they are kept to one
// plain line: no control characters, and never starting with a dash that a
// command could read as an option.
function cleanText(value, max) {
  return String(value === undefined || value === null ? "" : value)
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^-+\s*/, "")
    .slice(0, max)
    .trim()
}

function cleanPath(value) {
  var p = String(value === undefined || value === null ? "" : value)
  if (p.length === 0 || p.length > MAX_PATH) return ""
  if (p.charAt(0) !== "/") return ""
  if (/[\u0000-\u001f]/.test(p)) return ""
  if (!/\.pdf$/i.test(p)) return ""
  return p
}

function makeId(name, existing) {
  var base = cleanText(name, MAX_NAME).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "character"
  base = base.slice(0, 32)
  var taken = {}
  for (var i = 0; i < existing.length; i++) taken[existing[i].id] = true
  var id = base
  for (var n = 2; taken[id]; n++) id = base + "-" + n
  return id
}

function normalizeCharacter(raw) {
  if (!raw || typeof raw !== "object") return null
  var id = String(raw.id || "")
  if (!/^[a-z0-9-]{1,40}$/.test(id)) return null
  var name = cleanText(raw.name, MAX_NAME)
  if (name === "") return null
  var xp = clampXp(raw.xp)
  var milestone = raw.milestone === true
  var level = milestone ? clampLevel(raw.level) : levelForXp(xp)
  return {
    id: id,
    name: name,
    className: cleanText(raw.className, MAX_CLASS),
    xp: xp,
    milestone: milestone,
    level: level,
    rules: raw.rules === "2024" || raw.rules === "2014" ? raw.rules : "",
    sheetLevel: raw.sheetLevel === undefined ? level : clampLevel(raw.sheetLevel),
    pdf: cleanPath(raw.pdf),
    stats: normalizeStats(raw.stats),
    hp: normalizeHp(raw.hp, raw.stats && raw.stats.maxHp),
    // Kept for the Omasheet app, which records them at a level-up.
    subclass: normalizeSubclass(raw.subclass),
    feats: nameList(raw.feats, 40),
    spells: nameList(raw.spells, 200),
    // What the app keeps (a built character, and what they carry), passed
    // through untouched so a save here never drops it. The app checks it.
    build: opaque(raw.build, 32768),
    equipment: opaque(raw.equipment, 65536),
    extras: opaque(raw.extras, 32768)
  }
}

function opaque(raw, limit) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  var text
  try { text = JSON.stringify(raw) } catch (e) { return null }
  return text.length <= limit ? JSON.parse(text) : null
}

function normalizeSubclass(raw) {
  if (!raw || typeof raw !== "object") return null
  var name = cleanText(raw.name, 60)
  if (name === "") return null
  var url = String(raw.url || "")
  return { name: name, url: /^https:\/\/(dnd5e\.wikidot\.com|dnd2024\.wikidot\.com|www\.dandwiki\.com)\/[^\s]{1,160}$/.test(url) ? url : "" }
}

function nameList(raw, limit) {
  if (!Array.isArray(raw)) return []
  var out = []
  for (var i = 0; i < raw.length && out.length < limit; i++) {
    var name = cleanText(raw[i], 60)
    if (name !== "" && out.indexOf(name) < 0) out.push(name)
  }
  return out
}

// A sheet in the list's own folder is saved by its path from there, so the
// folder can move between computers and still find it. In memory every path
// is whole.
function absolutePdf(pdf, folder) {
  var p = String(pdf === undefined || pdf === null ? "" : pdf)
  if (p === "" || p.charAt(0) === "/" || !folder) return p
  if (p.split("/").indexOf("..") >= 0) return ""
  return folder + "/" + p
}

function portablePdf(pdf, folder) {
  var p = String(pdf || "")
  return folder && p.indexOf(folder + "/") === 0 ? p.slice(folder.length + 1) : p
}

function parseStore(text, folder) {
  var data
  try { data = JSON.parse(String(text || "")) } catch (e) { return [] }
  var list = data && Array.isArray(data.characters) ? data.characters : []
  var out = []
  var seen = {}
  for (var i = 0; i < list.length && out.length < MAX_CHARACTERS; i++) {
    var raw = list[i]
    if (raw && typeof raw === "object") raw = Object.assign({}, raw, { pdf: absolutePdf(raw.pdf, folder) })
    var c = normalizeCharacter(raw)
    if (c && !seen[c.id]) { seen[c.id] = true; out.push(c) }
  }
  return out
}

function serializeStore(characters, folder) {
  var list = characters.map(function(c) { return Object.assign({}, c, { pdf: portablePdf(c.pdf, folder) }) })
  return JSON.stringify({ version: 1, characters: list }, null, 2) + "\n"
}

// What the sheet helper read from a PDF, turned into a new character.
function fromSheet(sheet, pdfPath, existing) {
  var fileName = String(pdfPath).split("/").pop().replace(/\.pdf$/i, "")
  var name = cleanText(sheet && sheet.name, MAX_NAME) || cleanText(fileName, MAX_NAME) || "Adventurer"
  var xp = clampXp(sheet && sheet.xp)
  var milestone = !!(sheet && sheet.milestone)
  var level = milestone ? clampLevel(sheet && sheet.level) : levelForXp(xp)
  return {
    id: makeId(name, existing),
    name: name,
    className: cleanText(sheet && sheet.className, MAX_CLASS),
    xp: xp,
    milestone: milestone,
    level: level,
    rules: sheet && sheet.rules === "2024" ? "2024" : "",
    // The sheet already shows what it says: only levels gained after this
    // need a level-up.
    sheetLevel: sheet && sheet.level ? clampLevel(sheet.level) : level,
    pdf: cleanPath(pdfPath),
    stats: null,
    hp: normalizeHp(null, 0),
    subclass: null,
    feats: [],
    spells: [],
    build: null,
    equipment: null,
    extras: null
  }
}

function replaceCharacter(list, id, changes) {
  return list.map(function(c) {
    if (c.id !== id) return c
    var next = {}
    for (var k in c) next[k] = c[k]
    for (var key in changes) next[key] = changes[key]
    return next
  })
}

function removeCharacter(list, id) {
  return list.filter(function(c) { return c.id !== id })
}

// ---- Stats read off the sheet, and hit points.

var ABILITIES = ["str", "dex", "con", "int", "wis", "cha"]
var SKILLS = [
  ["acrobatics", "dex"], ["animalHandling", "wis"], ["arcana", "int"], ["athletics", "str"],
  ["deception", "cha"], ["history", "int"], ["insight", "wis"], ["intimidation", "cha"],
  ["investigation", "int"], ["medicine", "wis"], ["nature", "int"], ["perception", "wis"],
  ["performance", "cha"], ["persuasion", "cha"], ["religion", "int"], ["sleightOfHand", "dex"],
  ["stealth", "dex"], ["survival", "wis"]
]
var MAX_HP = 9999

function smallInt(value) {
  if (value === null || value === undefined || value === "") return null
  var n = Math.round(Number(value))
  if (!isFinite(n)) return null
  return Math.max(-99, Math.min(MAX_HP, n))
}

function profLevel(value) {
  var n = Number(value)
  return n === 2 || n === 1 || n === 0.5 ? n : 0
}

// What the sheet helper's "stats" gave, kept only as far as it is numbers
// and short plain text.
function normalizeStats(raw) {
  if (!raw || typeof raw !== "object") return null
  var out = { abilities: {}, saves: {}, skills: {}, weapons: [] }
  for (var i = 0; i < ABILITIES.length; i++) {
    var a = ABILITIES[i]
    var ab = raw.abilities && raw.abilities[a]
    if (ab) out.abilities[a] = { score: smallInt(ab.score), mod: smallInt(ab.mod) }
    var sv = raw.saves && raw.saves[a]
    if (sv && smallInt(sv.value) !== null) out.saves[a] = { value: smallInt(sv.value), prof: profLevel(sv.prof) }
  }
  for (var j = 0; j < SKILLS.length; j++) {
    var key = SKILLS[j][0]
    var sk = raw.skills && raw.skills[key]
    if (sk && smallInt(sk.value) !== null) out.skills[key] = { value: smallInt(sk.value), prof: profLevel(sk.prof) }
  }
  var weapons = Array.isArray(raw.weapons) ? raw.weapons : []
  for (var w = 0; w < weapons.length && out.weapons.length < 8; w++) {
    var name = cleanText(weapons[w] && weapons[w].name, 40)
    if (name === "") continue
    out.weapons.push({ name: name, atk: smallInt(weapons[w].atk), damage: cleanText(weapons[w].damage, 40) })
  }
  out.initiative = smallInt(raw.initiative)
  out.ac = smallInt(raw.ac)
  out.passive = smallInt(raw.passive)
  out.spellAtk = smallInt(raw.spellAtk)
  out.spellDc = smallInt(raw.spellDc)
  out.speed = cleanText(raw.speed, 30)
  out.maxHp = smallInt(raw.maxHp)
  return out
}

// The sheet's features, as sheet.py's "traits" gives them, kept to
// strings of bounded length: they're shown as plain text, never markup.
function normalizeTraits(raw) {
  var sections = []
  var list = Array.isArray(raw) ? raw.slice(0, 40) : []
  for (var i = 0; i < list.length; i++) {
    var s = list[i] || {}
    var features = []
    var fs = Array.isArray(s.features) ? s.features.slice(0, 80) : []
    for (var j = 0; j < fs.length; j++) {
      var f = fs[j] || {}
      var options = []
      var os = Array.isArray(f.options) ? f.options.slice(0, 20) : []
      for (var k = 0; k < os.length; k++) {
        var o = os[k] || {}
        options.push({ name: cleanText(o.name, 80), uses: textList(o.uses), text: longText(o.text) })
      }
      features.push({ name: cleanText(f.name, 80), source: cleanText(f.source, 60), uses: textList(f.uses),
                      text: longText(f.text), options: options })
    }
    if (features.length > 0) sections.push({ title: cleanText(s.title, 80), features: features })
  }
  return sections
}

function textList(raw) {
  var out = []
  var list = Array.isArray(raw) ? raw.slice(0, 6) : []
  for (var i = 0; i < list.length; i++) {
    var t = cleanText(list[i], 80)
    if (t !== "") out.push(t)
  }
  return out
}

// Paragraphs kept apart; control characters other than newlines gone.
function longText(raw) {
  return String(raw === undefined || raw === null ? "" : raw).slice(0, 4000)
    .replace(/[\x00-\x09\x0b-\x1f\x7f]+/g, " ").replace(/\n{3,}/g, "\n\n").trim()
}

// What the Omasheet app keeps beside the sheet's features: the character's
// own (extras.traits: a name, or a name with what it does and how often),
// and the names of the sheet's that are hidden (extras.hiddenFeatures).
function ownFeatures(c) {
  var extras = c && c.extras && typeof c.extras === "object" ? c.extras : {}
  var features = []
  var traits = Array.isArray(extras.traits) ? extras.traits.slice(0, 100) : []
  for (var i = 0; i < traits.length; i++) {
    var t = traits[i] && typeof traits[i] === "object" ? traits[i] : { name: traits[i] }
    var name = cleanText(t.name, 80)
    if (name === "") continue
    var uses = cleanText(t.uses, 80)
    features.push({ name: name, source: "", uses: uses !== "" ? [uses] : [], text: longText(t.text), options: [] })
  }
  var hidden = []
  var list = Array.isArray(extras.hiddenFeatures) ? extras.hiddenFeatures.slice(0, 200) : []
  for (var j = 0; j < list.length; j++) hidden.push(cleanText(list[j], 80))
  return { features: features, hidden: hidden }
}

// A character made in the app: the features its builder chose, by name.
function builtFeatures(c) {
  var names = c && c.build && Array.isArray(c.build.features) ? c.build.features.slice(0, 60) : []
  var out = []
  for (var i = 0; i < names.length; i++) {
    var name = cleanText(names[i], 80)
    if (name !== "") out.push({ name: name, source: "", uses: [], text: "", options: [] })
  }
  return out
}

// The numbers to roll with. The Omasheet app keeps its own in extras.app,
// counting what's carried, feats and items; they're used while they're for
// the character's level (a level-up here makes them old until the app has
// seen it), and the sheet's otherwise.
function statsOf(c) {
  if (!c) return null
  var app = c.extras && c.extras.app
  var level = c.sheetLevel > 0 ? c.sheetLevel : c.level
  if (app && typeof app === "object" && Number(app.level) === level) {
    var own = normalizeStats(app)
    if (own) {
      own.maxHp = c.stats ? c.stats.maxHp : null
      return own
    }
  }
  return c.stats || null
}

// A check's bonus: the sheet's own number, or the ability modifier when the
// sheet leaves it out.
function skillBonus(stats, key) {
  if (stats && stats.skills[key]) return stats.skills[key].value
  for (var i = 0; i < SKILLS.length; i++) if (SKILLS[i][0] === key) return abilityMod(stats, SKILLS[i][1])
  return 0
}

function saveBonus(stats, ability) {
  if (stats && stats.saves[ability]) return stats.saves[ability].value
  return abilityMod(stats, ability)
}

function abilityMod(stats, ability) {
  var a = stats && stats.abilities[ability]
  if (!a) return 0
  if (a.mod !== null) return a.mod
  return a.score !== null ? Math.floor((a.score - 10) / 2) : 0
}

function normalizeHp(raw, max) {
  var m = smallInt(max)
  if (m === null || m < 1) m = raw && smallInt(raw.max) > 0 ? smallInt(raw.max) : 0
  var current = raw && smallInt(raw.current) !== null ? smallInt(raw.current) : m
  var temp = raw && smallInt(raw.temp) !== null ? smallInt(raw.temp) : 0
  return { max: m, current: Math.max(0, m > 0 ? Math.min(m, current) : current), temp: Math.max(0, temp) }
}

// "7" or "-7" is damage (temporary HP soak it first), "+5" heals, "t5"
// grants temporary HP (the higher of old and new: they don't stack),
// "=30" sets current HP, "max 40" sets the maximum.
function applyHpInput(text, hp) {
  var t = String(text || "").toLowerCase().replace(/\s+/g, "")
  var m = /^(max|[+=t-]?)(\d{1,4})$/.exec(t)
  if (!m) return { ok: false }
  var n = parseInt(m[2], 10)
  var next = { max: hp.max, current: hp.current, temp: hp.temp }
  var kind = m[1]
  if (kind === "" || kind === "-") {
    var soaked = Math.min(next.temp, n)
    next.temp -= soaked
    next.current = Math.max(0, next.current - (n - soaked))
  } else if (kind === "+") {
    next.current = next.max > 0 ? Math.min(next.max, next.current + n) : next.current + n
  } else if (kind === "t") {
    next.temp = Math.max(next.temp, n)
  } else if (kind === "=") {
    next.current = next.max > 0 ? Math.min(next.max, n) : n
  } else if (kind === "max") {
    next.max = Math.max(1, n)
    next.current = Math.min(next.current, next.max)
  }
  return { ok: true, hp: next, kind: kind === "" ? "-" : kind }
}

function longRest(hp) {
  return { max: hp.max, current: hp.max, temp: 0 }
}
