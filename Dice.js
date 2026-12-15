.pragma library

// Dice notation, rolling, and the dice-tray pool. Pure functions so the
// panel and the tests share one implementation.
//
// Notation: terms joined by + or -, each either NdM (M may be %, meaning
// 100) with an optional keep/drop suffix, or a plain number.
//   d20, 2d6+3, 4d6kh3, 2d20kl1, 4d6dl1, d%, 1d8+1d6-1

var DIE_SIDES = [4, 6, 8, 10, 12, 20, 100]

var MAX_TEXT = 120
var MAX_TERMS = 20
var MAX_DICE = 100      // per term
var MAX_SIDES = 1000
var MAX_CONSTANT = 10000
var HISTORY_LIMIT = 10

function parse(input) {
  var raw = String(input === undefined || input === null ? "" : input).toLowerCase()
  // Spaces may sit around + and -, never inside a term: "2d6 3" is a typo,
  // not 2d63.
  if (/[0-9%a-z]\s+[0-9%a-z]/.test(raw)) return { ok: false, error: "syntax" }
  var text = raw.replace(/\s+/g, "")
  if (text === "") return { ok: false, error: "empty" }
  if (text.length > MAX_TEXT) return { ok: false, error: "tooLong" }

  var termRe = /^([+-]?)(?:(\d*)d(\d+|%)((?:k[hl]?|d[hl]?)\d+)?|(\d+))/
  var terms = []
  var rest = text
  while (rest.length > 0) {
    var m = termRe.exec(rest)
    if (!m) return { ok: false, error: "syntax" }
    if (terms.length > 0 && m[1] === "") return { ok: false, error: "syntax" }
    var sign = m[1] === "-" ? -1 : 1

    if (m[5] !== undefined) {
      var value = parseInt(m[5], 10)
      if (value > MAX_CONSTANT) return { ok: false, error: "tooBig" }
      terms.push({ kind: "constant", sign: sign, value: value })
    } else {
      var count = m[2] === "" ? 1 : parseInt(m[2], 10)
      var sides = m[3] === "%" ? 100 : parseInt(m[3], 10)
      if (count < 1 || sides < 2) return { ok: false, error: "syntax" }
      if (count > MAX_DICE || sides > MAX_SIDES) return { ok: false, error: "tooBig" }
      var keep = null
      if (m[4]) {
        keep = parseKeep(m[4], count)
        if (!keep) return { ok: false, error: "syntax" }
      }
      terms.push({ kind: "dice", sign: sign, count: count, sides: sides, keep: keep })
    }

    if (terms.length > MAX_TERMS) return { ok: false, error: "tooBig" }
    rest = rest.slice(m[0].length)
  }

  return { ok: true, terms: terms, notation: notationOf(terms) }
}

// kh3 / k3 keep the 3 highest, kl1 the lowest one; dl1 drops the lowest
// (so keeps the rest highest), dh1 drops the highest.
function parseKeep(suffix, count) {
  var m = /^(k|d)([hl]?)(\d+)$/.exec(suffix)
  if (!m) return null
  var n = parseInt(m[3], 10)
  if (n < 1 || n > count) return null
  var dir = m[2] || (m[1] === "k" ? "h" : "l")
  if (m[1] === "k") return { mode: dir, n: n, text: "k" + dir + n }
  // Dropping n from one end keeps count - n from the other.
  if (n === count) return null
  return { mode: dir === "l" ? "h" : "l", n: count - n, text: "d" + dir + m[3] }
}

function notationOf(terms) {
  var out = ""
  for (var i = 0; i < terms.length; i++) {
    var t = terms[i]
    var body = t.kind === "constant"
      ? String(t.value)
      : t.count + "d" + t.sides + (t.keep ? t.keep.text : "")
    if (i === 0) out += (t.sign < 0 ? "-" : "") + body
    else out += (t.sign < 0 ? " - " : " + ") + body
  }
  return out
}

function randomInt(sides, rng) {
  var r = (rng || Math.random)()
  return 1 + Math.min(sides - 1, Math.floor(r * sides))
}

// Rolls a parsed expression. `rng` returns [0, 1) and is only there for tests.
function roll(parsed, rng) {
  var total = 0
  var out = []
  var natural = null
  var diceTerms = 0

  for (var i = 0; i < parsed.terms.length; i++) {
    var t = parsed.terms[i]
    if (t.kind === "constant") {
      total += t.sign * t.value
      out.push({ kind: "constant", sign: t.sign, value: t.value })
      continue
    }

    diceTerms++
    var rolls = []
    for (var k = 0; k < t.count; k++) rolls.push({ value: randomInt(t.sides, rng), kept: true })

    if (t.keep) {
      // Rank by value; ties resolve by position so the result is stable.
      var order = rolls.map(function(r, idx) { return idx })
      order.sort(function(a, b) {
        var d = rolls[a].value - rolls[b].value
        if (d !== 0) return t.keep.mode === "h" ? -d : d
        return a - b
      })
      for (var j = t.keep.n; j < order.length; j++) rolls[order[j]].kept = false
    }

    var subtotal = 0
    var keptValues = []
    for (var r = 0; r < rolls.length; r++) if (rolls[r].kept) { subtotal += rolls[r].value; keptValues.push(rolls[r].value) }
    total += t.sign * subtotal

    if (t.sides === 20 && keptValues.length === 1) natural = keptValues[0]
    out.push({ kind: "dice", sign: t.sign, count: t.count, sides: t.sides, keep: t.keep, rolls: rolls, subtotal: subtotal })
  }

  return {
    notation: parsed.notation,
    total: total,
    terms: out,
    // A natural d20 only counts when the d20 is the only dice term.
    natural: diceTerms === 1 ? natural : null
  }
}

