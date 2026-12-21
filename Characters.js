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
  // A letter or digit first: the id is handed to charkeep as an argument.
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id)) return null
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
    // Kept for the Character Keeper app, which records them at a level-up.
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

// The app keeps a character's pictures in pictures/ beside the list, named
// after the character; anything else in the store is no picture of theirs.
var PICTURE_FILE = /^pictures\/([a-z0-9-]{1,40})-(portrait|full|token)-\d{1,16}\.(jpg|png|webp)$/

function pictureUrl(stored, id, kind, folder) {
  var m = PICTURE_FILE.exec(String(stored || ""))
  if (!m || m[1] !== id || m[2] !== kind || !folder) return ""
  return "file://" + folder.split("/").map(encodeURIComponent).join("/") + "/" + m[0]
}

// File URLs for the round token the app cut from the portrait and for the
// full picture, each "" when there is none.
function picturesOf(c, folder) {
  var picture = c && c.build && c.build.picture && typeof c.build.picture === "object" ? c.build.picture : {}
  var id = c ? String(c.id || "") : ""
  return {
    token: pictureUrl(picture.token, id, "token", folder),
    full: pictureUrl(picture.full, id, "full", folder),
    portrait: pictureUrl(picture.portrait, id, "portrait", folder)
  }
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

// The list to save when another program (the Character Keeper app) saved the file
// after it was read: base is the list as read, ours the panel's change of it,
// theirs the file as it is now. A character the panel changed, added or
// removed is taken from ours; every other from theirs, so the other
// program's changes stay. A character one side changed and the other
// removed is kept, so nothing is lost.
function mergeStore(base, ours, theirs) {
  function byId(list) {
    var m = {}
    for (var i = 0; i < list.length; i++) m[list[i].id] = list[i]
    return m
  }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b) }
  var b = byId(base), o = byId(ours), t = byId(theirs)
  var out = [], seen = {}
  for (var i = 0; i < theirs.length; i++) {
    var id = theirs[i].id
    if (id in o && !(id in b)) { out.push(o[id]); seen[id] = true; continue }      // both added it: ours
    if (id in b && !(id in o)) {                                                       // we removed it
      if (!same(theirs[i], b[id])) { out.push(theirs[i]); seen[id] = true }           // ...but they changed it
      continue
    }
    out.push(id in o && !same(o[id], b[id]) ? o[id] : theirs[i])
    seen[id] = true
  }
  for (var j = 0; j < ours.length; j++) {
    var oid = ours[j].id
    if (seen[oid]) continue
    // Added here, or changed here while the other removed it.
    if (!(oid in b) || !same(ours[j], b[oid])) out.push(ours[j])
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
  for (var w = 0; w < weapons.length && out.weapons.length < 12; w++) {
    var name = cleanText(weapons[w] && weapons[w].name, 40)
    if (name === "") continue
    var split = splitMastery(name)
    var weapon = { name: split.name, atk: smallInt(weapons[w].atk), damage: cleanText(weapons[w].damage, 40),
                   notes: cleanText(weapons[w].notes, 80),
                   mastery: masteryName(weapons[w].mastery) || split.mastery || masteryFromList(raw.masteries, split.name),
                   mod: smallInt(weapons[w].mod), dc: smallInt(weapons[w].dc) }
    var use = weaponUse(weapon.name, weapon.notes, weapons[w])
    weapon.shots = use.shots
    weapon.burst = use.burst
    weapon.misfire = use.misfire
    weapon.ammo = use.ammo
    out.weapons.push(weapon)
  }
  out.initiative = smallInt(raw.initiative)
  out.ac = smallInt(raw.ac)
  out.passive = smallInt(raw.passive)
  out.spellAtk = smallInt(raw.spellAtk)
  out.spellDc = smallInt(raw.spellDc)
  // Each casting class's, for a character with several.
  out.castings = []
  var cl = Array.isArray(raw.castings) ? raw.castings : []
  for (var k = 0; k < cl.length && k < 4; k++) {
    var one = cl[k] || {}
    if (smallInt(one.dc) !== null)
      out.castings.push({ "class": cleanText(one["class"], 40), dc: smallInt(one.dc), attack: smallInt(one.attack) || 0 })
  }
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

// ---- Spells

// A sheet's spells as the helper read them ({spells, casting, slots}),
// checked and cut to size.
function normalizeSpellbook(raw) {
  raw = raw && typeof raw === "object" ? raw : {}
  var spells = []
  var list = Array.isArray(raw.spells) ? raw.spells.slice(0, 300) : []
  for (var i = 0; i < list.length; i++) {
    var s = list[i] && typeof list[i] === "object" ? list[i] : {}
    var name = cleanText(s.name, 60)
    var level = Math.floor(Number(s.level))
    if (name === "" || !(level >= 0 && level <= 9)) continue
    var out = { name: name, level: level }
    var keys = ["prepared", "source", "saveHit", "time", "range", "duration", "components", "notes", "class"]
    for (var k = 0; k < keys.length; k++) out[keys[k]] = cleanText(s[keys[k]], 80)
    spells.push(out)
  }
  var casting = []
  var cl = Array.isArray(raw.casting) ? raw.casting.slice(0, 4) : []
  for (var j = 0; j < cl.length; j++) {
    var c = cl[j] || {}
    casting.push({ "class": cleanText(c["class"], 40), ability: cleanText(c.ability, 20), dc: cleanText(c.dc, 10), attack: cleanText(c.attack, 10) })
  }
  var slots = null
  if (Array.isArray(raw.slots)) {
    slots = []
    for (var n = 0; n < 9; n++) slots.push(Math.max(0, Math.min(9, Math.floor(Number(raw.slots[n]) || 0))))
  }
  return { spells: spells, casting: casting, slots: slots }
}

// What a spell's wiki page says, checked and cut to size.
function normalizeSpellText(raw) {
  raw = raw && typeof raw === "object" ? raw : {}
  return { kind: cleanText(raw.kind, 120), time: cleanText(raw.time, 80), range: cleanText(raw.range, 80),
           components: cleanText(raw.components, 200), duration: cleanText(raw.duration, 80),
           text: String(raw.text === undefined || raw.text === null ? "" : raw.text).slice(0, 6000)
                   .replace(/[\x00-\x09\x0b-\x1f\x7f]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() }
}

// The lowercase name a spell's description is kept under: "Detect Magic [R]"
// is "detect magic".
function spellKey(name) {
  return String(name || "").replace(/\s*[\[(].*$/, "").trim().toLowerCase()
}

function isRitual(spell) { return /\[R\]|\(ritual\)/i.test(spell && spell.name || "") }
function alwaysPrepared(spell) { return /always prepared/i.test(spell && spell["class"] || "") }

// Every spell the character has: the sheet's, or a character made in the
// app has the builder's; then those added in the app (extras.spellbook.own).
// Levels of spells known only by name come from their wiki page, when known.
function spellsOf(c, book, texts) {
  var out = []
  if (!c) return out
  texts = texts || {}
  if (c.pdf !== "") {
    var sheet = book && Array.isArray(book.spells) ? book.spells : []
    for (var i = 0; i < sheet.length; i++) out.push(sheet[i])
  } else {
    var seen = {}
    var built = c.build && Array.isArray(c.build.spells) ? c.build.spells.slice(0, 60) : []
    for (var b = 0; b < built.length; b++) {
      var s = built[b] || {}
      var name = cleanText(s.name, 60)
      var level = Math.floor(Number(s.level))
      if (name === "" || seen[name.toLowerCase()]) continue
      seen[name.toLowerCase()] = true
      out.push({ name: name, level: level >= 0 && level <= 9 ? level : -1, time: cleanText(s.time, 40),
                 range: cleanText(s.range, 40), duration: cleanText(s.duration, 40), components: cleanText(s.components, 40) })
    }
    var names = Array.isArray(c.spells) ? c.spells : []
    for (var n = 0; n < names.length; n++) {
      var nm = cleanText(names[n], 60)
      if (nm === "" || seen[nm.toLowerCase()]) continue
      seen[nm.toLowerCase()] = true
      out.push({ name: nm, level: -1 })
    }
  }
  var extras = c.extras && typeof c.extras === "object" ? c.extras : {}
  var own = extras.spellbook && Array.isArray(extras.spellbook.own) ? extras.spellbook.own.slice(0, 60) : []
  for (var o = 0; o < own.length; o++) {
    var e = own[o] || {}
    var en = cleanText(e.name, 60)
    var el = Math.floor(Number(e.level))
    if (en === "") continue
    out.push({ name: en, level: el >= 0 && el <= 9 ? el : -1, time: cleanText(e.time, 40), range: cleanText(e.range, 40),
               duration: cleanText(e.duration, 40), components: cleanText(e.components, 40), own: true,
               "class": cleanText(e["class"], 40) })
  }
  // A level not known: from the wiki's "1st-level" or "Level 1" or "cantrip".
  for (var k = 0; k < out.length; k++) {
    if (out[k].level >= 0) continue
    var kind = (texts[spellKey(out[k].name)] || {}).kind || ""
    var m = /(\d)(st|nd|rd|th)?[- ]level|level (\d)/i.exec(kind)
    if (m) out[k].level = parseInt(m[1] || m[3])
    else if (/cantrip/i.test(kind)) out[k].level = 0
  }
  return out
}

// The spells prepared today, by lowercase name: chosen in the app
// (extras.spellbook.prepared), or else what the sheet marks with a P.
function preparedNames(c, spells) {
  var extras = c && c.extras && typeof c.extras === "object" ? c.extras : {}
  var chosen = extras.spellbook && Array.isArray(extras.spellbook.prepared) ? extras.spellbook.prepared : null
  var out = []
  if (chosen) {
    for (var i = 0; i < chosen.length && i < 150; i++) out.push(String(chosen[i]).toLowerCase())
    return out
  }
  for (var j = 0; j < spells.length; j++)
    if (spells[j].prepared === "P" && !alwaysPrepared(spells[j])) out.push(spells[j].name.toLowerCase())
  return out
}

// What the app keeps beside the sheet's features: the character's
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

// What a weapon fires and how often before it's reloaded, from what the app
// says or else from the weapon's notes as a sheet writes them: "Reload (15
// shots)" and "Burst Fire" (the Dungeon Master's Guide's modern guns),
// "Reload 4" and "Misfire 1" (the Gunslinger's), and "Ammunition".
var AMMO_KINDS = ["bullets", "arrows", "bolts", "slingBullets", "needles", "cells"]

function ammoKindFor(name, notes, ammunition) {
  var n = String(name || "").toLowerCase()
  if (/laser|antimatter/.test(n)) return "cells"
  if (/crossbow/.test(n)) return "bolts"
  if (/\bbow\b|shortbow|longbow/.test(n)) return "arrows"
  if (/\bsling\b/.test(n)) return "slingBullets"
  if (/blowgun/.test(n)) return "needles"
  if (/pistol|rifle|musket|shotgun|revolver|pepperbox|blunderbuss|bad news|mortar|firearm/.test(n)
      || /\bfirearm\b/i.test(String(notes || ""))) return ammunition ? "bullets" : ""
  return ""
}

function weaponUse(name, notes, raw) {
  var text = String(notes || "")
  raw = raw && typeof raw === "object" ? raw : {}
  var shots = Number(raw.shots)
  if (!(shots > 0)) {
    var m = /\breload\s*\(?\s*(\d{1,3})(?:\s*shots?)?\s*\)?/i.exec(text)
    shots = m ? Number(m[1]) : 0
  }
  var misfire = Number(raw.misfire)
  if (!(misfire > 0)) {
    var f = /\bmisfire\s*\(?\s*(\d)\b/i.exec(text)
    misfire = f ? Number(f[1]) : 0
  }
  var ammunition = /\bammunition\b/i.test(text) || shots > 0 || AMMO_KINDS.indexOf(raw.ammo) >= 0
  return {
    shots: Math.max(0, Math.min(100, Math.round(shots) || 0)),
    burst: raw.burst === true || /\bburst fire\b/i.test(text),
    misfire: Math.max(0, Math.min(5, Math.round(misfire) || 0)),
    ammo: AMMO_KINDS.indexOf(raw.ammo) >= 0 ? raw.ammo : ammoKindFor(name, text, ammunition)
  }
}

// The numbers to roll with. The Character Keeper app keeps its own in extras.app,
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

// ---- The plugin's settings

// Each setting, its choices and default. They live with the widget in the
// bar's shell.json (`omarchy bar set io.github.merzeria.omasheet <key> <value>`);
// the defaults are how the plugin behaved before it had settings.
var BUTTON_SHOWS = ["die", "portrait", "hp"]
var OPENS_ON = ["last", "dice", "characters", "sheet"]

function readSettings(raw) {
  var s = raw && typeof raw === "object" ? raw : {}
  return {
    button: BUTTON_SHOWS.indexOf(s.button) >= 0 ? s.button : "die",
    openOn: OPENS_ON.indexOf(s.openOn) >= 0 ? s.openOn : "last",
    flash: s.flash !== false && s.flash !== "false",
    folder: cleanFolder(s.folder)
  }
}

// A folder named in a setting or the app's settings: a whole path from the
// root, one line, never climbing out with "..".
function cleanFolder(value) {
  var p = String(value === undefined || value === null ? "" : value).replace(/\/+$/, "")
  if (p.length === 0 || p.length > MAX_PATH || p.charAt(0) !== "/") return ""
  if (/[\u0000-\u001f\u007f]/.test(p) || /(^|\/)\.\.(\/|$)/.test(p)) return ""
  return p
}

// The Character Keeper app's own settings file (Qt's ini format): the folder chosen
// in its Settings, and whether it's on the sample party.
function parseAppSettings(text) {
  var out = { folder: "", sample: false }
  var section = ""
  String(text || "").split(/\r?\n/).forEach(function(line) {
    var header = /^\s*\[(.*)\]\s*$/.exec(line)
    if (header) { section = header[1]; return }
    var m = /^\s*([^=]+?)\s*=(.*)$/.exec(line)
    if (!m || section !== "data") return
    var value = iniValue(m[2])
    if (m[1] === "folder") out.folder = cleanFolder(value)
    if (m[1] === "sample") out.sample = value === "true"
  })
  return out
}

// A value as Qt writes it: quoted when it holds a comma or semicolon, with
// backslash escapes for quotes, backslashes and other characters.
function iniValue(raw) {
  var v = String(raw).trim()
  if (v.length >= 2 && v.charAt(0) === "\"" && v.charAt(v.length - 1) === "\"") v = v.slice(1, -1)
  return v.replace(/\\(x[0-9a-fA-F]{1,4}|.)/g, function(all, e) {
    if (e.charAt(0) === "x" && e.length > 1) return String.fromCharCode(parseInt(e.slice(1), 16))
    if (e === "n") return "\n"
    if (e === "t") return "\t"
    if (e === "r") return "\r"
    if (e === "0") return "\u0000"
    return e
  })
}

// Where the characters are: a folder set for the plugin, else the app's
// (its sample party while it's on that), else Documents/CharKeep.
function dataFolderFor(settings, app, documentsDir, dataHome) {
  if (settings.folder) return settings.folder
  if (app.sample && dataHome) return dataHome + "/charkeep/sample"
  if (app.folder) return app.folder
  return documentsDir
}

// What the bar button shows for a character: "portrait" with their token,
// "hp" with "23/36" (low when a quarter or less is left), else the die.
function buttonFace(mode, c, folder) {
  if (!c) return { kind: "die" }
  if (mode === "portrait") {
    var token = picturesOf(c, folder).token
    if (token) return { kind: "portrait", url: token }
  }
  if (mode === "hp" && c.hp && Number(c.hp.max) > 0) {
    var max = Math.round(Number(c.hp.max))
    var current = Math.max(0, Math.round(Number(c.hp.current) || 0))
    var temp = Math.max(0, Math.round(Number(c.hp.temp) || 0))
    return { kind: "hp", text: current + (temp > 0 ? "+" + temp : "") + "/" + max, low: current <= max / 4 }
  }
  return { kind: "die" }
}

// ---- Weapon mastery (the 2024 rules)

// What each mastery does, in short; the app and the sheet say which weapons
// a character has mastered.
var MASTERIES = {
  Cleave: "Hit a creature with a melee attack: once per turn, make a melee attack with this weapon against a second creature within 5 ft. of the first and within reach. On a hit it takes the weapon's damage, without your ability modifier unless that's negative.",
  Graze: "Miss a creature: it still takes damage equal to the ability modifier you attacked with, of the weapon's damage type.",
  Nick: "The extra attack from the Light property can be part of the Attack action instead of a Bonus Action, once per turn.",
  Push: "Hit a creature: push it up to 10 ft. straight away from you, if it's Large or smaller.",
  Sap: "Hit a creature: it has Disadvantage on its next attack roll before the start of your next turn.",
  Slow: "Hit a creature and deal damage: its Speed drops by 10 ft. until the start of your next turn (never more than 10 ft., however many hits).",
  Topple: "Hit a creature: it makes a Constitution saving throw (DC 8 + the attack's ability modifier + your Proficiency Bonus) or has the Prone condition.",
  Vex: "Hit a creature and deal damage: you have Advantage on your next attack roll against it before the end of your next turn."
}

function masteryName(raw) {
  var text = String(raw === undefined || raw === null ? "" : raw).trim().toLowerCase()
  for (var k in MASTERIES) if (k.toLowerCase() === text) return k
  return ""
}

// "Rapier (Vex)", as a hand-filled sheet often names a weapon.
function splitMastery(name) {
  var m = /^(.+?)\s*\((cleave|graze|nick|push|sap|slow|topple|vex)\)\s*$/i.exec(String(name || ""))
  return m ? { name: m[1], mastery: masteryName(m[2]) } : { name: String(name || ""), mastery: "" }
}

function masteryFromList(list, weaponName) {
  if (!Array.isArray(list)) return ""
  var name = String(weaponName || "").toLowerCase()
  for (var i = 0; i < list.length && i < 12; i++) {
    var m = list[i]
    if (m && String(m.weapon || "").toLowerCase() === name) return masteryName(m.mastery)
  }
  return ""
}

// The roll mode for an attack: Vex's advantage, with the tray's own mode
// (advantage and disadvantage cancel out).
function attackMode(mode, vexed) {
  if (!vexed) return mode
  return mode === "dis" ? "normal" : "adv"
}

// Whether the panel may move to another folder now: at once the first time,
// and otherwise only with no sheet write queued or running, so each write is
// recorded in the list it was made for.
function mayChangeFolder(current, wanted, busy) {
  if (wanted === current) return false
  return current === "" || !busy
}