// "[17, (4)] + 5": each die, dropped ones in brackets, constants as they are.
function breakdown(result) {
  var parts = []
  for (var i = 0; i < result.terms.length; i++) {
    var t = result.terms[i]
    var body
    if (t.kind === "constant") body = String(t.value)
    else body = "[" + t.rolls.map(function(r) { return r.kept ? String(r.value) : "(" + r.value + ")" }).join(", ") + "]"
    if (i === 0) parts.push((t.sign < 0 ? "-" : "") + body)
    else parts.push((t.sign < 0 ? "- " : "+ ") + body)
  }
  return parts.join(" ")
}

// What the roll means at the table, as a translation key, or "".
function outcome(result, system) {
  if (system === "motw") {
    if (result.total >= 10) return "outcome.full"
    if (result.total >= 7) return "outcome.mixed"
    return "outcome.miss"
  }
  if (result.natural === 20) return "outcome.crit"
  if (result.natural === 1) return "outcome.fumble"
  return ""
}

// ---- The tray: a pool of dice by sides, a modifier, and a d20 mode.

function emptyPool() { return {} }

function addDie(pool, sides, delta) {
  var next = {}
  for (var k in pool) next[k] = pool[k]
  var n = Math.max(0, Math.min(MAX_DICE, (next[sides] || 0) + delta))
  if (n === 0) delete next[sides]
  else next[sides] = n
  return next
}

function poolIsEmpty(pool) {
  for (var k in pool) return false
  return true
}

// Builds the notation the tray rolls. An empty pool rolls the system's
// default (d20, or 2d6 for Monster of the Week). Advantage and disadvantage
// apply when the pool holds exactly one d20.
function poolNotation(pool, modifier, mode, system) {
  var p = poolIsEmpty(pool) ? (system === "motw" ? { 6: 2 } : { 20: 1 }) : pool
  var sides = Object.keys(p).map(function(s) { return parseInt(s, 10) }).sort(function(a, b) { return b - a })
  var terms = []
  for (var i = 0; i < sides.length; i++) {
    var s = sides[i]
    var n = p[s]
    if (s === 20 && n === 1 && system !== "motw" && (mode === "adv" || mode === "dis"))
      terms.push("2d20" + (mode === "adv" ? "kh1" : "kl1"))
    else
      terms.push(n + "d" + s)
  }
  var text = terms.join("+")
  var mod = Math.round(Number(modifier) || 0)
  if (mod > 0) text += "+" + mod
  else if (mod < 0) text += "-" + (-mod)
  return text
}

function pushHistory(history, entry) {
  var next = [entry].concat(history || [])
  return next.slice(0, HISTORY_LIMIT)
}

// ---- Rolls built from a character's numbers.

function withBonus(base, bonus) {
  var n = Math.round(Number(bonus) || 0)
  return base + (n > 0 ? "+" + n : n < 0 ? "-" + (-n) : "")
}

// A d20 check, save or attack with its bonus, under advantage or not.
function checkNotation(bonus, mode) {
  var base = mode === "adv" ? "2d20kh1" : mode === "dis" ? "2d20kl1" : "1d20"
  return withBonus(base, bonus)
}

// The roll in a weapon's damage text: "1d8+3 Slashing" -> 1d8+3,
// "2 Bludgeoning" -> 2. "" when there is none.
function damageNotation(text) {
  var m = /^\s*([0-9d+\-\s]+)/i.exec(String(text || ""))
  if (!m) return ""
  var candidate = m[1].replace(/\s+/g, "").replace(/[+-]+$/, "")
  var parsed = parse(candidate)
  return parsed.ok ? parsed.notation.replace(/\s+/g, "") : ""
}

// A critical hit rolls the damage dice twice, the modifier once.
function critNotation(notation) {
  var parsed = parse(notation)
  if (!parsed.ok) return notation
  var terms = parsed.terms.map(function(t) {
    if (t.kind !== "dice") return t
    return { kind: "dice", sign: t.sign, count: Math.min(MAX_DICE, t.count * 2), sides: t.sides, keep: null }
  })
  return notationOf(terms).replace(/\s+/g, "")
}

// Ability scores the standard way: 4d6, drop the lowest, six times.
function rollAbilityScores(rng) {
  var parsed = parse("4d6dl1")
  var scores = []
  for (var i = 0; i < 6; i++) {
    var r = roll(parsed, rng)
    scores.push({ total: r.total, mod: Math.floor((r.total - 10) / 2), breakdown: breakdown(r) })
  }
  return scores
}
