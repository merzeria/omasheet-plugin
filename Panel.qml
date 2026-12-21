import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Dice.js" as Dice
import "Characters.js" as Chars
import "Resources.js" as Res

// The tray behind the d20: a Dice tab that builds and rolls a pool, and a
// Characters tab that tracks 5e XP and writes it into each character's
// fillable PDF sheet through sheet.py.
Panel {
  id: root
  moduleName: "io.github.merzeria.omasheet"
  ipcTarget: "io.github.merzeria.omasheet"
  manageIpc: false

  property var anchorItem: null
  property var hostWidget: null
  readonly property var barIdentity: hostWidget || root

  Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  readonly property color fg: bar ? bar.foreground : Commons.Color.foreground
  readonly property string fontFamily: bar ? bar.fontFamily : Style.font.family
  readonly property color dimFg: Qt.darker(fg, 1.5)

  // ---- Shared state

  property string tab: "dice"

  // The plugin's settings, kept with the widget in the bar's shell.json;
  // the Settings tab changes them through `omarchy bar set`.
  readonly property var opts: Chars.readSettings(root.settings)
  // One `omarchy bar set` at a time: a setting changed while another is
  // being saved waits its turn rather than being lost.
  property var pendingOptions: []
  function setOption(key, value) {
    var args = ["omarchy", "bar", "set", root.moduleName, key, typeof value === "string" ? value : JSON.stringify(value)]
    if (typeof value !== "string") args.push("--json")
    root.pendingOptions = root.pendingOptions.filter(function(a) { return a[4] !== key }).concat([args])
    root.nextOption()
  }
  function nextOption() {
    if (optionProc.running || root.pendingOptions.length === 0) return
    optionProc.command = root.pendingOptions[0]
    root.pendingOptions = root.pendingOptions.slice(1)
    optionProc.running = true
  }
  // A folder typed in Settings: used only if it's a whole path to a folder
  // that has a character list, so a typo never empties the bar.
  property string folderError: ""
  function useFolder(text) {
    var folder = Chars.cleanFolder(String(text || "").trim())
    root.folderError = ""
    if (folder === "") { root.folderError = strings.t("settings.folder.notPath"); return }
    folderCheck.command = ["test", "-f", folder + "/characters.json"]
    folderCheck.folder = folder
    folderCheck.running = true
  }
  Process {
    id: folderCheck
    property string folder: ""
    onExited: function(exitCode) {
      if (exitCode === 0) {
        root.setOption("folder", folder)
        folderField.text = ""
      }
      else root.folderError = strings.t("settings.folder.noList")
    }
  }
  Process {
    id: optionProc
    onExited: function(exitCode) {
      if (exitCode !== 0) root.setStatus(strings.t("settings.failed"), true)
      Qt.callLater(root.nextOption)
    }
  }

  // ---- Dice state

  readonly property var dieGlyphs: ({ 4: "󱅐", 6: "󱅑", 8: "󱅒", 10: "󱅓", 12: "󱅔", 20: "󱅕", 100: "󰝮" })
  property var pool: Dice.emptyPool()
  property int modifier: 0
  property string mode: "normal"
  property var lastRoll: null
  property string lastOutcome: ""
  property int rollSerial: 0
  property var history: []
  property string typedError: ""
  property string flashText: ""
  property string lastLabel: ""
  // The last set of ability scores, shown in place of a single total.
  property var abilityScores: []
  property bool showScores: false
  readonly property string poolNotation: Dice.poolNotation(pool, modifier, mode)

  // ---- Character state

  // The list lives beside the sheets the app makes: in the folder chosen in
  // the Character Keeper app (or its sample party), a folder set in this plugin's
  // settings, or else Documents/CharKeep. Empty until Documents is known and
  // any old list has moved in.
  property bool documentsReady: false
  // The app's settings are read before any folder is chosen, so the panel
  // never reads (or saves to) Documents/CharKeep on its way to the app's.
  property bool appSettingsRead: false
  readonly property string wantedDir: documentsReady && appSettingsRead
    ? Chars.dataFolderFor(root.opts, root.appSettings, root.documentsDir, root.dataHome) : ""
  // The folder in use. It moves to wantedDir only once every sheet write is
  // done and recorded in the list it was made for: a level-up written to a
  // PDF is never left unrecorded, to be offered (and its hit points added)
  // again. Hit points still waiting are written first.
  property string dataDir: ""
  onWantedDirChanged: Qt.callLater(root.settleFolder)
  function settleFolder() {
    if (root.wantedDir === root.dataDir) return
    if (hpWriteTimer.running) {
      hpWriteTimer.stop()
      root.writeDirtyHp()
    }
    var busy = sheetProc.running || root.currentJob !== null || root.jobs.length > 0
    if (!Chars.mayChangeFolder(root.dataDir, root.wantedDir, busy)) {
      root.setStatus(strings.t("settings.folder.waiting"), false)
      folderRetry.restart()
      return
    }
    var waited = root.dataDir !== ""
    root.dataDir = root.wantedDir
    if (waited && root.status === strings.t("settings.folder.waiting")) root.setStatus("", false)
  }
  // Asked again shortly while writes finish (a process can still count as
  // running just after its answer arrived).
  Timer {
    id: folderRetry
    interval: 300
    onTriggered: root.settleFolder()
  }
  // Another folder: the list is read afresh, and what was shown for the
  // last one's characters goes.
  onDataDirChanged: {
    root.characters = []
    root.storeText = ""
    root.selectedIndex = 0
    root.plans = ({})
    root.hpChoices = ({})
    root.masteryWeapon = null
    root.vexed = false
  }
  readonly property string dataHome: Quickshell.env("XDG_DATA_HOME") || (Quickshell.env("HOME") + "/.local/share")
  readonly property string configHome: Quickshell.env("XDG_CONFIG_HOME") || (Quickshell.env("HOME") + "/.config")
  // The app's settings: the folder chosen there, and whether it's on its
  // sample party. Followed live, so the bar moves with the app.
  property var appSettings: ({ folder: "", sample: false })
  FileView {
    id: appIni
    path: root.configHome + "/charkeep/charkeep.ini"
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: {
      root.appSettings = Chars.parseAppSettings(text())
      root.appSettingsRead = true
    }
    onLoadFailed: {
      root.appSettings = { folder: "", sample: false }
      root.appSettingsRead = true
    }
  }
  // Should the file view never answer, the folder is chosen without it.
  Timer {
    interval: 3000
    running: !root.appSettingsRead
    onTriggered: root.appSettingsRead = true
  }
  readonly property string storePath: dataDir === "" ? "" : dataDir + "/characters.json"
  // The interpreter that runs sheet.py, isolated from the user's Python
  // environment.
  readonly property var pythonCmd: ["python3", "-I"]
  readonly property string helperPath: decodeURIComponent(String(Qt.resolvedUrl("sheet.py")).replace(/^file:\/\//, ""))
  property var characters: []
  property int selectedIndex: 0
  property string editingXpId: ""
  property string confirmRemoveId: ""
  property bool addingManual: false
  property bool manualMilestone: false
  property string status: ""
  property bool statusIsError: false
  property var jobs: []
  property var currentJob: null
  property string linkTargetId: ""
  // Pending level-ups, by character id: the plan the helper worked out from
  // the sheet and the wiki, and the hit points chosen for it.
  property var plans: ({})
  property var hpChoices: ({})

  function open() {
    appCheck.running = true
    if (root.opts.openOn !== "last") root.tab = root.opts.openOn
    appIni.reload()
    // A list that didn't exist when the folder was chosen can't be watched;
    // it's looked for again each time the panel opens until there is one.
    if (root.characters.length === 0 && root.storePath !== "") store.reload()
    root.controller.show()
  }

  function close() {
    root.editingXpId = ""
    root.confirmRemoveId = ""
    root.addingManual = false
    root.controller.hide()
  }

  function toggle() {
    if (root.opened) root.close()
    else root.open()
  }

  function switchPanel(direction) {
    if (root.bar && typeof root.bar.switchPanelFrom === "function")
      return root.bar.switchPanelFrom(root.barIdentity, direction)
    return false
  }

  function focusKeys() {
    Qt.callLater(function() { if (panel.loadedContent) panel.loadedContent.forceActiveFocus() })
  }

  // ---- Dice

  function addDie(sides, delta) {
    root.pool = Dice.addDie(root.pool, sides, delta)
  }

  function addDieAt(index) {
    if (index >= 0 && index < Dice.DIE_SIDES.length) addDie(Dice.DIE_SIDES[index], 1)
  }

  function stepModifier(delta) {
    root.modifier = Math.max(-99, Math.min(99, root.modifier + delta))
  }

  function toggleMode(value) {
    root.mode = root.mode === value ? "normal" : value
  }

  function clearPool() {
    root.pool = Dice.emptyPool()
    root.modifier = 0
    root.mode = "normal"
    root.typedError = ""
  }

  function rollPool() {
    rollText(root.poolNotation)
  }

  // Returns false, and says why, when the text is no roll.
  // `label` names what the roll was for ("Stealth", "Longsword attack").
  function rollText(text, label) {
    var parsed = Dice.parse(text)
    if (!parsed.ok) {
      root.typedError = parsed.error === "tooBig" ? strings.t("dice.tooBig") : strings.t("dice.typeError")
      return false
    }
    root.typedError = ""
    var result = Dice.roll(parsed)
    var outcome = Dice.outcome(result)
    root.lastRoll = result
    root.lastOutcome = outcome
    root.lastLabel = label || ""
    root.showScores = false
    root.rollSerial++
    root.history = Dice.pushHistory(root.history, {
      label: label || "",
      notation: result.notation,
      total: result.total,
      breakdown: Dice.breakdown(result),
      outcome: outcome
    })
    root.flashText = Commons.I18n.formatNumber(result.total)
    flashTimer.restart()
    return true
  }

  function rollScores() {
    var scores = Dice.rollAbilityScores()
    root.abilityScores = scores
    root.lastRoll = null
    root.lastOutcome = ""
    root.lastLabel = ""
    root.showScores = true
    root.rollSerial++
    var total = 0
    for (var i = 0; i < scores.length; i++) total += scores[i].total
    root.history = Dice.pushHistory(root.history, {
      label: strings.t("scores.label"),
      notation: "",
      total: total,
      breakdown: scores.map(function(sc) { return sc.total }).join(", "),
      outcome: ""
    })
  }

  // ---- The Sheet tab: rolls with a character's numbers, and hit points.

  property string critWeapon: ""

  function rollCheck(label, bonus) {
    rollText(Dice.checkNotation(bonus, root.mode), label)
  }

  // Weapon mastery: the weapon last attacked with, while its mastery is
  // offered, and Vex's advantage waiting for the next attack.
  property var masteryWeapon: null
  property bool vexed: false
  // Another character: their weapons, not the last one's.
  onSelectedIndexChanged: {
    root.masteryWeapon = null
    root.vexed = false
  }

  function rollAttack(weapon) {
    var c = root.selectedCharacter
    // A gun that's empty, out of ammunition or misfired doesn't fire.
    var why = Res.canFire(c, weapon, 1)
    if (why !== "") {
      root.setStatus(root.gunText(why, weapon), true)
      return
    }
    var vex = root.vexed
    var label = strings.t(vex ? "roll.attackVex" : "roll.attack").arg(weapon.name)
    if (!rollText(Dice.checkNotation(weapon.atk || 0, Chars.attackMode(root.mode, vex)), label)) return
    root.vexed = false
    var natural = root.lastRoll ? root.lastRoll.natural : 0
    var extras = Res.fire(c, weapon, 1)
    if (Res.misfires(weapon, natural)) {
      extras = Res.setMisfired(Object.assign({}, c, { extras: extras || c.extras }), weapon, true)
      root.critWeapon = ""
      root.masteryWeapon = null
      root.setStatus(strings.t("gun.misfire").arg(weapon.name).arg(8 + weapon.misfire), true)
    } else {
      root.critWeapon = natural === 20 ? weapon.name : ""
      root.masteryWeapon = weapon.mastery ? weapon : null
    }
    if (extras) save(Chars.replaceCharacter(root.characters, c.id, { extras: extras }))
  }

  function gunText(why, weapon) {
    if (why === "misfired") return strings.t("gun.misfired").arg(weapon.name)
    if (why === "out") return strings.t("gun.out").arg(weapon.name).arg(strings.t("ammo." + weapon.ammo))
    return strings.t("gun.empty").arg(weapon.name)
  }

  // Burst fire: ten shots into a 10-foot cube, and the damage for each
  // creature there that fails its save.
  function burstFire(weapon) {
    var c = root.selectedCharacter
    var why = Res.canFire(c, weapon, 10)
    if (why !== "") {
      root.setStatus(why === "empty" ? strings.t("gun.burstEmpty").arg(weapon.name) : root.gunText(why, weapon), true)
      return
    }
    var notation = Dice.damageNotation(weapon.damage)
    if (notation === "" || !rollText(notation, strings.t("roll.burst").arg(weapon.name))) return
    root.critWeapon = ""
    root.masteryWeapon = null
    var extras = Res.fire(c, weapon, 10)
    if (extras) save(Chars.replaceCharacter(root.characters, c.id, { extras: extras }))
  }

  function reloadWeapon(weapon) {
    var c = root.selectedCharacter
    if (!c) return
    var extras = Res.reload(c, weapon)
    if (extras) {
      save(Chars.replaceCharacter(root.characters, c.id, { extras: extras }))
      root.setStatus(strings.t("gun.reloaded").arg(weapon.name), false)
    } else if (Res.shotsLeft(c, weapon) >= weapon.shots) {
      root.setStatus(strings.t("gun.full").arg(weapon.name), false)
    } else {
      root.setStatus(strings.t("gun.noAmmo").arg(weapon.name).arg(strings.t("ammo." + weapon.ammo)), true)
    }
  }

  function repairWeapon(weapon) {
    var c = root.selectedCharacter
    if (!c) return
    save(Chars.replaceCharacter(root.characters, c.id, { extras: Res.setMisfired(c, weapon, false) }))
    root.setStatus(strings.t("gun.repaired").arg(weapon.name), false)
  }

  function changeAmmo(kind, delta) {
    var c = root.selectedCharacter
    if (c) save(Chars.replaceCharacter(root.characters, c.id, { extras: Res.setAmmo(c, kind, Res.ammoOf(c, kind) + delta) }))
  }

  // Graze: a miss still deals the attack's ability modifier.
  function graze(weapon) {
    var n = Math.max(0, weapon.mod || 0)
    rollText(String(n), strings.t("roll.graze").arg(weapon.name))
    root.masteryWeapon = null
  }

  // After a natural 20 with that weapon, its damage dice are doubled.
  function rollDamage(weapon) {
    var notation = Dice.damageNotation(weapon.damage)
    if (notation === "") return
    var crit = root.critWeapon === weapon.name
    root.critWeapon = ""
    rollText(crit ? Dice.critNotation(notation) : notation,
             strings.t(crit ? "roll.damageCrit" : "roll.damage").arg(weapon.name))
  }

  property var hpDirty: []

  // "Fighter (Gunslinger) · Level 3", or for several classes
  // "Fighter 3 (Gunslinger) / Wizard 2". The subclass shows once there is one.
  function withSubclass(name, subclass) {
    var sub = subclass && subclass.name ? String(subclass.name) : ""
    return sub ? strings.t("chars.subclass").arg(name).arg(sub) : name
  }

  function classLine(c) {
    if (!c) return ""
    if (Res.multiclassed(c))
      return Res.classesOf(c).map(function(e) { return root.withSubclass(e.name + " " + e.level, e.subclass) }).join(" / ")
    return root.withSubclass(c.className || strings.t("chars.noClass"), c.subclass) + " · "
        + strings.t("chars.level").arg(Commons.I18n.formatNumber(Chars.levelOf(c)))
  }

  function applyHp(id, input) {
    var c = characterById(id)
    if (!c) return false
    var result = Chars.applyHpInput(input, c.hp)
    if (!result.ok) return false
    // Damage while down is a failed death save.
    var damage = /^\s*-?\d/.test(String(input))
    setHp(c, result.hp, Res.afterHp(c, result.hp, null, damage))
    return true
  }

  function setHp(c, hp, extras) {
    var changes = { hp: hp }
    // Back above 0, the death saves are over.
    extras = hp.current > 0 ? Res.afterHp(c, hp, extras, false) : extras
    if (extras) changes.extras = extras
    save(Chars.replaceCharacter(root.characters, c.id, changes))
    // Several changes in a row go onto the sheet as one write.
    if (c.pdf !== "" && root.hpDirty.indexOf(c.id) < 0) root.hpDirty = root.hpDirty.concat([c.id])
    hpWriteTimer.restart()
  }

  // ---- Resources, hit dice and rests, kept in extras.table the way the
  // Character Keeper app keeps them, so both show the same.

  // A long rest: hit points, resources, and hit dice (all in the 2024 rules,
  // half in the 2014 ones).
  function restCharacter(id) {
    var c = characterById(id)
    if (!c) return
    var r = Res.rest(c, true)
    if (r.slots) r.back.push(strings.t("spells.slots"))
    if (r.exhaustion) r.back.push(strings.t("conditions.exhaustionBack"))
    setHp(c, Chars.longRest(c.hp), r.extras)
    setStatus(r.back.length > 0 ? strings.t("status.longRestBack").arg(c.name).arg(r.back.join(", "))
                                : strings.t("status.longRest").arg(c.name), false)
  }

  function shortRest(id) {
    var c = characterById(id)
    if (!c) return
    var r = Res.rest(c, false)
    if (r.slots) r.back.push(strings.t("spells.slots"))
    save(Chars.replaceCharacter(root.characters, c.id, { extras: r.extras }))
    setStatus(r.back.length > 0 ? strings.t("status.shortRestBack").arg(c.name).arg(r.back.join(", "))
                                : strings.t("status.shortRest").arg(c.name), false)
  }

  // Rolls one hit die with Constitution and heals by it (at least 1).
  function spendHitDie(id) {
    var c = characterById(id)
    if (!c) return
    var spend = Res.spendHitDie(c)
    if (!spend) {
      setStatus(strings.t("status.noHitDice").arg(c.name), false)
      return
    }
    if (!rollText(spend.notation, strings.t("roll.hitDie"))) return
    var healed = Chars.applyHpInput("+" + Math.max(1, root.lastRoll.total), c.hp)
    setHp(c, healed.ok ? healed.hp : c.hp, spend.extras)
  }

  // count 1 uses one, -1 gives one back.
  function useResource(id, name, count) {
    var c = characterById(id)
    if (!c) return
    var extras = Res.use(c, name, count)
    if (extras) save(Chars.replaceCharacter(root.characters, c.id, { extras: extras }))
  }

  function useResourceAt(index) {
    var c = root.selectedCharacter
    var all = c ? Res.list(c) : []
    if (index < all.length) useResource(c.id, all[index].name, 1)
  }

  function writeDirtyHp() {
    var ids = root.hpDirty
    root.hpDirty = []
    for (var i = 0; i < ids.length; i++) {
      var c = root.characterById(ids[i])
      if (c && !Chars.needsLevelUp(c)) root.queueWrite(c.id)
    }
  }

  Timer {
    id: hpWriteTimer
    interval: 2500
    onTriggered: root.writeDirtyHp()
  }

  function hpArgs(c) {
    return c.hp && c.hp.max > 0 ? ["--hp-current", String(c.hp.current), "--hp-temp", String(c.hp.temp)] : []
  }

  function queueStats(id) { queueJob({ kind: "stats", id: id }) }

  function ensureStats() {
    for (var i = 0; i < root.characters.length; i++) {
      var c = root.characters[i]
      if (c.pdf !== "" && !c.stats && !root.jobs.some(function(j) { return j.kind === "stats" && j.id === c.id }))
        queueStats(c.id)
    }
  }

  function stepCharacter(delta) {
    root.moveSelection(delta)
  }

  // ---- The Features tab: what the sheet's Features & Traits say, read
  // when the tab is shown (a new export shows straight away). Names only,
  // each opening to its description.

  // id → { pdf, sections, loading, failed }
  property var traits: ({})
  // "section/feature" keys of the features that are open.
  property var openFeatures: ({})
  property int featureIndex: 0

  function setTraits(id, entry) {
    var next = {}
    for (var k in root.traits) next[k] = root.traits[k]
    var old = next[id] || {}
    for (var key in entry) old[key] = entry[key]
    next[id] = old
    root.traits = next
  }

  function loadTraits() {
    var c = root.selectedCharacter
    if (!c || c.pdf === "") return
    var entry = root.traits[c.id]
    // Kept while it's read again, so the list doesn't blink.
    if (!entry || entry.pdf !== c.pdf) setTraits(c.id, { pdf: c.pdf, sections: [], failed: false })
    setTraits(c.id, { loading: true })
    queueJob({ kind: "traits", id: c.id })
  }
  onTabChanged: {
    if (tab === "features") loadTraits()
    if (tab === "spells") loadSpellbook()
  }
  onSelectedCharacterChanged: {
    root.featureIndex = 0
    root.spellIndex = 0
    settleFeatureIndex()
    if (tab === "features") loadTraits()
    if (tab === "spells") loadSpellbook()
  }
  onTraitsChanged: settleFeatureIndex()

  // On a feature, never on a section's title.
  function settleFeatureIndex() {
    var rows = featureRows(root.selectedCharacter)
    if (rows.length === 0) return
    root.featureIndex = Math.min(root.featureIndex, rows.length - 1)
    if (rows[root.featureIndex].kind !== "feature") moveFeature(1)
  }

  // The rows the tab shows, sections and features in order: the sheet's,
  // less those hidden in the Character Keeper app, then the character's own (added
  // there). A character without a sheet has the app's builder's instead.
  function featureRows(c) {
    var out = []
    if (!c) return out
    var entry = root.traits[c.id]
    var own = Chars.ownFeatures(c)
    var sections = entry && entry.pdf === c.pdf ? entry.sections || [] : []
    if (c.pdf === "") sections = [{ title: strings.t("features.builder"), features: Chars.builtFeatures(c) }]
    sections = sections.concat([{ title: strings.t("features.own"), features: own.features, own: true }])
    for (var i = 0; i < sections.length; i++) {
      var s = sections[i]
      var shown = []
      for (var j = 0; j < (s.features || []).length; j++) {
        var f = s.features[j]
        if (!s.own && f.name !== "" && own.hidden.indexOf(f.name) >= 0) continue
        shown.push({ kind: "feature", key: (s.own ? "own/" : i + "/") + j, feature: f })
      }
      if (shown.length === 0) continue
      if (s.title) out.push({ kind: "section", title: s.title })
      out = out.concat(shown)
    }
    return out
  }

  function moveFeature(dy) {
    var rows = featureRows(root.selectedCharacter)
    var i = root.featureIndex
    do { i += dy } while (i >= 0 && i < rows.length && rows[i].kind !== "feature")
    if (i >= 0 && i < rows.length) root.featureIndex = i
    Qt.callLater(root.revealFeature)
  }

  // Scrolls the panel so the highlighted feature is in view. The list is in
  // the panel's content, built apart from these functions, so it's asked.
  signal featureRevealRequested()
  function revealFeature() { root.featureRevealRequested() }

  function toggleFeature(key) {
    var next = {}
    for (var k in root.openFeatures) next[k] = root.openFeatures[k]
    if (next[key]) delete next[key]
    else next[key] = true
    root.openFeatures = next
  }

  // ---- The Spells tab: the sheet's spells by level (or the builder's, and
  // those added in the app), the slots to cast them with, and what each does,
  // looked up on the wiki when it's opened. Preparing them is the app's.

  // id → { pdf, book, loading, failed }
  property var spellbooks: ({})
  // spellKey → what its wiki page says, or { missing: true }; shared with
  // the app through the helper's cache.
  property var spellTexts: ({})
  property var spellLookups: ({})
  property var openSpells: ({})
  property int spellIndex: 0
  property bool onlyPrepared: false

  function setSpellbook(id, entry) {
    var next = {}
    for (var k in root.spellbooks) next[k] = root.spellbooks[k]
    var old = next[id] || {}
    for (var key in entry) old[key] = entry[key]
    next[id] = old
    root.spellbooks = next
  }

  function loadSpellbook() {
    var c = root.selectedCharacter
    if (!c || c.pdf === "") return
    var entry = root.spellbooks[c.id]
    if (!entry || entry.pdf !== c.pdf) setSpellbook(c.id, { pdf: c.pdf, book: null, failed: false })
    setSpellbook(c.id, { loading: true })
    queueJob({ kind: "spellbook", id: c.id })
  }

  function loadSpellText(spell) {
    var c = root.selectedCharacter
    var key = Chars.spellKey(spell.name)
    if (!c || key === "" || root.spellTexts[key] || root.spellLookups[key]) return
    var next = Object.assign({}, root.spellLookups)
    next[key] = true
    root.spellLookups = next
    queueJob({ kind: "spell", id: c.id, spell: String(spell.name).slice(0, 80), key: key, rules: Chars.rulesOf(c) })
  }

  function setSpellText(key, value) {
    var next = Object.assign({}, root.spellTexts)
    next[key] = value
    root.spellTexts = next
    var pending = Object.assign({}, root.spellLookups)
    delete pending[key]
    root.spellLookups = pending
  }

  readonly property var currentBook: {
    var c = root.selectedCharacter
    var entry = c ? root.spellbooks[c.id] : null
    return entry && c && entry.pdf === c.pdf ? entry.book : null
  }
  readonly property var currentSpells: Chars.spellsOf(root.selectedCharacter, root.currentBook, root.spellTexts)
  readonly property var currentSlots: root.selectedCharacter
      ? Res.spellSlots(root.selectedCharacter, root.currentBook ? root.currentBook.slots : null) : { slots: [], pact: null }
  readonly property bool currentPrepares: !!root.selectedCharacter && Res.preparesSpells(root.selectedCharacter)
  readonly property var currentPrepared: Chars.preparedNames(root.selectedCharacter, root.currentSpells)

  // Whether a spell needs preparing: with several classes, only one cast
  // through a class that prepares (by its source on the sheet, or the class
  // it was added for; the first class when nothing says).
  function needsPreparing(s) {
    var c = root.selectedCharacter
    if (!c || !Res.multiclassed(c)) return root.currentPrepares
    var key = Res.classKey(s["class"] || "") || Res.classKey(c.className)
    return ["cleric", "druid", "wizard", "paladin", "artificer"].indexOf(key) >= 0
  }

  function spellReady(s) {
    return !root.currentPrepares || !needsPreparing(s) || s.level === 0 || Chars.alwaysPrepared(s) || root.currentPrepared.indexOf(s.name.toLowerCase()) >= 0
  }

  // Titles for each level, and the spells under them.
  function spellRows() {
    var out = []
    var spells = root.currentSpells.filter(function(s) { return !root.onlyPrepared || root.spellReady(s) })
    var levels = []
    for (var i = 0; i < spells.length; i++) if (levels.indexOf(spells[i].level) < 0) levels.push(spells[i].level)
    levels.sort(function(a, b) { return (a < 0 ? 99 : a) - (b < 0 ? 99 : b) })
    for (var l = 0; l < levels.length; l++) {
      var level = levels[l]
      out.push({ kind: "section", title: level === 0 ? strings.t("spells.cantrips") : level > 0
                 ? strings.t("spells.level").arg(Commons.I18n.formatNumber(level)) : strings.t("spells.levelUnknown") })
      for (var j = 0; j < spells.length; j++)
        if (spells[j].level === level) out.push({ kind: "spell", key: level + "/" + spells[j].name + "/" + j, spell: spells[j] })
    }
    return out
  }
  readonly property var currentSpellRows: tab === "spells" ? spellRows() : []

  onCurrentSpellRowsChanged: {
    var rows = root.currentSpellRows
    if (rows.length === 0) return
    root.spellIndex = Math.min(root.spellIndex, rows.length - 1)
    if (rows[root.spellIndex].kind !== "spell") moveSpell(1)
  }
  // Spells known only by name: their level is on their wiki page.
  onCurrentSpellsChanged: {
    if (root.tab !== "spells") return
    for (var i = 0; i < root.currentSpells.length; i++)
      if (root.currentSpells[i].level < 0) loadSpellText(root.currentSpells[i])
  }
  onSpellIndexChanged: root.spellRevealRequested()

  function moveSpell(dy) {
    var rows = root.currentSpellRows
    var i = root.spellIndex
    do { i += dy } while (i >= 0 && i < rows.length && rows[i].kind !== "spell")
    if (i >= 0 && i < rows.length) root.spellIndex = i
  }

  function toggleSpell(row) {
    var next = Object.assign({}, root.openSpells)
    if (next[row.key]) delete next[row.key]
    else {
      next[row.key] = true
      loadSpellText(row.spell)
    }
    root.openSpells = next
    Qt.callLater(root.spellRevealRequested)
  }
  signal spellRevealRequested()

  // The ways a spell can be cast now: slots of its level or higher with
  // some left, the pact slot, and as a ritual without one.
  function castWays(s) {
    var ways = []
    if (!s || s.level <= 0) return ways
    var have = root.currentSlots
    for (var i = 0; i < have.slots.length; i++)
      if (have.slots[i].level >= s.level && have.slots[i].left > 0) ways.push({ slot: have.slots[i].level, left: have.slots[i].left })
    if (have.pact && have.pact.level >= s.level && have.pact.left > 0) ways.push({ slot: -1, level: have.pact.level, left: have.pact.left })
    if (Chars.isRitual(s)) ways.push({ slot: 0 })
    return ways
  }

  function castSpell(s, slot) {
    var c = root.selectedCharacter
    if (!c || !s) return
    var name = String(s.name).replace(/\s*\[[^\]]*\]\s*$/, "")
    if (s.level === 0) { setStatus(strings.t("spells.cantripCast").arg(name), false); return }
    if (slot === 0) { setStatus(strings.t("spells.ritualCast").arg(name), false); return }
    var extras = Res.useSlot(c, root.currentBook ? root.currentBook.slots : null, slot, 1)
    if (!extras) { setStatus(strings.t("spells.noSlot").arg(Commons.I18n.formatNumber(s.level)), true); return }
    save(Chars.replaceCharacter(root.characters, c.id, { extras: extras }))
    setStatus(slot < 0 ? strings.t("spells.pactCast").arg(name)
                       : strings.t("spells.slotCast").arg(name).arg(Commons.I18n.formatNumber(slot)), false)
  }

  // c: casts the highlighted spell with the lowest slot it can use.
  function castHighlighted() {
    var row = root.currentSpellRows[root.spellIndex]
    if (!row || row.kind !== "spell") return
    var ways = castWays(row.spell)
    if (row.spell.level > 0 && ways.length === 0) {
      setStatus(strings.t("spells.noSlot").arg(Commons.I18n.formatNumber(row.spell.level)), true)
      return
    }
    castSpell(row.spell, row.spell.level === 0 ? 0 : ways[0].slot)
  }

  // ---- Death saves and conditions.

  // A death save: rolled here, with a d20 in the dice history.
  function rollDeathSave() {
    var c = root.selectedCharacter
    if (!c || !Res.deathSaves(c).down) return
    if (!rollText("1d20", strings.t("roll.deathSave"))) return
    var r = Res.deathSave(c, root.lastRoll.total)
    if (!r) return
    if (r.hp) setHp(c, r.hp, r.extras)
    else save(Chars.replaceCharacter(root.characters, c.id, { extras: r.extras }))
    setStatus(strings.t("deathSave." + r.outcome).arg(Commons.I18n.formatNumber(root.lastRoll.total)), r.outcome === "two" || r.outcome === "failure")
  }

  function markDeathSave(success, count) {
    var c = root.selectedCharacter
    if (c) save(Chars.replaceCharacter(root.characters, c.id, { extras: Res.markDeathSave(c, success, count) }))
  }

  function toggleCondition(name) {
    var c = root.selectedCharacter
    var extras = c ? Res.toggleCondition(c, name) : null
    if (extras) save(Chars.replaceCharacter(root.characters, c.id, { extras: extras }))
  }

  function setExhaustion(level) {
    var c = root.selectedCharacter
    if (c) save(Chars.replaceCharacter(root.characters, c.id, { extras: Res.setExhaustion(c, level) }))
  }

  property bool editingConditions: false

  function useSlot(level, count) {
    var c = root.selectedCharacter
    if (!c) return
    var extras = Res.useSlot(c, root.currentBook ? root.currentBook.slots : null, level, count)
    if (extras) save(Chars.replaceCharacter(root.characters, c.id, { extras: extras }))
  }

  // The bar shows the last total for a moment after a roll, then goes back
  // to the bare die. Runs only after a roll.
  Timer {
    id: flashTimer
    interval: 6000
    onTriggered: root.flashText = ""
  }

  // ---- Characters: the store

  FileView {
    id: store
    path: root.storePath
    watchChanges: true
    printErrors: false
    atomicWrites: true
    onFileChanged: reload()
    onLoaded: {
      root.storeText = text()
      root.characters = Chars.parseStore(text(), root.dataDir)
      Qt.callLater(root.ensurePlans)
      Qt.callLater(root.ensureStats)
    }
    onLoadFailed: root.characters = []
  }

  // The same file, read on the spot just before a save, to see whether the
  // app saved since.
  FileView {
    id: storeNow
    path: root.storePath
    blockLoading: true
    watchChanges: false
    printErrors: false
  }

  // The Character Keeper app is a separate install; its button shows only when it's
  // there. Asked again each time the panel opens, so installing it later counts.
  property bool hasApp: false
  Component.onCompleted: appCheck.running = true
  Process {
    id: appCheck
    command: ["sh", "-c", "command -v charkeep"]
    onExited: function(exitCode) { root.hasApp = exitCode === 0 }
  }

  property string documentsDir: ""
  Process {
    id: documentsProc
    command: ["sh", "-c", "xdg-user-dir DOCUMENTS 2>/dev/null || true"]
    running: true
    stdout: StdioCollector { id: documentsOut }
    onExited: function(exitCode) {
      var dir = exitCode === 0 ? documentsOut.text.trim() : ""
      // xdg-user-dir answers with the home folder itself when no Documents
      // folder is set up; the list never goes loose in there.
      var home = Quickshell.env("HOME")
      if (dir === "" || dir.charAt(0) !== "/" || dir === home) dir = home + "/Documents"
      root.documentsDir = dir + "/CharKeep"
      moveProc.running = true
    }
  }

  // The list used to be hidden in ~/.local/share/omasheet. It is copied over
  // once, and the old file renamed so nothing goes on reading a stale copy.
  // The copy goes to a new file of its own first, then into place with a
  // rename that never replaces anything or follows a link there (mv -n -T);
  // only once it's there is the old file renamed. The paths are arguments,
  // never part of the script.
  Process {
    id: moveProc
    command: ["sh", "-c",
      'mkdir -p -- "$1" || exit 0\n' +
      'new="$1/characters.json"\n' +
      '{ [ -e "$new" ] || [ -L "$new" ] || [ ! -f "$2" ]; } && exit 0\n' +
      'tmp=$(mktemp -- "$1/.characters.XXXXXX") || exit 0\n' +
      'cp -- "$2" "$tmp" && mv -n -T -- "$tmp" "$new" 2>/dev/null\n' +
      'if [ -e "$tmp" ]; then rm -f -- "$tmp"; else mv -n -T -- "$2" "$2.old" 2>/dev/null; fi\n' +
      'exit 0',
      "sh", root.documentsDir, Quickshell.env("HOME") + "/.local/share/omasheet/characters.json"]
    onExited: root.documentsReady = true
  }

  // The file as last read or written here.
  property string storeText: ""

  function save(list) {
    // The Character Keeper app may have saved the list since it was read: read it
    // again now, and keep the app's changes to everything this save didn't
    // touch.
    var base = root.characters
    var read = root.storeText
    // A load of the list still under way would drop this write.
    store.waitForJob()
    storeNow.reload()
    storeNow.waitForJob()
    var now = storeNow.text()
    if (now !== read && now !== "")
      list = Chars.mergeStore(base, list, Chars.parseStore(now, root.dataDir))
    root.characters = list
    root.selectedIndex = Math.max(0, Math.min(root.selectedIndex, list.length - 1))
    var text = Chars.serializeStore(list, root.dataDir)
    root.storeText = text
    store.setText(text)
  }

  function characterById(id) {
    for (var i = 0; i < root.characters.length; i++) if (root.characters[i].id === id) return root.characters[i]
    return null
  }

  function setStatus(text, isError) {
    root.status = text
    root.statusIsError = !!isError
  }

  // What a character's field takes: XP for most, a level for milestone
  // characters.
  function applyXp(id, input) {
    var c = characterById(id)
    if (!c) return false
    if (c.milestone) {
      var lv = Chars.applyLevelInput(input, c.level)
      if (!lv.ok) return false
      updateProgress(c, { level: lv.level })
      return true
    }
    var parsed = Chars.applyXpInput(input, c.xp)
    if (!parsed.ok) return false
    updateProgress(c, { xp: parsed.xp })
    return true
  }

  function levelUp(id) {
    var c = characterById(id)
    if (c && c.milestone && c.level < 20) updateProgress(c, { level: c.level + 1 })
  }

  // Saves new XP or level, tells the table about a level change, and writes
  // the sheet when the character has one.
  function updateProgress(c, changes) {
    var next = {}
    for (var k in c) next[k] = c[k]
    for (var key in changes) next[key] = changes[key]
    var before = Chars.levelOf(c)
    var after = Chars.levelOf(next)
    save(Chars.replaceCharacter(root.characters, c.id, changes))

    if (after > before) {
      setStatus(strings.t("status.levelUp").arg(c.name).arg(Commons.I18n.formatNumber(after)), false)
      Quickshell.execDetached(["omarchy-notification-send", "-g", "󱅕",
        strings.t("notify.levelUp"),
        strings.t(c.pdf !== "" ? "notify.levelUpSheet" : "notify.levelUpBody").arg(c.name).arg(Commons.I18n.formatNumber(after))])
    } else if (after < before) {
      setStatus(strings.t("status.levelDown").arg(c.name).arg(Commons.I18n.formatNumber(after)), false)
    }

    syncSheet(c.id)
  }

  // A sheet behind on levels waits for its level-up; anything else (XP
  // within a level, a level taken away) is written straight away.
  function syncSheet(id) {
    var c = characterById(id)
    if (!c || c.pdf === "") return
    if (Chars.needsLevelUp(c)) {
      forgetPlan(id)
      queuePlan(id)
    } else {
      queueWrite(id)
    }
  }

  function setPlanEntry(id, value) {
    var next = {}
    for (var k in root.plans) next[k] = root.plans[k]
    if (value === undefined) delete next[id]
    else next[id] = value
    root.plans = next
  }

  function setHpChoice(id, value) {
    var next = {}
    for (var k in root.hpChoices) next[k] = root.hpChoices[k]
    if (value === undefined) delete next[id]
    else next[id] = value
    root.hpChoices = next
  }

  function forgetPlan(id) {
    setPlanEntry(id, undefined)
    setHpChoice(id, undefined)
  }

  // Plans for every pending level-up not yet looked at, e.g. after a restart.
  function ensurePlans() {
    for (var i = 0; i < root.characters.length; i++) {
      var c = root.characters[i]
      if (Chars.needsLevelUp(c) && root.plans[c.id] === undefined) queuePlan(c.id)
    }
  }

  function setRules(id, rules) {
    var c = characterById(id)
    if (!c || Chars.rulesOf(c) === rules) return
    save(Chars.replaceCharacter(root.characters, id, { rules: rules }))
    if (Chars.needsLevelUp(c)) { forgetPlan(id); queuePlan(id) }
  }

  function takeAverageHp(id) {
    var plan = root.plans[id]
    if (plan && plan.hitDie) setHpChoice(id, { gain: plan.hpAverage, rolled: false })
  }

  // Rolled in the tray, so the roll shows up there and in the bar like any other.
  function rollHp(id) {
    var plan = root.plans[id]
    if (!plan || !plan.hitDie || !root.rollText(plan.hpRoll)) return
    var levels = plan.to - plan.from
    setHpChoice(id, { gain: Math.max(levels, root.lastRoll.total), rolled: true })
  }

  function writeLevelUp(id) {
    var c = characterById(id)
    var plan = root.plans[id]
    if (!c || !plan || plan.loading) return
    if (plan.hitDie && !root.hpChoices[id]) return
    queueJob({ kind: "levelup", id: id })
  }

  // The reminders a plan carries, as lines to show.
  function reminderLines(plan) {
    var lines = []
    if (!plan || !plan.reminders) return lines
    for (var i = 0; i < plan.reminders.length; i++) {
      var r = plan.reminders[i]
      var level = Commons.I18n.formatNumber(r.level || 0)
      if (r.kind === "asi") lines.push(strings.t("remind.asi").arg(level))
      else if (r.kind === "subclass") lines.push(strings.t("remind.subclass").arg(level))
      else if (r.kind === "boon") lines.push(strings.t("remind.boon").arg(level))
      else if (r.kind === "spells") lines.push(strings.t("remind.spells").arg(level).arg(Chars.cleanText(r.name, 40)).arg(Chars.cleanText(r.from, 12)).arg(Chars.cleanText(r.to, 12)))
      else if (r.kind === "prof") lines.push(strings.t("remind.prof").arg("+" + r.from).arg("+" + r.to))
    }
    return lines
  }

  function featureLines(plan) {
    var lines = []
    if (!plan || !plan.levels) return lines
    for (var i = 0; i < plan.levels.length; i++) {
      var entry = plan.levels[i]
      var parts = (entry.features || []).map(function(n) { return Chars.cleanText(n, 80) })
      for (var j = 0; j < (entry.changes || []).length; j++) {
        var ch = entry.changes[j]
        parts.push(Chars.cleanText(ch.name, 40) + " " + Chars.cleanText(ch.from, 12) + " → " + Chars.cleanText(ch.to, 12))
      }
      if (parts.length > 0) lines.push(strings.t("levelup.levelLine").arg(Commons.I18n.formatNumber(entry.level)).arg(parts.join(" · ")))
    }
    var slots = (plan.slots || []).filter(function(n) { return n > 0 })
    if (slots.length > 0) lines.push(strings.t("levelup.slots").arg(slots.map(function(n) { return Commons.I18n.formatNumber(n) }).join(" / ")))
    return lines
  }

  readonly property bool anyByXp: root.characters.some(function(c) { return !c.milestone })
  readonly property bool anyMilestone: root.characters.some(function(c) { return c.milestone })

  // Party XP goes to everyone who levels by XP; milestone characters level
  // up together with levelUpAll.
  function awardParty(input) {
    if (!Chars.applyXpInput(input, 0).ok) return false
    var list = root.characters.slice()
    for (var i = 0; i < list.length; i++) {
      if (list[i].milestone) continue
      var c = characterById(list[i].id)
      updateProgress(c, { xp: Chars.applyXpInput(input, c.xp).xp })
    }
    return true
  }

  function levelUpAll() {
    var list = root.characters.slice()
    for (var i = 0; i < list.length; i++) if (list[i].milestone) levelUp(list[i].id)
  }

  function addManual(name, className) {
    var clean = Chars.cleanText(name, Chars.MAX_NAME)
    if (clean === "") return false
    var c = {
      id: Chars.makeId(clean, root.characters),
      name: clean,
      className: Chars.cleanText(className, Chars.MAX_CLASS),
      xp: 0,
      milestone: root.manualMilestone,
      level: 1,
      pdf: ""
    }
    save(root.characters.concat([c]))
    root.selectedIndex = root.characters.length - 1
    setStatus(strings.t("status.added").arg(c.name), false)
    return true
  }

  function removeCharacter(id) {
    if (root.confirmRemoveId !== id) {
      root.confirmRemoveId = id
      return
    }
    root.confirmRemoveId = ""
    save(Chars.removeCharacter(root.characters, id))
  }

  // The Character Keeper app takes level-ups with choices: an ability increase or a
  // feat, a subclass, spells.
  // An open window takes the character and comes to the front (the app
  // keeps one window per list); otherwise the app starts on it. The id goes
  // in as an argument, never into the script's text.
  // The bar's middle click: the app, on the character last looked at. With
  // no app installed, the panel opens to say so.
  function openSelectedInApp() {
    if (!root.hasApp) {
      open()
      setStatus(strings.t("status.noApp"), true)
      return
    }
    openInApp(root.selectedCharacter ? root.selectedCharacter.id : "")
  }

  function openInApp(id) {
    if (!root.hasApp) {
      setStatus(strings.t("status.noApp"), true)
      return
    }
    Quickshell.execDetached(["sh", "-c",
      "addr=$(hyprctl clients -j 2>/dev/null | jq -r '.[] | select(.class == \"charkeep\") | .address' | head -n1)\n" +
      "if [ -n \"$addr\" ]; then\n" +
      "  charkeep \"$1\" >/dev/null 2>&1\n" +
      "  hyprctl dispatch \"hl.dsp.focus({ window = \\\"address:$addr\\\" })\" >/dev/null 2>&1 || hyprctl dispatch focuswindow \"address:$addr\" >/dev/null 2>&1\n" +
      "elif command -v uwsm-app >/dev/null; then exec setsid uwsm-app -- charkeep \"$1\"\n" +
      "else exec setsid charkeep \"$1\"; fi",
      "sh", id || ""])
    root.close()
  }

  function openSheet(c) {
    if (c && c.pdf !== "") Quickshell.execDetached(["xdg-open", c.pdf])
  }

  // ---- Characters: the PDF helper. One job at a time, in order.

  function queueRead(pdf, linkId) {
    root.jobs = root.jobs.concat([{ kind: "read", pdf: pdf, linkId: linkId || "" }])
    runNextJob()
  }

  // A newer job of the same kind for the same character replaces one still
  // waiting.
  function queueJob(job) {
    var rest = root.jobs.filter(function(j) { return !(j.kind === job.kind && j.id === job.id) })
    root.jobs = rest.concat([job])
    runNextJob()
  }

  function queueWrite(id) { queueJob({ kind: "write", id: id }) }

  function queuePlan(id) {
    setPlanEntry(id, { loading: true })
    queueJob({ kind: "plan", id: id })
  }

  function progressArgs(c) {
    return c.milestone ? ["--milestone"] : ["--xp", String(c.xp)]
  }

  // A level-up here goes to the first class: its own levels for the plan,
  // and for a character with several classes the total and every class for
  // the sheet. (Another class is the app's to add.)
  function classSpan(c, total) {
    var classes = Res.classesOf(c)
    var gained = total - c.sheetLevel
    if (classes.length < 2) return { from: c.sheetLevel, to: total, extra: [] }
    var after = classes.map(function(e, i) { return e.name + " " + (i === 0 ? e.level + gained : e.level) }).join(" / ")
    return { from: classes[0].level, to: classes[0].level + gained,
             extra: ["--total", String(total), "--class-text", after] }
  }

  function runNextJob() {
    // With nothing left to write, a folder change waiting on it goes ahead.
    if (root.jobs.length === 0) { Qt.callLater(root.settleFolder); return }
    if (sheetProc.running) { retryJobs.restart(); return }
    var job = root.jobs[0]
    root.jobs = root.jobs.slice(1)

    if (job.kind === "read") {
      root.currentJob = job
      setStatus(strings.t("status.reading"), false)
      sheetProc.command = root.pythonCmd.concat([root.helperPath, "read", job.pdf])
    } else if (job.kind === "spell") {
      // What a spell does, from the wiki: a character without a sheet too.
      root.currentJob = job
      sheetProc.command = root.pythonCmd.concat([root.helperPath, "spell", job.spell, "--rules", job.rules])
    } else {
      var c = characterById(job.id)
      if (!c || c.pdf === "") { Qt.callLater(runNextJob); return }
      job.name = c.name
      job.level = Chars.levelOf(c)
      root.currentJob = job
      if (job.kind === "stats") {
        sheetProc.command = root.pythonCmd.concat([root.helperPath, "stats", c.pdf])
      } else if (job.kind === "traits") {
        job.pdf = c.pdf
        sheetProc.command = root.pythonCmd.concat([root.helperPath, "traits", c.pdf])
      } else if (job.kind === "spellbook") {
        job.pdf = c.pdf
        sheetProc.command = root.pythonCmd.concat([root.helperPath, "spellbook", c.pdf])
      } else if (job.kind === "plan") {
        setStatus(strings.t("status.planning").arg(c.className || c.name), false)
        var span = classSpan(c, job.level)
        sheetProc.command = root.pythonCmd.concat([root.helperPath, "plan", c.pdf,
          "--class", c.className, "--rules", Chars.rulesOf(c),
          "--from", String(span.from), "--to", String(span.to)])
      } else if (job.kind === "levelup") {
        var hp = root.hpChoices[c.id]
        var levels = classSpan(c, job.level)
        setStatus(strings.t("status.writing").arg(c.name), false)
        sheetProc.command = root.pythonCmd.concat([root.helperPath, "levelup", c.pdf,
          "--class", c.className, "--rules", Chars.rulesOf(c),
          "--from", String(levels.from), "--to", String(levels.to),
          "--hp-gain", String(hp ? hp.gain : 0)]).concat(progressArgs(c)).concat(levels.extra)
        // Gaining hit points raises the current ones as well as the maximum.
        if (c.hp && c.hp.max > 0 && hp)
          sheetProc.command = sheetProc.command.concat(["--hp-current", String(c.hp.current + hp.gain), "--hp-temp", String(c.hp.temp)])
      } else {
        setStatus(strings.t("status.writing").arg(c.name), false)
        sheetProc.command = root.pythonCmd.concat([root.helperPath, "write", c.pdf,
          "--level", String(job.level), "--class", Res.multiclassed(c) ? Res.classText(c) : c.className]).concat(progressArgs(c)).concat(hpArgs(c))
      }
    }
    sheetProc.running = true
  }

  Timer {
    id: retryJobs
    interval: 150
    onTriggered: root.runNextJob()
  }






  function errorText(code) {
    switch (code) {
    case "missing-pypdf": return strings.t("status.missingPypdf")
    case "not-found": return strings.t("status.notFound")
    case "no-form": return strings.t("status.noForm")
    case "no-matching-fields": return strings.t("status.noFields")
    case "unreadable": return strings.t("status.unreadable")
    case "write-failed": return strings.t("status.writeFailed")
    case "changed": return strings.t("status.changed")
    default: return strings.t("status.failed")
    }
  }

  function finishJob(output) {
    var job = root.currentJob
    root.currentJob = null
    var result = null
    try { result = JSON.parse(String(output || "").trim().split("\n").pop()) } catch (e) { result = null }

    if (!job) return
    if (job.kind === "spellbook") {
      var read = !!result && result.ok === true
      setSpellbook(job.id, read ? { pdf: job.pdf, book: Chars.normalizeSpellbook(result), loading: false, failed: false }
                                : { loading: false, failed: true })
      Qt.callLater(runNextJob)
      return
    }
    if (job.kind === "spell") {
      setSpellText(job.key, result && result.ok === true && result.spell ? Chars.normalizeSpellText(result.spell) : { missing: true })
      Qt.callLater(runNextJob)
      return
    }
    if (job.kind === "traits") {
      var ok = !!result && result.ok === true && Array.isArray(result.sections)
      setTraits(job.id, ok ? { pdf: job.pdf, sections: Chars.normalizeTraits(result.sections), loading: false, failed: false }
                           : { loading: false, failed: true })
      Qt.callLater(runNextJob)
      return
    }
    if (job.kind === "stats") {
      var owner = characterById(job.id)
      if (owner && result && result.ok && result.stats) {
        var stats = Chars.normalizeStats(result.stats)
        // The tracker keeps its own current HP once it has one; a fresh
        // character starts from what the sheet says.
        var fresh = !owner.hp || owner.hp.max <= 0
        var hp = fresh
          ? Chars.normalizeHp({ current: result.stats.currentHp, temp: result.stats.tempHp }, stats.maxHp)
          : Chars.normalizeHp(owner.hp, stats.maxHp !== null ? stats.maxHp : owner.hp.max)
        save(Chars.replaceCharacter(root.characters, owner.id, { stats: stats, hp: hp }))
      }
      Qt.callLater(runNextJob)
      return
    }
    if (!result || typeof result !== "object") {
      if (job.kind === "plan") setPlanEntry(job.id, { failed: true })
      setStatus(strings.t("status.failed"), true)
    } else if (!result.ok) {
      if (job.kind === "plan") setPlanEntry(job.id, { failed: true })
      setStatus(errorText(String(result.error || "")), true)
    } else if (job.kind === "read") {
      if (job.linkId !== "") {
        var target = characterById(job.linkId)
        if (target) {
          var sheetLevel = Number(result.level) || Chars.levelOf(target)
          var linked = { pdf: Chars.cleanPath(job.pdf), sheetLevel: Chars.clampLevel(sheetLevel) }
          if (result.rules === "2024" && target.rules === "") linked.rules = "2024"
          save(Chars.replaceCharacter(root.characters, target.id, linked))
          queueStats(target.id)
          syncSheet(target.id)
        }
      } else {
        var c = Chars.fromSheet({
          name: result.name,
          className: result.className,
          xp: Number(result.xp) || 0,
          milestone: result.milestone === true,
          level: Number(result.level) || 0,
          rules: result.rules
        }, job.pdf, root.characters)
        if (c.pdf === "") {
          setStatus(strings.t("status.notFound"), true)
        } else {
          save(root.characters.concat([c]))
          root.selectedIndex = root.characters.length - 1
          setStatus(strings.t("status.added").arg(c.name), false)
          queueStats(c.id)
        }
      }
    } else if (job.kind === "plan") {
      var current = characterById(job.id)
      // A plan for a level the character has since left is no use.
      if (current && Chars.levelOf(current) === job.level && result.plan) {
        setPlanEntry(job.id, result.plan)
        setStatus("", false)
      } else {
        forgetPlan(job.id)
      }
    } else {
      var skipped = Array.isArray(result.skipped) ? result.skipped : []
      var notes = Array.isArray(result.notes) ? result.notes : []
      var who = characterById(job.id)
      if (who && Chars.levelOf(who) === job.level) {
        var done = { sheetLevel: job.level }
        if (job.kind === "levelup") {
          var gained = root.hpChoices[job.id]
          if (gained && who.hp && who.hp.max > 0)
            done.hp = { max: who.hp.max + gained.gain, current: who.hp.current + gained.gain, temp: who.hp.temp }
        }
        save(Chars.replaceCharacter(root.characters, job.id, done))
        if (job.kind === "levelup") { forgetPlan(job.id); queueStats(job.id) }
      }
      var message = job.kind === "levelup"
        ? strings.t("status.leveledSheet").arg(job.name).arg(Commons.I18n.formatNumber(job.level))
        : strings.t("status.written").arg(job.name)
      if (skipped.indexOf("classLevel-multiclass") >= 0) message = strings.t("status.multiclass").arg(job.name)
      if (notes.indexOf("slots") >= 0 && result.plan && result.plan.slots)
        message += " " + strings.t("status.slotsByHand").arg(result.plan.slots.filter(function(n) { return n > 0 }).join(" / "))
      if (notes.indexOf("features") >= 0) message += " " + strings.t("status.featuresByHand")
      setStatus(message, false)
    }
    Qt.callLater(runNextJob)
  }

  // Answers are read when the output ends, not when the process exits:
  // the exit can arrive before the last of the output.
  Process {
    id: sheetProc
    stdout: StdioCollector {
      waitForEnd: true
      onStreamFinished: root.finishJob(text)
    }
  }

  // The desktop file chooser. Its answer adds a character, or links a sheet
  // to the character `linkTargetId` names.
  function pickSheet(linkId) {
    if (pickProc.running) return
    root.linkTargetId = linkId || ""
    pickProc.command = ["omarchy-file-select", "--title", strings.t("pick.title"), "--extensions", "pdf"]
    pickProc.running = true
  }

  Process {
    id: pickProc
    stdout: StdioCollector {
      waitForEnd: true
      // Nothing picked prints nothing.
      onStreamFinished: {
        var path = Chars.cleanPath(String(text || "").split("\n")[0])
        if (path !== "") root.queueRead(path, root.linkTargetId)
        root.linkTargetId = ""
      }
    }
  }

  function moveSelection(dy) {
    if (root.characters.length === 0) return
    root.selectedIndex = Math.max(0, Math.min(root.characters.length - 1, root.selectedIndex + dy))
    root.confirmRemoveId = ""
  }

  readonly property var selectedCharacter: root.characters.length > 0
    ? root.characters[Math.max(0, Math.min(root.selectedIndex, root.characters.length - 1))]
    : null

  // ---- The panel

  KeyboardPanel {
    id: panel
    anchorItem: root.anchorItem
    owner: root.barIdentity
    bar: root.bar
    open: root.opened
    centerOnBar: false
    focusTarget: panel.loadedContent
    contentWidth: panel.fittedContentWidth(Style.space(500))
    contentHeight: panel.fittedContentHeight(panel.loadedContentHeight)

    content: PanelKeyCatcher {
      id: keys
      anchors.fill: parent
      implicitHeight: mainColumn.implicitHeight
      // Typing into a field leaves the keys to the field.
      blocked: root.editingXpId !== "" || root.addingManual || typedField.activeFocus || partyField.activeFocus || hpField.activeFocus || folderField.activeFocus

      onMoveRequested: function(dx, dy) {
        var order = ["dice", "characters", "sheet", "features", "spells", "settings"]
        if (dx !== 0) root.tab = order[Math.max(0, Math.min(order.length - 1, order.indexOf(root.tab) + (dx > 0 ? 1 : -1)))]
        else if (root.tab === "features") root.moveFeature(dy)
        else if (root.tab === "spells") root.moveSpell(dy)
        else if (root.tab !== "dice" && root.tab !== "settings") root.moveSelection(dy)
      }
      onActivateRequested: {
        if (root.tab === "dice") root.rollPool()
        else if (root.tab === "sheet") hpField.forceActiveFocus()
        else if (root.tab === "spells") {
          var spellRow = root.currentSpellRows[root.spellIndex]
          if (spellRow && spellRow.kind === "spell") root.toggleSpell(spellRow)
        }
        else if (root.tab === "features") {
          var row = root.featureRows(root.selectedCharacter)[root.featureIndex]
          if (row && row.kind === "feature") {
            root.toggleFeature(row.key)
            Qt.callLater(root.revealFeature)
          }
        }
        else if (root.tab === "characters" && root.selectedCharacter) root.editingXpId = root.selectedCharacter.id
      }
      onCloseRequested: root.close()
      onTabRequested: function(direction) { root.switchPanel(direction) }
      onTextKey: function(t) {
        if (root.tab === "dice") {
          var digit = "1234567".indexOf(t)
          if (digit >= 0) root.addDieAt(digit)
          else if (t === "+" || t === "=") root.stepModifier(1)
          else if (t === "-") root.stepModifier(-1)
          else if (t === "a" || t === "A") root.toggleMode("adv")
          else if (t === "s" || t === "S") root.toggleMode("dis")
          else if (t === "r" || t === "R") root.rollPool()
          else if (t === "x" || t === "X") root.clearPool()
          else if (t === "/") typedField.forceActiveFocus()
          else if (t === "z" || t === "Z") root.rollScores()
        } else if (root.tab === "spells") {
          var spc = root.selectedCharacter
          if (!spc) return
          if (t === "c" || t === "C") root.castHighlighted()
          else if (t === "v" || t === "V") { if (root.currentPrepares) root.onlyPrepared = !root.onlyPrepared }
          else if (t === "e" || t === "E") root.openInApp(spc.id)
          else if (t === "[") root.stepCharacter(-1)
          else if (t === "]") root.stepCharacter(1)
        } else if (root.tab === "features") {
          var fc = root.selectedCharacter
          if (!fc) return
          if (t === "e" || t === "E") root.openInApp(fc.id)
          else if (t === "[") root.stepCharacter(-1)
          else if (t === "]") root.stepCharacter(1)
        } else if (root.tab === "sheet") {
          var sc = root.selectedCharacter
          if (!sc) return
          if (t === "h" || t === "H") hpField.forceActiveFocus()
          else if (t === "l" || t === "L") root.restCharacter(sc.id)
          else if (t === "e" || t === "E") root.openInApp(sc.id)
          else if (t === "r" || t === "R") root.shortRest(sc.id)
          else if (t === "d" || t === "D") root.spendHitDie(sc.id)
          else if ("123456789".indexOf(t) >= 0) root.useResourceAt("123456789".indexOf(t))
          else if (t === "i" || t === "I") root.rollCheck(strings.t("roll.initiative"), Chars.statsOf(sc) ? Chars.statsOf(sc).initiative || 0 : 0)
          else if (t === "a" || t === "A") root.mode = root.mode === "adv" ? "normal" : "adv"
          else if (t === "s" || t === "S") root.mode = root.mode === "dis" ? "normal" : "dis"
          else if (t === "0") root.rollDeathSave()
          else if (t === "k" || t === "K") root.editingConditions = !root.editingConditions
        } else {
          var c = root.selectedCharacter
          if (t === "n" || t === "N") root.pickSheet("")
          else if (!c) return
          else if (t === "p" || t === "P") { if (c.pdf !== "") root.queueWrite(c.id) }
          else if (t === "o" || t === "O") root.openSheet(c)
          else if (t === "e" || t === "E") root.openInApp(c.id)
        }
      }

      Flickable {
        id: scroller
        anchors.fill: parent
        contentWidth: width
        contentHeight: mainColumn.implicitHeight
        clip: true
        boundsBehavior: Flickable.StopAtBounds
        interactive: contentHeight > height

      Column {
        id: mainColumn
        width: scroller.width
        spacing: Style.space(12)

        // ---- Tabs, and the rules the dice follow.
        Item {
          width: parent.width
          height: tabs.implicitHeight

          ButtonGroup {
            id: tabs
            anchors.left: parent.left
            anchors.verticalCenter: parent.verticalCenter
            foreground: root.fg
            fontFamily: root.fontFamily
            focusable: false
            value: root.tab
            // Five tabs don't fit with every name: the open one says its
            // name, the others show it as a tooltip.
            options: [
              { value: "dice", label: strings.t("tab.dice"), icon: "󱅕" },
              { value: "characters", label: strings.t("tab.characters"), icon: "󰡉" },
              { value: "sheet", label: strings.t("tab.sheet"), icon: "󰈙" },
              { value: "features", label: strings.t("tab.features"), icon: "\u{F0EBE}" },
              { value: "spells", label: strings.t("tab.spells"), icon: "\u{F1844}" },
              { value: "settings", label: strings.t("tab.settings"), icon: "\u{F0493}" }
            ].map(function(o) {
              return root.tab === o.value ? o : { value: o.value, label: "", icon: o.icon, tooltip: o.label }
            })
            onChanged: function(v) { root.tab = v }
          }

          Button {
            objectName: "openAppButton"
            anchors.right: parent.right
            anchors.verticalCenter: parent.verticalCenter
            visible: root.hasApp
            iconText: "\u{F03CC}"
            tooltipText: strings.t("app.openTip")
            bordered: true
            foreground: root.fg
            fontFamily: root.fontFamily
            onClicked: root.openInApp(root.selectedCharacter ? root.selectedCharacter.id : "")
          }
        }

        // =================================================================
        // Dice
        // =================================================================
        Column {
          id: diceTab
          visible: root.tab === "dice"
          width: parent.width
          spacing: Style.space(12)

          // ---- Hero: the last total, or the die waiting.
          Item {
            id: hero
            width: parent.width
            height: (root.showScores ? scoresRow.implicitHeight : heroColumn.implicitHeight) + Style.space(8)

            // A fresh roll lands with a small settle, so a repeat of the same
            // total still reads as a new roll.
            property real settle: 1
            Connections {
              target: root
              function onRollSerialChanged() { settleAnim.restart() }
            }
            SequentialAnimation {
              id: settleAnim
              PropertyAction { target: hero; property: "settle"; value: 0 }
              NumberAnimation {
                target: hero; property: "settle"; to: 1
                duration: Style.duration(180)
                easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut
              }
            }

            // Six ability scores, each with its modifier.
            Row {
              id: scoresRow
              visible: root.showScores
              anchors.horizontalCenter: parent.horizontalCenter
              spacing: Style.space(4)
              opacity: 0.35 + 0.65 * hero.settle
              scale: 0.96 + 0.04 * hero.settle

              Repeater {
                model: root.showScores ? root.abilityScores : []
                Column {
                  required property var modelData
                  width: Math.floor((hero.width - scoresRow.spacing * 5) / 6)
                  spacing: Style.space(2)
                  PlainText {
                    anchors.horizontalCenter: parent.horizontalCenter
                    text: Commons.I18n.formatNumber(modelData.total)
                    color: root.fg
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.display
                    font.bold: true
                  }
                  PlainText {
                    anchors.horizontalCenter: parent.horizontalCenter
                    text: (modelData.mod >= 0 ? "+" : "−") + Commons.I18n.formatNumber(Math.abs(modelData.mod))
                    color: root.dimFg
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.bodySmall
                  }
                }
              }
            }

            Column {
              id: heroColumn
              visible: !root.showScores
              anchors.horizontalCenter: parent.horizontalCenter
              spacing: Style.space(4)
              opacity: 0.35 + 0.65 * hero.settle
              scale: 0.96 + 0.04 * hero.settle

              PlainText {
                id: heroTotal
                anchors.horizontalCenter: parent.horizontalCenter
                text: root.lastRoll ? Commons.I18n.formatNumber(root.lastRoll.total) : "󱅕"
                color: root.lastOutcome === "outcome.crit"
                  ? Commons.Color.accent
                  : (root.lastOutcome === "outcome.fumble" ? Commons.Color.urgent : root.fg)
                font.family: root.fontFamily
                font.pixelSize: 52
                font.bold: true
              }

              PlainText {
                anchors.horizontalCenter: parent.horizontalCenter
                visible: root.lastOutcome !== ""
                text: root.lastOutcome !== "" ? strings.t(root.lastOutcome).toUpperCase() : ""
                color: heroTotal.color
                font.family: root.fontFamily
                font.pixelSize: Style.font.bodySmall
                font.letterSpacing: 1
                font.bold: true
              }

              PlainText {
                anchors.horizontalCenter: parent.horizontalCenter
                width: Math.min(implicitWidth, diceTab.width)
                horizontalAlignment: Text.AlignHCenter
                elide: Text.ElideRight
                text: root.lastRoll
                  ? (root.lastLabel !== "" ? root.lastLabel + "   " : "") + root.lastRoll.notation + "   " + Dice.breakdown(root.lastRoll)
                  : strings.t("dice.empty")
                color: root.dimFg
                font.family: root.fontFamily
                font.pixelSize: Style.font.bodySmall
              }
            }
          }

          PanelSeparator { foreground: root.fg }

          // ---- The dice. Click adds one, right click takes one away.
          Row {
            id: diceRow
            width: parent.width
            spacing: Style.space(4)

            Repeater {
              model: Dice.DIE_SIDES

              Button {
                required property var modelData
                required property int index
                readonly property int count: root.pool[modelData] || 0
                width: Math.floor((diceRow.width - diceRow.spacing * (Dice.DIE_SIDES.length - 1)) / Dice.DIE_SIDES.length)
                horizontalPadding: Style.space(4)
                fontSize: Style.font.bodySmall
                iconText: root.dieGlyphs[modelData]
                text: (count > 0 ? Commons.I18n.formatNumber(count) : "") + "d" + (modelData === 100 ? "%" : Commons.I18n.formatNumber(modelData))
                selected: count > 0
                bordered: true
                foreground: root.fg
                fontFamily: root.fontFamily
                tooltipText: Commons.I18n.formatNumber(index + 1) + " · " + strings.t("dice.addTip")
                onClicked: root.addDie(modelData, 1)
                onRightClicked: root.addDie(modelData, -1)
              }
            }
          }

          // ---- Modifier, and advantage for 5e.
          Item {
            width: parent.width
            height: Math.max(modRow.implicitHeight, modeGroup.implicitHeight)

            Row {
              id: modRow
              anchors.left: parent.left
              anchors.verticalCenter: parent.verticalCenter
              spacing: Style.space(4)

              PlainText {
                anchors.verticalCenter: parent.verticalCenter
                rightPadding: Style.space(4)
                text: strings.t("dice.modifier").toUpperCase()
                color: root.dimFg
                font.family: root.fontFamily
                font.pixelSize: Style.font.caption
                font.letterSpacing: 1
              }

              PanelActionButton {
                anchors.verticalCenter: parent.verticalCenter
                iconText: "󰍴"
                tooltipText: strings.t("dice.lessTip")
                foreground: root.fg
                fontFamily: root.fontFamily
                onClicked: root.stepModifier(-1)
              }

              PlainText {
                anchors.verticalCenter: parent.verticalCenter
                width: Style.space(34)
                horizontalAlignment: Text.AlignHCenter
                text: (root.modifier > 0 ? "+" : (root.modifier < 0 ? "−" : "")) + Commons.I18n.formatNumber(Math.abs(root.modifier))
                color: root.fg
                font.family: root.fontFamily
                font.pixelSize: Style.font.title
                font.bold: root.modifier !== 0
              }

              PanelActionButton {
                anchors.verticalCenter: parent.verticalCenter
                iconText: "󰐕"
                tooltipText: strings.t("dice.moreTip")
                foreground: root.fg
                fontFamily: root.fontFamily
                onClicked: root.stepModifier(1)
              }
            }

            ButtonGroup {
              id: modeGroup
              anchors.right: parent.right
              anchors.verticalCenter: parent.verticalCenter
              foreground: root.fg
              fontFamily: root.fontFamily
              fontSize: Style.font.bodySmall
              focusable: false
              value: root.mode
              options: [
                { value: "normal", label: strings.t("mode.normal") },
                { value: "adv", label: strings.t("mode.adv") },
                { value: "dis", label: strings.t("mode.dis") }
              ]
              onChanged: function(v) { root.mode = v }
            }
          }

          // ---- Roll the pool, or clear it.
          Row {
            width: parent.width
            spacing: Style.space(6)

            Button {
              id: rollButton
              width: parent.width - clearButton.width - scoresButton.width - parent.spacing * 2
              iconText: "󰝮"
              text: strings.t("dice.rollPool").arg(root.poolNotation)
              selected: true
              bordered: true
              foreground: root.fg
              fontFamily: root.fontFamily
              onClicked: root.rollPool()
            }

            Button {
              id: scoresButton
              iconText: "󰋘"
              text: strings.t("scores.button")
              tooltipText: strings.t("scores.tip")
              bordered: true
              foreground: root.fg
              fontFamily: root.fontFamily
              onClicked: root.rollScores()
            }

            Button {
              id: clearButton
              text: strings.t("dice.clear")
              bordered: true
              foreground: root.fg
              fontFamily: root.fontFamily
              onClicked: root.clearPool()
            }
          }

          // ---- Any roll, typed.
          Column {
            width: parent.width
            spacing: Style.space(4)

            TextField {
              id: typedField
              width: parent.width
              placeholderText: strings.t("dice.typePlaceholder")
              foreground: root.fg
              font.family: root.fontFamily
              onAccepted: {
                if (root.rollText(text)) text = ""
              }
              onTextChanged: root.typedError = ""
              Keys.onEscapePressed: function(event) {
                text = ""
                root.typedError = ""
                root.focusKeys()
                event.accepted = true
              }
            }

            PlainText {
              visible: root.typedError !== ""
              text: root.typedError
              color: Commons.Color.urgent
              font.family: root.fontFamily
              font.pixelSize: Style.font.bodySmall
            }
          }

          // ---- The last rolls. Click one to roll it again.
          Column {
            width: parent.width
            spacing: Style.space(2)
            visible: root.history.length > 0

            PanelSectionHeader {
              text: strings.t("dice.history")
              foreground: root.fg
              fontFamily: root.fontFamily
            }

            Repeater {
              model: root.history

              Rectangle {
                id: historyRow
                required property var modelData
                required property int index
                width: parent.width
                height: Style.space(24)
                radius: Style.cornerRadius
                color: historyMouse.containsMouse ? Style.hoverFillFor(root.fg, Commons.Color.accent) : "transparent"
                opacity: index === 0 ? 1 : 0.75

                PlainText {
                  id: historyNotation
                  anchors.left: parent.left
                  anchors.leftMargin: Style.space(6)
                  anchors.verticalCenter: parent.verticalCenter
                  width: Style.space(120)
                  elide: Text.ElideRight
                  text: historyRow.modelData.label || historyRow.modelData.notation
                  color: root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.bodySmall
                }

                PlainText {
                  anchors.left: historyNotation.right
                  anchors.right: historyTotal.left
                  anchors.leftMargin: Style.space(8)
                  anchors.rightMargin: Style.space(8)
                  anchors.verticalCenter: parent.verticalCenter
                  elide: Text.ElideRight
                  text: historyRow.modelData.breakdown + (historyRow.modelData.outcome !== "" ? "  · " + strings.t(historyRow.modelData.outcome) : "")
                  color: root.dimFg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.caption
                }

                PlainText {
                  id: historyTotal
                  anchors.right: parent.right
                  anchors.rightMargin: Style.space(6)
                  anchors.verticalCenter: parent.verticalCenter
                  text: Commons.I18n.formatNumber(historyRow.modelData.total)
                  color: root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.body
                  font.bold: true
                }

                MouseArea {
                  id: historyMouse
                  anchors.fill: parent
                  hoverEnabled: true
                  cursorShape: Qt.PointingHandCursor
                  onClicked: historyRow.modelData.notation !== ""
                    ? root.rollText(historyRow.modelData.notation, historyRow.modelData.label)
                    : root.rollScores()
                }
              }
            }
          }

          PlainText {
            width: parent.width
            wrapMode: Text.WordWrap
            text: strings.t("dice.keys")
            color: Qt.darker(root.fg, 2)
            font.family: root.fontFamily
            font.pixelSize: Style.font.caption
          }
        }

        // =================================================================
        // Characters
        // =================================================================
        Column {
          id: charTab
          visible: root.tab === "characters"
          width: parent.width
          spacing: Style.space(8)

          PlainText {
            visible: root.characters.length === 0
            width: parent.width
            topPadding: Style.space(10)
            bottomPadding: Style.space(10)
            wrapMode: Text.WordWrap
            horizontalAlignment: Text.AlignHCenter
            text: strings.t("chars.empty")
            color: root.dimFg
            font.family: root.fontFamily
            font.pixelSize: Style.font.body
          }

          Repeater {
            model: root.characters

            BorderSurface {
              id: card
              required property var modelData
              required property int index
              readonly property var c: modelData
              readonly property int level: Chars.levelOf(c)
              readonly property int next: Chars.nextThreshold(level)
              readonly property bool isSelected: index === root.selectedIndex
              readonly property bool editing: root.editingXpId === c.id
              readonly property bool pending: Chars.needsLevelUp(c)
              readonly property var plan: root.plans[c.id]
              readonly property bool planReady: !!plan && !plan.loading && !plan.failed
              readonly property var hp: root.hpChoices[c.id]

              width: charTab.width
              height: cardColumn.implicitHeight + Style.space(16)
              radius: Style.spacing.labelGap
              color: isSelected ? Style.selectedFillFor(root.fg, Commons.Color.accent) : "transparent"
              borderSpec: Border.controlSpec(isSelected ? "selected" : "normal", root.fg, Commons.Color.accent)

              MouseArea {
                anchors.fill: parent
                onClicked: { root.selectedIndex = card.index; root.confirmRemoveId = "" }
              }

              Column {
                id: cardColumn
                anchors.left: parent.left
                anchors.right: parent.right
                anchors.top: parent.top
                anchors.margins: Style.space(8)
                anchors.leftMargin: card.borderLeft + Style.space(10)
                anchors.rightMargin: card.borderRight + Style.space(6)
                spacing: Style.space(6)

                Item {
                  width: parent.width
                  height: Math.max(nameColumn.implicitHeight, actions.implicitHeight, cardPortrait.height)

                  CharacterPortrait {
                    id: cardPortrait
                    anchors.left: parent.left
                    anchors.verticalCenter: parent.verticalCenter
                    size: Style.space(36)
                    pictures: Chars.picturesOf(card.c, root.dataDir)
                  }

                  Column {
                    id: nameColumn
                    anchors.left: cardPortrait.right
                    anchors.leftMargin: cardPortrait.visible ? Style.space(8) : 0
                    anchors.right: actions.left
                    anchors.rightMargin: Style.space(8)
                    anchors.verticalCenter: parent.verticalCenter
                    spacing: Style.space(2)

                    PlainText {
                      width: parent.width
                      elide: Text.ElideRight
                      text: card.c.name
                      color: root.fg
                      font.family: root.fontFamily
                      font.pixelSize: Style.font.subtitle
                      font.bold: true
                    }

                    PlainText {
                      width: parent.width
                      elide: Text.ElideRight
                      text: root.classLine(card.c)
                        + (card.c.pdf === "" ? " · " + strings.t("chars.noSheet") : "")
                      color: root.dimFg
                      font.family: root.fontFamily
                      font.pixelSize: Style.font.bodySmall
                    }
                  }

                  Row {
                    id: actions
                    anchors.right: parent.right
                    anchors.verticalCenter: parent.verticalCenter
                    spacing: Style.space(2)

                    PanelActionButton {
                      iconText: card.c.milestone ? "󰁝" : "󰐕"
                      tooltipText: card.c.milestone ? strings.t("chars.levelUp") : strings.t("chars.addXp")
                      foreground: root.fg
                      fontFamily: root.fontFamily
                      onClicked: {
                        root.selectedIndex = card.index
                        if (card.c.milestone) root.levelUp(card.c.id)
                        else root.editingXpId = card.editing ? "" : card.c.id
                      }
                    }
                    PanelActionButton {
                      visible: card.c.pdf !== ""
                      iconText: "󰓦"
                      tooltipText: strings.t("chars.sync")
                      foreground: root.fg
                      fontFamily: root.fontFamily
                      onClicked: root.queueWrite(card.c.id)
                    }
                    PanelActionButton {
                      iconText: card.c.pdf !== "" ? "󰈦" : "󰩍"
                      tooltipText: card.c.pdf !== "" ? strings.t("chars.openSheet") : strings.t("chars.linkSheet")
                      foreground: root.fg
                      fontFamily: root.fontFamily
                      onClicked: card.c.pdf !== "" ? root.openSheet(card.c) : root.pickSheet(card.c.id)
                    }
                    PanelActionButton {
                      iconText: "󰆴"
                      tooltipText: root.confirmRemoveId === card.c.id ? strings.t("chars.removeConfirm") : strings.t("chars.remove")
                      foreground: root.confirmRemoveId === card.c.id ? Commons.Color.urgent : root.fg
                      fontFamily: root.fontFamily
                      onClicked: root.removeCharacter(card.c.id)
                    }
                  }
                }

                // XP toward the next level.
                Item {
                  width: parent.width
                  height: Math.max(xpLabel.implicitHeight, Style.space(8))

                  Rectangle {
                    id: xpTrack
                    anchors.left: parent.left
                    anchors.right: xpLabel.left
                    anchors.rightMargin: Style.space(10)
                    anchors.verticalCenter: parent.verticalCenter
                    height: Style.space(6)
                    radius: Style.cornerRadius > 0 ? height / 2 : 0
                    color: Qt.rgba(root.fg.r, root.fg.g, root.fg.b, 0.12)

                    Rectangle {
                      width: Math.round(parent.width * (card.c.milestone ? card.level / 20 : Chars.levelProgress(card.c.xp)))
                      height: parent.height
                      radius: parent.radius
                      color: Style.selectedStateColor(root.fg, Commons.Color.accent)
                      Behavior on width { NumberAnimation { duration: Style.duration(180); easing.type: Easing.OutCubic } }
                    }
                  }

                  PlainText {
                    id: xpLabel
                    anchors.right: parent.right
                    anchors.verticalCenter: parent.verticalCenter
                    text: card.c.milestone
                      ? strings.t("chars.milestone")
                      : card.next < 0
                      ? strings.t("chars.xpMax").arg(Commons.I18n.formatNumber(card.c.xp))
                      : strings.t("chars.xpOf").arg(Commons.I18n.formatNumber(card.c.xp)).arg(Commons.I18n.formatNumber(card.next))
                    color: root.fg
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.bodySmall
                  }
                }

                TextField {
                  id: xpField
                  visible: card.editing
                  width: parent.width
                  placeholderText: card.c.milestone ? strings.t("chars.levelPlaceholder") : strings.t("chars.xpPlaceholder")
                  foreground: root.fg
                  font.family: root.fontFamily
                  onVisibleChanged: if (visible) { text = ""; forceActiveFocus() }
                  onAccepted: {
                    if (root.applyXp(card.c.id, text)) {
                      root.editingXpId = ""
                      root.focusKeys()
                    }
                  }
                  Keys.onEscapePressed: function(event) {
                    root.editingXpId = ""
                    root.focusKeys()
                    event.accepted = true
                  }
                }

                // ---- A level-up waiting to go onto the sheet.
                Column {
                  visible: card.pending
                  width: parent.width
                  spacing: Style.space(6)

                  PanelSeparator { foreground: root.fg }

                  Item {
                    width: parent.width
                    height: Math.max(levelUpTitle.implicitHeight, rulesGroup.implicitHeight)

                    PlainText {
                      id: levelUpTitle
                      anchors.left: parent.left
                      anchors.verticalCenter: parent.verticalCenter
                      text: strings.t("levelup.title").arg(Commons.I18n.formatNumber(card.c.sheetLevel)).arg(Commons.I18n.formatNumber(card.level)).toUpperCase()
                      color: Commons.Color.accent
                      font.family: root.fontFamily
                      font.pixelSize: Style.font.caption
                      font.letterSpacing: 1
                      font.bold: true
                    }

                    ButtonGroup {
                      id: rulesGroup
                      anchors.right: parent.right
                      anchors.verticalCenter: parent.verticalCenter
                      foreground: root.fg
                      fontFamily: root.fontFamily
                      fontSize: Style.font.caption
                      focusable: false
                      value: Chars.rulesOf(card.c)
                      options: [
                        { value: "2014", label: strings.t("levelup.rules2014"), tooltip: strings.t("levelup.rulesTip") },
                        { value: "2024", label: strings.t("levelup.rules2024"), tooltip: strings.t("levelup.rulesTip") }
                      ]
                      onChanged: function(v) { root.setRules(card.c.id, v) }
                    }
                  }

                  PlainText {
                    visible: !card.planReady
                    width: parent.width
                    wrapMode: Text.WordWrap
                    text: card.plan && card.plan.failed ? strings.t("levelup.failed") : strings.t("levelup.loading")
                    color: card.plan && card.plan.failed ? Commons.Color.urgent : root.dimFg
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.bodySmall
                  }

                  Repeater {
                    model: card.planReady ? root.featureLines(card.plan) : []
                    PlainText {
                      required property var modelData
                      width: parent.width
                      wrapMode: Text.WordWrap
                      text: modelData
                      color: root.fg
                      font.family: root.fontFamily
                      font.pixelSize: Style.font.bodySmall
                    }
                  }

                  PlainText {
                    visible: card.planReady && card.plan.wiki !== ""
                    width: parent.width
                    wrapMode: Text.WordWrap
                    text: card.planReady && card.plan.wiki === "unknown-class" ? strings.t("levelup.noWikiClass") : strings.t("levelup.noWiki")
                    color: root.dimFg
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.bodySmall
                  }

                  Repeater {
                    model: card.planReady ? root.reminderLines(card.plan) : []
                    PlainText {
                      required property var modelData
                      width: parent.width
                      wrapMode: Text.WordWrap
                      text: "󰀦 " + modelData
                      color: root.fg
                      font.family: root.fontFamily
                      font.pixelSize: Style.font.bodySmall
                    }
                  }

                  // Hit points: the fixed average, or a roll in the tray.
                  Row {
                    visible: card.planReady && !!card.plan.hitDie
                    width: parent.width
                    spacing: Style.space(6)

                    Button {
                      text: card.planReady && card.plan.hitDie ? strings.t("levelup.average").arg(Commons.I18n.formatNumber(card.plan.hpAverage)) : ""
                      selected: !!card.hp && !card.hp.rolled
                      bordered: true
                      foreground: root.fg
                      fontFamily: root.fontFamily
                      fontSize: Style.font.bodySmall
                      onClicked: root.takeAverageHp(card.c.id)
                    }

                    Button {
                      iconText: "󰝮"
                      text: card.planReady && card.plan.hitDie ? strings.t("levelup.roll").arg(card.plan.hpRoll) : ""
                      selected: !!card.hp && card.hp.rolled
                      bordered: true
                      foreground: root.fg
                      fontFamily: root.fontFamily
                      fontSize: Style.font.bodySmall
                      onClicked: root.rollHp(card.c.id)
                    }

                    PlainText {
                      anchors.verticalCenter: parent.verticalCenter
                      visible: !!card.hp
                      text: card.hp ? strings.t("levelup.hpGain").arg(Commons.I18n.formatNumber(card.hp.gain)) : ""
                      color: Commons.Color.accent
                      font.family: root.fontFamily
                      font.pixelSize: Style.font.body
                      font.bold: true
                    }
                  }

                  PlainText {
                    visible: card.planReady && ((card.plan.hpExtraFrom || []).length > 0 || !card.plan.conKnown)
                    width: parent.width
                    wrapMode: Text.WordWrap
                    text: !card.planReady ? ""
                      : !card.plan.conKnown ? strings.t("levelup.noCon")
                      : strings.t("levelup.hpExtra").arg("+" + card.plan.hpExtraPerLevel).arg((card.plan.hpExtraFrom || []).map(function(n) { return Chars.cleanText(n, 30) }).join(", "))
                    color: root.dimFg
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.caption
                  }

                  Row {
                    spacing: Style.space(6)

                    Button {
                      visible: card.planReady
                      iconText: "󰈦"
                      text: strings.t("levelup.write")
                      selected: true
                      bordered: true
                      enabled: card.planReady && (!card.plan.hitDie || !!card.hp)
                      opacity: enabled ? 1 : 0.45
                      foreground: root.fg
                      fontFamily: root.fontFamily
                      onClicked: root.writeLevelUp(card.c.id)
                    }

                    Button {
                      visible: root.hasApp
                      iconText: "󱅕"
                      text: strings.t("levelup.app")
                      tooltipText: strings.t("levelup.appTip")
                      bordered: true
                      foreground: root.fg
                      fontFamily: root.fontFamily
                      onClicked: root.openInApp(card.c.id)
                    }

                    Button {
                      visible: !!card.plan && !!card.plan.failed
                      iconText: "󰑐"
                      text: strings.t("levelup.retry")
                      bordered: true
                      foreground: root.fg
                      fontFamily: root.fontFamily
                      onClicked: root.queuePlan(card.c.id)
                    }

                    Button {
                      visible: card.planReady && !!card.plan.url
                      iconText: "󰏌"
                      text: strings.t("levelup.wiki")
                      bordered: true
                      foreground: root.fg
                      fontFamily: root.fontFamily
                      onClicked: if (/^https:\/\/dnd(5e|2024)\.wikidot\.com\//.test(card.plan.url)) Quickshell.execDetached(["xdg-open", card.plan.url])
                    }
                  }
                }
              }
            }
          }

          // ---- XP for the whole party at once.
          Row {
            visible: root.characters.length > 1
            width: parent.width
            spacing: Style.space(8)

            PlainText {
              anchors.verticalCenter: parent.verticalCenter
              text: strings.t("chars.party").toUpperCase()
              color: root.dimFg
              font.family: root.fontFamily
              font.pixelSize: Style.font.caption
              font.letterSpacing: 1
            }

            Button {
              id: levelAllButton
              visible: root.anyMilestone
              anchors.verticalCenter: parent.verticalCenter
              iconText: "󰁝"
              text: strings.t("chars.levelUpAll")
              bordered: true
              foreground: root.fg
              fontFamily: root.fontFamily
              onClicked: root.levelUpAll()
            }

            TextField {
              id: partyField
              visible: root.anyByXp
              width: parent.width - x
              placeholderText: strings.t("chars.partyPlaceholder")
              foreground: root.fg
              font.family: root.fontFamily
              onAccepted: {
                if (root.awardParty(text)) { text = ""; root.focusKeys() }
              }
              Keys.onEscapePressed: function(event) { text = ""; root.focusKeys(); event.accepted = true }
            }
          }

          // ---- A character without a sheet.
          Row {
            visible: root.addingManual
            width: parent.width
            spacing: Style.space(6)

            ButtonGroup {
              id: levelingGroup
              anchors.verticalCenter: parent.verticalCenter
              foreground: root.fg
              fontFamily: root.fontFamily
              fontSize: Style.font.bodySmall
              focusable: false
              value: root.manualMilestone ? "milestone" : "xp"
              options: [
                { value: "xp", label: strings.t("chars.byXp") },
                { value: "milestone", label: strings.t("chars.byMilestone") }
              ]
              onChanged: function(v) { root.manualMilestone = v === "milestone" }
            }

            TextField {
              id: nameField
              width: (parent.width - levelingGroup.width - parent.spacing * 2) * 0.55
              placeholderText: strings.t("chars.namePlaceholder")
              foreground: root.fg
              font.family: root.fontFamily
              onVisibleChanged: if (visible) { text = ""; forceActiveFocus() }
              onAccepted: classField.forceActiveFocus()
              Keys.onEscapePressed: function(event) { root.addingManual = false; root.focusKeys(); event.accepted = true }
            }

            TextField {
              id: classField
              width: (parent.width - levelingGroup.width - parent.spacing * 2) * 0.45
              placeholderText: strings.t("chars.classPlaceholder")
              foreground: root.fg
              font.family: root.fontFamily
              onVisibleChanged: if (visible) text = ""
              onAccepted: {
                if (root.addManual(nameField.text, text)) { root.addingManual = false; root.focusKeys() }
                else nameField.forceActiveFocus()
              }
              Keys.onEscapePressed: function(event) { root.addingManual = false; root.focusKeys(); event.accepted = true }
            }
          }

          Row {
            spacing: Style.space(6)

            Button {
              iconText: "󰈦"
              text: strings.t("chars.addFromPdf")
              bordered: true
              selected: root.characters.length === 0
              foreground: root.fg
              fontFamily: root.fontFamily
              onClicked: root.pickSheet("")
            }

            Button {
              iconText: "󰀔"
              text: strings.t("chars.addManual")
              bordered: true
              foreground: root.fg
              fontFamily: root.fontFamily
              onClicked: root.addingManual = !root.addingManual
            }
          }

          PlainText {
            visible: root.status !== ""
            width: parent.width
            wrapMode: Text.WordWrap
            text: root.status
            color: root.statusIsError ? Commons.Color.urgent : root.fg
            font.family: root.fontFamily
            font.pixelSize: Style.font.bodySmall
          }

          PlainText {
            width: parent.width
            wrapMode: Text.WordWrap
            text: strings.t("chars.keys")
            color: Qt.darker(root.fg, 2)
            font.family: root.fontFamily
            font.pixelSize: Style.font.caption
          }
        }

        // =================================================================
        // Sheet: hit points, and rolls with the character's numbers
        // =================================================================
        Column {
          id: sheetTab
          visible: root.tab === "sheet"
          width: parent.width
          spacing: Style.space(10)

          readonly property var c: root.selectedCharacter
          readonly property var st: Chars.statsOf(c)
          readonly property var hp: c ? c.hp : null
          readonly property var dice: c ? Res.hitDice(c) : null
          // Not "resources": every item has a property by that name.
          readonly property var resourceList: c ? Res.list(c) : []
          readonly property real buttonGap: Style.space(4)

          function sign(n) { return (n >= 0 ? "+" : "−") + Commons.I18n.formatNumber(Math.abs(n)) }
          function profMark(p) { return p === 2 ? " ◆" : (p >= 1 ? " ●" : (p === 0.5 ? " ◐" : "")) }

          PlainText {
            visible: !sheetTab.c
            width: parent.width
            topPadding: Style.space(10)
            bottomPadding: Style.space(10)
            wrapMode: Text.WordWrap
            horizontalAlignment: Text.AlignHCenter
            text: strings.t("sheet.noCharacter")
            color: root.dimFg
            font.family: root.fontFamily
          }

          // ---- Who, and the last roll.
          Item {
            visible: !!sheetTab.c
            width: parent.width
            height: Math.max(whoColumn.implicitHeight, sheetResult.implicitHeight)

            Row {
              id: whoRow
              anchors.left: parent.left
              anchors.verticalCenter: parent.verticalCenter
              spacing: Style.space(2)

              PanelActionButton {
                anchors.verticalCenter: parent.verticalCenter
                visible: root.characters.length > 1
                iconText: Commons.I18n.rightToLeft ? "󰅂" : "󰅁"
                tooltipText: strings.t("sheet.previous")
                foreground: root.fg
                fontFamily: root.fontFamily
                onClicked: root.stepCharacter(-1)
              }

              CharacterPortrait {
                anchors.verticalCenter: parent.verticalCenter
                size: Style.space(44)
                pictures: Chars.picturesOf(sheetTab.c, root.dataDir)
              }
              Item { width: Style.space(6); height: 1; visible: Chars.picturesOf(sheetTab.c, root.dataDir).token !== "" }

              Column {
                id: whoColumn
                anchors.verticalCenter: parent.verticalCenter
                PlainText {
                  text: sheetTab.c ? sheetTab.c.name : ""
                  color: root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.title
                  font.bold: true
                }
                PlainText {
                  text: sheetTab.c ? root.classLine(sheetTab.c) : ""
                  color: root.dimFg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.bodySmall
                }
              }

              PanelActionButton {
                anchors.verticalCenter: parent.verticalCenter
                visible: root.characters.length > 1
                iconText: Commons.I18n.rightToLeft ? "󰅁" : "󰅂"
                tooltipText: strings.t("sheet.next")
                foreground: root.fg
                fontFamily: root.fontFamily
                onClicked: root.stepCharacter(1)
              }
            }

            Column {
              id: sheetResult
              anchors.right: parent.right
              anchors.verticalCenter: parent.verticalCenter
              anchors.left: whoRow.right
              anchors.leftMargin: Style.space(10)
              opacity: 0.35 + 0.65 * hero.settle

              PlainText {
                anchors.right: parent.right
                text: root.lastRoll ? Commons.I18n.formatNumber(root.lastRoll.total) : ""
                color: heroTotal.color
                font.family: root.fontFamily
                font.pixelSize: Style.font.displayLarge
                font.bold: true
              }
              PlainText {
                anchors.right: parent.right
                width: Math.min(implicitWidth, parent.width)
                horizontalAlignment: Text.AlignRight
                elide: Text.ElideLeft
                text: root.lastRoll ? (root.lastLabel !== "" ? root.lastLabel + " · " : "") + Dice.breakdown(root.lastRoll)
                  + (root.lastOutcome !== "" ? " · " + strings.t(root.lastOutcome) : "") : ""
                color: root.dimFg
                font.family: root.fontFamily
                font.pixelSize: Style.font.caption
              }
            }
          }

          // ---- Hit points.
          Column {
            visible: !!sheetTab.c
            width: parent.width
            spacing: Style.space(6)

            Item {
              width: parent.width
              height: hpNumbers.implicitHeight

              Row {
                id: hpNumbers
                anchors.left: parent.left
                spacing: Style.space(8)

                PlainText {
                  anchors.baseline: hpNow.baseline
                  text: strings.t("sheet.hp").toUpperCase()
                  color: root.dimFg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.caption
                  font.letterSpacing: 1
                }
                PlainText {
                  id: hpNow
                  text: sheetTab.hp ? Commons.I18n.formatNumber(sheetTab.hp.current) : ""
                  color: sheetTab.hp && sheetTab.hp.max > 0 && sheetTab.hp.current <= sheetTab.hp.max / 4 ? Commons.Color.urgent : root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.display
                  font.bold: true
                }
                PlainText {
                  anchors.baseline: hpNow.baseline
                  text: sheetTab.hp && sheetTab.hp.max > 0 ? "/ " + Commons.I18n.formatNumber(sheetTab.hp.max) : strings.t("sheet.noMax")
                  color: root.dimFg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.body
                }
                PlainText {
                  anchors.baseline: hpNow.baseline
                  visible: !!sheetTab.hp && sheetTab.hp.temp > 0
                  text: sheetTab.hp ? strings.t("sheet.temp").arg(Commons.I18n.formatNumber(sheetTab.hp.temp)) : ""
                  color: Commons.Color.accent
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.body
                  font.bold: true
                }
                PlainText {
                  anchors.baseline: hpNow.baseline
                  visible: !!sheetTab.hp && sheetTab.hp.max > 0 && sheetTab.hp.current === 0
                  text: strings.t("sheet.down")
                  color: Commons.Color.urgent
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.bodySmall
                  font.bold: true
                }
              }

              PlainText {
                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                text: sheetTab.st ? [
                    sheetTab.st.ac !== null ? strings.t("sheet.ac").arg(Commons.I18n.formatNumber(sheetTab.st.ac)) : "",
                    sheetTab.st.passive !== null ? strings.t("sheet.passive").arg(Commons.I18n.formatNumber(sheetTab.st.passive)) : "",
                    sheetTab.st.spellDc !== null ? strings.t("sheet.spellDc").arg(Commons.I18n.formatNumber(sheetTab.st.spellDc)) : ""
                  ].filter(function(x) { return x !== "" }).join(" · ") : ""
                color: root.dimFg
                font.family: root.fontFamily
                font.pixelSize: Style.font.bodySmall
              }
            }

            Rectangle {
              visible: !!sheetTab.hp && sheetTab.hp.max > 0
              width: parent.width
              height: Style.space(6)
              radius: Style.cornerRadius > 0 ? height / 2 : 0
              color: Qt.rgba(root.fg.r, root.fg.g, root.fg.b, 0.12)

              Rectangle {
                width: sheetTab.hp && sheetTab.hp.max > 0 ? Math.round(parent.width * Math.min(1, sheetTab.hp.current / sheetTab.hp.max)) : 0
                height: parent.height
                radius: parent.radius
                color: hpNow.color === Commons.Color.urgent ? Commons.Color.urgent : Style.selectedStateColor(root.fg, Commons.Color.accent)
                Behavior on width { NumberAnimation { duration: Style.duration(180); easing.type: Easing.OutCubic } }
              }
            }

            Row {
              width: parent.width
              spacing: Style.space(6)

              TextField {
                id: hpField
                width: parent.width - restButton.width - parent.spacing
                placeholderText: strings.t("sheet.hpPlaceholder")
                foreground: root.fg
                font.family: root.fontFamily
                onAccepted: {
                  if (sheetTab.c && root.applyHp(sheetTab.c.id, text)) text = ""
                }
                Keys.onEscapePressed: function(event) { text = ""; root.focusKeys(); event.accepted = true }
              }

              Button {
                id: restButton
                iconText: "󰒲"
                text: strings.t("sheet.longRest")
                tooltipText: strings.t("sheet.longRestTip")
                bordered: true
                foreground: root.fg
                fontFamily: root.fontFamily
                onClicked: if (sheetTab.c) root.restCharacter(sheetTab.c.id)
              }
            }

            // ---- Hit dice and a short rest.
            Item {
              visible: !!sheetTab.dice && sheetTab.dice.die > 0
              width: parent.width
              height: Math.max(hitDiceText.implicitHeight, restButtons.implicitHeight)

              PlainText {
                id: hitDiceText
                anchors.left: parent.left
                anchors.right: restButtons.left
                anchors.rightMargin: Style.space(8)
                anchors.verticalCenter: parent.verticalCenter
                text: sheetTab.dice ? strings.t("sheet.hitDice").arg(Commons.I18n.formatNumber(sheetTab.dice.left))
                                        .arg(Commons.I18n.formatNumber(sheetTab.dice.total)).arg(sheetTab.dice.text) : ""
                color: sheetTab.dice && sheetTab.dice.left === 0 ? Commons.Color.urgent : root.dimFg
                font.family: root.fontFamily
                font.pixelSize: Style.font.bodySmall
                elide: Text.ElideRight
              }

              Row {
                id: restButtons
                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                spacing: Style.space(6)

                Button {
                  iconText: "󱅕"
                  text: strings.t("sheet.hitDie")
                  tooltipText: strings.t("sheet.hitDieTip")
                  enabled: !!sheetTab.dice && sheetTab.dice.left > 0
                  opacity: enabled ? 1 : 0.4
                  bordered: true
                  foreground: root.fg
                  fontFamily: root.fontFamily
                  fontSize: Style.font.bodySmall
                  onClicked: if (sheetTab.c) root.spendHitDie(sheetTab.c.id)
                }
                Button {
                  iconText: "\u{F0176}"
                  text: strings.t("sheet.shortRest")
                  tooltipText: strings.t("sheet.shortRestTip")
                  bordered: true
                  foreground: root.fg
                  fontFamily: root.fontFamily
                  fontSize: Style.font.bodySmall
                  onClicked: if (sheetTab.c) root.shortRest(sheetTab.c.id)
                }
              }
            }
          }

          // ---- Death saves, at 0 hit points.
          Item {
            objectName: "deathSaves"
            readonly property var saves: sheetTab.c ? Res.deathSaves(sheetTab.c) : { down: false }
            visible: saves.down
            width: parent.width
            height: deathRow.implicitHeight

            Row {
              id: deathRow
              anchors.left: parent.left
              anchors.verticalCenter: parent.verticalCenter
              spacing: Style.space(10)
              PlainText {
                anchors.verticalCenter: parent.verticalCenter
                text: parent.parent.saves.dead ? strings.t("deathSave.dead")
                    : parent.parent.saves.stable ? strings.t("deathSave.stable") : strings.t("deathSave.title")
                color: parent.parent.saves.dead ? Commons.Color.urgent : root.fg
                font.family: root.fontFamily
                font.pixelSize: Style.font.bodySmall
                font.bold: true
              }
              Repeater {
                model: [true, false]
                Row {
                  id: saveGroup
                  required property var modelData
                  readonly property int count: saveGroup.modelData ? deathRow.parent.saves.success : deathRow.parent.saves.fail
                  anchors.verticalCenter: parent.verticalCenter
                  spacing: Style.space(3)
                  PlainText {
                    anchors.verticalCenter: parent.verticalCenter
                    text: strings.t(saveGroup.modelData ? "deathSave.successes" : "deathSave.failures")
                    color: root.dimFg
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.caption
                  }
                  Repeater {
                    model: 3
                    Rectangle {
                      required property int index
                      readonly property bool marked: index < saveGroup.count
                      anchors.verticalCenter: parent.verticalCenter
                      width: Style.space(10)
                      height: width
                      radius: width / 2
                      color: marked ? (saveGroup.modelData ? Style.selectedStateColor(root.fg, Commons.Color.accent) : Commons.Color.urgent)
                                    : Qt.rgba(root.fg.r, root.fg.g, root.fg.b, 0.15)
                      MouseArea {
                        anchors.fill: parent
                        cursorShape: Qt.PointingHandCursor
                        onClicked: root.markDeathSave(saveGroup.modelData, parent.marked ? -1 : 1)
                      }
                    }
                  }
                }
              }
            }
            Button {
              anchors.right: parent.right
              anchors.verticalCenter: parent.verticalCenter
              visible: !parent.saves.stable && !parent.saves.dead
              text: strings.t("deathSave.roll")
              tooltipText: strings.t("deathSave.tip")
              bordered: true
              foreground: root.fg
              fontFamily: root.fontFamily
              fontSize: Style.font.bodySmall
              onClicked: root.rollDeathSave()
            }
          }

          // ---- Conditions and exhaustion: the ones on, with what they do;
          // k shows them all to switch.
          Column {
            objectName: "conditions"
            readonly property var on: sheetTab.c ? Res.conditionsOf(sheetTab.c) : []
            readonly property int exhaustion: sheetTab.c ? Res.exhaustionOf(sheetTab.c) : 0
            visible: !!sheetTab.c
            width: parent.width
            spacing: Style.space(4)

            Item {
              width: parent.width
              height: Math.max(conditionsHeader.implicitHeight, conditionsButton.implicitHeight)
              PanelSectionHeader {
                id: conditionsHeader
                anchors.left: parent.left
                anchors.verticalCenter: parent.verticalCenter
                text: strings.t("conditions.title")
                foreground: root.fg
                fontFamily: root.fontFamily
              }
              Button {
                id: conditionsButton
                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                text: root.editingConditions ? strings.t("conditions.done") : strings.t("conditions.change")
                bordered: true
                foreground: root.fg
                fontFamily: root.fontFamily
                fontSize: Style.font.caption
                onClicked: root.editingConditions = !root.editingConditions
              }
            }
            PlainText {
              visible: parent.on.length === 0 && parent.exhaustion === 0 && !root.editingConditions
              width: parent.width
              wrapMode: Text.WordWrap
              text: strings.t("conditions.none")
              color: root.dimFg
              font.family: root.fontFamily
              font.pixelSize: Style.font.caption
            }
            Repeater {
              model: root.editingConditions ? [] : parent.on.concat(parent.exhaustion > 0 ? ["@exhaustion"] : [])
              PlainText {
                required property var modelData
                width: parent.width
                wrapMode: Text.WordWrap
                text: modelData === "@exhaustion"
                      ? strings.t("conditions.exhaustion").arg(Commons.I18n.formatNumber(parent.exhaustion)) + " — " + Res.exhaustionText(sheetTab.c)
                      : modelData + " — " + Res.conditionText(modelData, sheetTab.c)
                color: root.fg
                font.family: root.fontFamily
                font.pixelSize: Style.font.caption
              }
            }
            // All of them, to switch on or off, and exhaustion's level.
            Flow {
              visible: root.editingConditions
              width: parent.width
              spacing: Style.space(4)
              Repeater {
                model: Res.CONDITIONS
                Button {
                  required property var modelData
                  readonly property bool isOn: parent.parent.on.indexOf(modelData.name) >= 0
                  text: modelData.name
                  tooltipText: Res.conditionText(modelData.name, sheetTab.c)
                  bordered: true
                  active: isOn
                  foreground: root.fg
                  fontFamily: root.fontFamily
                  fontSize: Style.font.caption
                  onClicked: root.toggleCondition(modelData.name)
                }
              }
              Row {
                spacing: Style.space(4)
                PlainText {
                  anchors.verticalCenter: parent.verticalCenter
                  text: strings.t("conditions.exhaustion").arg(Commons.I18n.formatNumber(parent.parent.parent.exhaustion))
                  color: root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.caption
                }
                Button {
                  text: "−"
                  bordered: true
                  enabled: parent.parent.parent.exhaustion > 0
                  opacity: enabled ? 1 : 0.4
                  foreground: root.fg
                  fontFamily: root.fontFamily
                  fontSize: Style.font.caption
                  onClicked: root.setExhaustion(parent.parent.parent.exhaustion - 1)
                }
                Button {
                  text: "+"
                  bordered: true
                  enabled: parent.parent.parent.exhaustion < 6
                  opacity: enabled ? 1 : 0.4
                  foreground: root.fg
                  fontFamily: root.fontFamily
                  fontSize: Style.font.caption
                  onClicked: root.setExhaustion(parent.parent.parent.exhaustion + 1)
                }
              }
            }
          }

          // ---- Class resources: Second Wind, Rage, Grit, and the app's own.
          Column {
            visible: sheetTab.resourceList.length > 0
            width: parent.width
            spacing: Style.space(4)

            PanelSectionHeader {
              text: strings.t("sheet.resources")
              foreground: root.fg
              fontFamily: root.fontFamily
            }

            Repeater {
              model: sheetTab.resourceList

              Item {
                id: resourceRow
                required property var modelData
                required property int index
                width: sheetTab.width
                height: Math.max(resourceName.implicitHeight, resourceButtons.implicitHeight)

                PlainText {
                  id: resourceName
                  anchors.left: parent.left
                  anchors.right: resourceBoxes.visible ? resourceBoxes.left : resourceCount.left
                  anchors.rightMargin: Style.space(8)
                  anchors.verticalCenter: parent.verticalCenter
                  text: (resourceRow.index < 9 ? (resourceRow.index + 1) + "  " : "") + resourceRow.modelData.name
                  color: root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.bodySmall
                  elide: Text.ElideRight
                }

                // A box for each use, while there are few enough to count.
                Row {
                  id: resourceBoxes
                  visible: resourceRow.modelData.max <= 10
                  anchors.right: resourceCount.left
                  anchors.rightMargin: Style.space(8)
                  anchors.verticalCenter: parent.verticalCenter
                  spacing: Style.space(3)
                  Repeater {
                    model: resourceRow.modelData.max
                    Rectangle {
                      required property int index
                      width: Style.space(9)
                      height: width
                      radius: Math.min(2, Style.cornerRadius)
                      color: index < resourceRow.modelData.left ? Style.selectedStateColor(root.fg, Commons.Color.accent)
                                                                : Qt.rgba(root.fg.r, root.fg.g, root.fg.b, 0.15)
                    }
                  }
                }

                PlainText {
                  id: resourceCount
                  anchors.right: resourceButtons.left
                  anchors.rightMargin: Style.space(8)
                  anchors.verticalCenter: parent.verticalCenter
                  text: Commons.I18n.formatNumber(resourceRow.modelData.left) + " / " + Commons.I18n.formatNumber(resourceRow.modelData.max)
                  color: resourceRow.modelData.left === 0 ? Commons.Color.urgent : root.dimFg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.bodySmall
                }

                Row {
                  id: resourceButtons
                  anchors.right: parent.right
                  anchors.verticalCenter: parent.verticalCenter
                  spacing: Style.space(4)

                  Button {
                    id: useButton
                    text: strings.t("sheet.use")
                    tooltipText: strings.t("recharge." + resourceRow.modelData.recharge)
                    enabled: resourceRow.modelData.left > 0
                    opacity: enabled ? 1 : 0.4
                    bordered: true
                    foreground: root.fg
                    fontFamily: root.fontFamily
                    fontSize: Style.font.bodySmall
                    onClicked: if (sheetTab.c) root.useResource(sheetTab.c.id, resourceRow.modelData.name, 1)
                  }
                  Button {
                    iconText: "\u{F054C}"
                    tooltipText: strings.t("sheet.giveBack")
                    enabled: resourceRow.modelData.used > 0
                    opacity: enabled ? 1 : 0.4
                    height: useButton.height
                    bordered: true
                    foreground: root.fg
                    fontFamily: root.fontFamily
                    fontSize: Style.font.bodySmall
                    onClicked: if (sheetTab.c) root.useResource(sheetTab.c.id, resourceRow.modelData.name, -1)
                  }
                }
              }
            }
          }

          PlainText {
            visible: !!sheetTab.c && !sheetTab.st
            width: parent.width
            wrapMode: Text.WordWrap
            text: sheetTab.c && sheetTab.c.pdf !== "" ? strings.t("sheet.loading") : strings.t("sheet.noStats")
            color: root.dimFg
            font.family: root.fontFamily
            font.pixelSize: Style.font.bodySmall
          }

          // ---- Advantage applies to every roll below.
          Item {
            visible: !!sheetTab.c
            width: parent.width
            height: sheetMode.implicitHeight

            PlainText {
              anchors.left: parent.left
              anchors.verticalCenter: parent.verticalCenter
              text: sheetTab.st && sheetTab.st.speed !== "" ? strings.t("sheet.speed").arg(sheetTab.st.speed) : ""
              color: root.dimFg
              font.family: root.fontFamily
              font.pixelSize: Style.font.bodySmall
              width: parent.width - sheetMode.width - Style.space(10)
              elide: Text.ElideRight
            }

            ButtonGroup {
              id: sheetMode
              anchors.right: parent.right
              foreground: root.fg
              fontFamily: root.fontFamily
              fontSize: Style.font.bodySmall
              focusable: false
              value: root.mode
              options: [
                { value: "normal", label: strings.t("mode.normal") },
                { value: "adv", label: strings.t("mode.adv") },
                { value: "dis", label: strings.t("mode.dis") }
              ]
              onChanged: function(v) { root.mode = v }
            }
          }

          // ---- Ability checks and saving throws, one column per ability.
          Column {
            visible: !!sheetTab.c
            width: parent.width
            spacing: Style.space(4)

            PanelSectionHeader {
              text: strings.t("sheet.abilities")
              foreground: root.fg
              fontFamily: root.fontFamily
            }

            Row {
              spacing: sheetTab.buttonGap
              Repeater {
                model: Chars.ABILITIES
                Button {
                  required property var modelData
                  readonly property int bonus: Chars.abilityMod(sheetTab.st, modelData)
                  width: Math.floor((sheetTab.width - sheetTab.buttonGap * 5) / 6)
                  horizontalPadding: Style.space(4)
                  text: strings.t("ability." + modelData) + " " + sheetTab.sign(bonus)
                  tooltipText: strings.t("roll.check").arg(strings.t("abilityName." + modelData))
                    + (sheetTab.st && sheetTab.st.abilities[modelData] && sheetTab.st.abilities[modelData].score !== null
                       ? " · " + Commons.I18n.formatNumber(sheetTab.st.abilities[modelData].score) : "")
                  bordered: true
                  foreground: root.fg
                  fontFamily: root.fontFamily
                  fontSize: Style.font.bodySmall
                  onClicked: root.rollCheck(strings.t("roll.check").arg(strings.t("abilityName." + modelData)), bonus)
                }
              }
            }

            Row {
              spacing: sheetTab.buttonGap
              Repeater {
                model: Chars.ABILITIES
                Button {
                  required property var modelData
                  readonly property int bonus: Chars.saveBonus(sheetTab.st, modelData)
                  readonly property real prof: sheetTab.st && sheetTab.st.saves[modelData] ? sheetTab.st.saves[modelData].prof : 0
                  width: Math.floor((sheetTab.width - sheetTab.buttonGap * 5) / 6)
                  horizontalPadding: Style.space(4)
                  text: strings.t("sheet.saveShort") + " " + sheetTab.sign(bonus) + sheetTab.profMark(prof)
                  tooltipText: strings.t("roll.save").arg(strings.t("abilityName." + modelData))
                  selected: prof > 0
                  bordered: true
                  foreground: root.fg
                  fontFamily: root.fontFamily
                  fontSize: Style.font.bodySmall
                  onClicked: root.rollCheck(strings.t("roll.save").arg(strings.t("abilityName." + modelData)), bonus)
                }
              }
            }
          }

          // ---- Skills.
          Column {
            visible: !!sheetTab.c
            width: parent.width
            spacing: Style.space(4)

            PanelSectionHeader {
              text: strings.t("sheet.skills")
              foreground: root.fg
              fontFamily: root.fontFamily
            }

            Grid {
              columns: 3
              spacing: sheetTab.buttonGap
              Repeater {
                model: Chars.SKILLS
                Button {
                  required property var modelData
                  readonly property int bonus: Chars.skillBonus(sheetTab.st, modelData[0])
                  readonly property real prof: sheetTab.st && sheetTab.st.skills[modelData[0]] ? sheetTab.st.skills[modelData[0]].prof : 0
                  width: Math.floor((sheetTab.width - sheetTab.buttonGap * 2) / 3)
                  leftAlign: true
                  horizontalPadding: Style.space(6)
                  text: sheetTab.sign(bonus) + "  " + strings.t("skill." + modelData[0]) + sheetTab.profMark(prof)
                  tooltipText: strings.t("ability." + modelData[1])
                  selected: prof > 0
                  bordered: true
                  foreground: root.fg
                  fontFamily: root.fontFamily
                  fontSize: Style.font.bodySmall
                  onClicked: root.rollCheck(strings.t("skill." + modelData[0]), bonus)
                }
              }
            }
          }

          // ---- Initiative, attacks and spells.
          Column {
            visible: !!sheetTab.c
            width: parent.width
            spacing: Style.space(4)

            PanelSectionHeader {
              text: strings.t("sheet.combat")
              foreground: root.fg
              fontFamily: root.fontFamily
            }

            Flow {
              width: parent.width
              spacing: sheetTab.buttonGap

              Button {
                iconText: "󱐋"
                readonly property int bonus: sheetTab.st && sheetTab.st.initiative !== null ? sheetTab.st.initiative : Chars.abilityMod(sheetTab.st, "dex")
                text: strings.t("roll.initiative") + " " + sheetTab.sign(bonus)
                bordered: true
                foreground: root.fg
                fontFamily: root.fontFamily
                fontSize: Style.font.bodySmall
                onClicked: root.rollCheck(strings.t("roll.initiative"), bonus)
              }

              Button {
                visible: !!sheetTab.st && sheetTab.st.spellAtk !== null
                iconText: "󰊠"
                text: sheetTab.st && sheetTab.st.spellAtk !== null ? strings.t("roll.spellAttack") + " " + sheetTab.sign(sheetTab.st.spellAtk) : ""
                bordered: true
                foreground: root.fg
                fontFamily: root.fontFamily
                fontSize: Style.font.bodySmall
                onClicked: root.rollCheck(strings.t("roll.spellAttack"), sheetTab.st.spellAtk)
              }
            }

            Repeater {
              model: sheetTab.st ? sheetTab.st.weapons : []

              Item {
                required property var modelData
                width: sheetTab.width
                height: Math.max(weaponName.implicitHeight, attackButton.implicitHeight)

                PlainText {
                  id: weaponName
                  anchors.left: parent.left
                  anchors.right: weaponButtons.left
                  anchors.rightMargin: Style.space(8)
                  anchors.verticalCenter: parent.verticalCenter
                  elide: Text.ElideRight
                  text: modelData.name
                  color: root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.body
                }

                Row {
                  id: weaponButtons
                  anchors.right: parent.right
                  anchors.verticalCenter: parent.verticalCenter
                  spacing: sheetTab.buttonGap

                  // The weapon's mastery: what it does on hover, and a click
                  // offers it as after an attack.
                  Button {
                    visible: !!modelData.mastery
                    text: modelData.mastery || ""
                    tooltipText: modelData.mastery ? Chars.MASTERIES[modelData.mastery] : ""
                    selected: !!root.masteryWeapon && root.masteryWeapon.name === modelData.name
                    foreground: root.fg
                    fontFamily: root.fontFamily
                    fontSize: Style.font.bodySmall
                    onClicked: root.masteryWeapon = (root.masteryWeapon && root.masteryWeapon.name === modelData.name) ? null : modelData
                  }

                  // Shots left in a weapon with Reload; a click reloads it.
                  Button {
                    visible: modelData.shots > 0
                    iconText: "󰑓"
                    text: Commons.I18n.formatNumber(Res.shotsLeft(sheetTab.c, modelData)) + "/" + Commons.I18n.formatNumber(modelData.shots)
                    tooltipText: strings.t("gun.reloadTip")
                    foreground: Res.shotsLeft(sheetTab.c, modelData) === 0 ? Commons.Color.accent : root.dimFg
                    fontFamily: root.fontFamily
                    fontSize: Style.font.bodySmall
                    onClicked: root.reloadWeapon(modelData)
                  }

                  Button {
                    visible: modelData.burst === true && !Res.misfired(sheetTab.c, modelData)
                    text: strings.t("gun.burst")
                    tooltipText: strings.t("gun.burstTip")
                    bordered: true
                    foreground: root.fg
                    fontFamily: root.fontFamily
                    fontSize: Style.font.bodySmall
                    onClicked: root.burstFire(modelData)
                  }

                  Button {
                    id: attackButton
                    readonly property bool misfired: Res.misfired(sheetTab.c, modelData)
                    visible: modelData.atk !== null
                    text: misfired ? strings.t("gun.repair") : strings.t("sheet.toHit").arg(sheetTab.sign(modelData.atk || 0))
                    tooltipText: misfired ? strings.t("gun.repairTip").arg(8 + (modelData.misfire || 0)) : ""
                    selected: misfired
                    bordered: true
                    foreground: misfired ? Commons.Color.accent : root.fg
                    fontFamily: root.fontFamily
                    fontSize: Style.font.bodySmall
                    onClicked: misfired ? root.repairWeapon(modelData) : root.rollAttack(modelData)
                  }

                  Button {
                    visible: Dice.damageNotation(modelData.damage) !== ""
                    text: modelData.damage
                    selected: root.critWeapon === modelData.name
                    tooltipText: root.critWeapon === modelData.name ? strings.t("sheet.critTip") : strings.t("sheet.damageTip")
                    bordered: true
                    foreground: root.critWeapon === modelData.name ? Commons.Color.accent : root.fg
                    fontFamily: root.fontFamily
                    fontSize: Style.font.bodySmall
                    onClicked: root.rollDamage(modelData)
                  }
                }
              }
            }

            // Ammunition carried, when the table counts it: one line for each
            // kind the character's weapons use.
            Repeater {
              model: sheetTab.c && Res.countsAmmo(sheetTab.c) && sheetTab.st
                ? sheetTab.st.weapons.map(function(w) { return w.ammo }).filter(function(k, i, all) { return k !== "" && all.indexOf(k) === i })
                : []

              Item {
                required property string modelData
                width: sheetTab.width
                height: ammoButtons.implicitHeight

                PlainText {
                  anchors.left: parent.left
                  anchors.verticalCenter: parent.verticalCenter
                  text: strings.t("ammo.left").arg(Commons.I18n.formatNumber(Res.ammoOf(sheetTab.c, modelData))).arg(strings.t("ammo." + modelData))
                  color: Res.ammoOf(sheetTab.c, modelData) === 0 ? Commons.Color.accent : root.dimFg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.bodySmall
                }

                Row {
                  id: ammoButtons
                  anchors.right: parent.right
                  spacing: sheetTab.buttonGap

                  Button {
                    text: "−"
                    tooltipText: strings.t("ammo.less")
                    foreground: root.fg
                    fontFamily: root.fontFamily
                    fontSize: Style.font.bodySmall
                    onClicked: root.changeAmmo(modelData, -1)
                  }
                  Button {
                    text: "+"
                    tooltipText: strings.t("ammo.more")
                    foreground: root.fg
                    fontFamily: root.fontFamily
                    fontSize: Style.font.bodySmall
                    onClicked: root.changeAmmo(modelData, 1)
                  }
                  Button {
                    text: "+10"
                    tooltipText: strings.t("ammo.moreTen")
                    foreground: root.fg
                    fontFamily: root.fontFamily
                    fontSize: Style.font.bodySmall
                    onClicked: root.changeAmmo(modelData, 10)
                  }
                }
              }
            }

            // The mastery of the weapon just attacked with: what it does, and
            // what to do with it once you know whether the attack hit.
            Column {
              objectName: "masteryPrompt"
              width: sheetTab.width
              spacing: Style.space(4)
              visible: !!root.masteryWeapon || root.vexed

              PlainText {
                width: parent.width
                wrapMode: Text.WordWrap
                text: root.masteryWeapon
                  ? strings.t("mastery.line").arg(root.masteryWeapon.mastery).arg(root.masteryWeapon.name)
                    .arg(root.masteryWeapon.mastery === "Topple" && root.masteryWeapon.dc !== null
                         ? strings.t("mastery.topple").arg(root.masteryWeapon.dc)
                         : Chars.MASTERIES[root.masteryWeapon.mastery])
                  : strings.t("mastery.vexed")
                color: root.masteryWeapon ? root.dimFg : Commons.Color.accent
                font.family: root.fontFamily
                font.pixelSize: Style.font.caption
              }

              Row {
                spacing: sheetTab.buttonGap

                Button {
                  visible: !!root.masteryWeapon && root.masteryWeapon.mastery === "Vex"
                  text: strings.t("mastery.vexHit")
                  bordered: true
                  foreground: root.fg
                  fontFamily: root.fontFamily
                  fontSize: Style.font.bodySmall
                  onClicked: { root.vexed = true; root.masteryWeapon = null }
                }
                Button {
                  visible: !!root.masteryWeapon && root.masteryWeapon.mastery === "Graze"
                  text: strings.t("mastery.grazeMiss").arg(Math.max(0, root.masteryWeapon ? root.masteryWeapon.mod || 0 : 0))
                  bordered: true
                  foreground: root.fg
                  fontFamily: root.fontFamily
                  fontSize: Style.font.bodySmall
                  onClicked: root.graze(root.masteryWeapon)
                }
                Button {
                  visible: root.vexed && !root.masteryWeapon
                  text: strings.t("mastery.vexCancel")
                  bordered: true
                  foreground: root.fg
                  fontFamily: root.fontFamily
                  fontSize: Style.font.bodySmall
                  onClicked: root.vexed = false
                }
                Button {
                  visible: !!root.masteryWeapon
                  iconText: "󰅖"
                  tooltipText: strings.t("mastery.dismiss")
                  foreground: root.fg
                  fontFamily: root.fontFamily
                  fontSize: Style.font.bodySmall
                  onClicked: root.masteryWeapon = null
                }
              }
            }
          }

          Row {
            visible: !!sheetTab.c && sheetTab.c.pdf !== ""
            spacing: Style.space(6)

            Button {
              iconText: "󰑐"
              text: strings.t("sheet.reload")
              tooltipText: strings.t("sheet.reloadTip")
              bordered: true
              foreground: root.fg
              fontFamily: root.fontFamily
              fontSize: Style.font.bodySmall
              onClicked: root.queueStats(sheetTab.c.id)
            }
          }

          PlainText {
            width: parent.width
            wrapMode: Text.WordWrap
            text: strings.t("sheet.keys")
            color: Qt.darker(root.fg, 2)
            font.family: root.fontFamily
            font.pixelSize: Style.font.caption
          }
        }

        // =================================================================
        // Features: their names, each opening to what it does
        // =================================================================
        Column {
          id: featuresTab
          visible: root.tab === "features"
          width: parent.width
          spacing: Style.space(4)

          readonly property var c: root.selectedCharacter
          readonly property var entry: c ? root.traits[c.id] : null
          readonly property var rows: root.featureRows(c)

          Connections {
            target: root
            function onFeatureRevealRequested() {
              var item = featureRepeater.itemAt(root.featureIndex)
              if (!item || !item.visible) return
              // A feature just opened is only laid out at the next frame.
              item.forceLayout()
              featuresTab.forceLayout()
              mainColumn.forceLayout()
              var top = item.mapToItem(mainColumn, 0, 0).y
              var bottom = top + Math.min(item.height, scroller.height)
              if (top < scroller.contentY) scroller.contentY = Math.max(0, top - Style.space(8))
              else if (bottom > scroller.contentY + scroller.height)
                scroller.contentY = Math.min(scroller.contentHeight - scroller.height, bottom - scroller.height + Style.space(8))
            }
          }

          // ---- Who.
          Row {
            visible: !!featuresTab.c
            spacing: Style.space(2)
            bottomPadding: Style.space(6)

            PanelActionButton {
              anchors.verticalCenter: parent.verticalCenter
              visible: root.characters.length > 1
              iconText: Commons.I18n.rightToLeft ? "󰅂" : "󰅁"
              tooltipText: strings.t("sheet.previous")
              foreground: root.fg
              fontFamily: root.fontFamily
              onClicked: root.stepCharacter(-1)
            }
            Column {
              anchors.verticalCenter: parent.verticalCenter
              PlainText {
                text: featuresTab.c ? featuresTab.c.name : ""
                color: root.fg
                font.family: root.fontFamily
                font.pixelSize: Style.font.title
                font.bold: true
              }
              PlainText {
                text: featuresTab.c ? root.classLine(featuresTab.c) : ""
                color: root.dimFg
                font.family: root.fontFamily
                font.pixelSize: Style.font.bodySmall
              }
            }
            PanelActionButton {
              anchors.verticalCenter: parent.verticalCenter
              visible: root.characters.length > 1
              iconText: Commons.I18n.rightToLeft ? "󰅁" : "󰅂"
              tooltipText: strings.t("sheet.next")
              foreground: root.fg
              fontFamily: root.fontFamily
              onClicked: root.stepCharacter(1)
            }
          }

          PlainText {
            visible: featuresTab.rows.length === 0
            width: parent.width
            topPadding: Style.space(6)
            bottomPadding: Style.space(6)
            wrapMode: Text.WordWrap
            text: !featuresTab.c ? strings.t("sheet.noCharacter")
                : featuresTab.c.pdf === "" ? strings.t("features.noSheet")
                : featuresTab.entry && featuresTab.entry.failed ? strings.t("features.failed")
                : !featuresTab.entry || featuresTab.entry.loading ? strings.t("features.loading")
                : strings.t("features.none")
            color: root.dimFg
            font.family: root.fontFamily
            font.pixelSize: Style.font.bodySmall
          }

          Repeater {
            id: featureRepeater
            model: featuresTab.rows

            Column {
              id: featureRow
              required property var modelData
              required property int index
              readonly property bool isFeature: modelData.kind === "feature"
              readonly property bool open: isFeature && !!root.openFeatures[modelData.key]
              readonly property var f: isFeature ? modelData.feature : null
              width: featuresTab.width
              spacing: Style.space(2)

              PanelSectionHeader {
                visible: !featureRow.isFeature
                width: parent.width
                topPadding: (featureRow.index === 0 ? 0 : Style.space(8)) + Math.ceil(Style.font.caption * 0.15)
                text: featureRow.isFeature ? "" : featureRow.modelData.title
                foreground: root.fg
                fontFamily: root.fontFamily
              }

              // The name, with its uses; a click opens or closes it.
              Rectangle {
                visible: featureRow.isFeature
                width: parent.width
                height: nameLine.implicitHeight + Style.space(10)
                radius: Math.min(4, Style.cornerRadius)
                color: featureRow.index === root.featureIndex
                       ? Qt.rgba(root.fg.r, root.fg.g, root.fg.b, 0.10)
                       : nameArea.containsMouse ? Qt.rgba(root.fg.r, root.fg.g, root.fg.b, 0.05) : "transparent"

                Item {
                  id: nameLine
                  anchors.left: parent.left
                  anchors.right: parent.right
                  anchors.verticalCenter: parent.verticalCenter
                  anchors.leftMargin: Style.space(6)
                  anchors.rightMargin: Style.space(6)
                  implicitHeight: Math.max(featureName.implicitHeight, featureUses.implicitHeight)

                  PlainText {
                    id: featureName
                    anchors.left: parent.left
                    anchors.right: featureUses.left
                    anchors.rightMargin: Style.space(8)
                    anchors.verticalCenter: parent.verticalCenter
                    text: (featureRow.open ? "▾  " : "▸  ") + (featureRow.f ? featureRow.f.name || strings.t("features.text") : "")
                    color: root.fg
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.body
                    font.bold: featureRow.open
                    elide: Text.ElideRight
                  }
                  PlainText {
                    id: featureUses
                    anchors.right: parent.right
                    anchors.verticalCenter: parent.verticalCenter
                    width: Math.min(implicitWidth, parent.width * 0.45)
                    text: featureRow.f && featureRow.f.uses.length > 0 ? featureRow.f.uses[0] : ""
                    color: root.dimFg
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.caption
                    elide: Text.ElideRight
                  }
                }

                MouseArea {
                  id: nameArea
                  anchors.fill: parent
                  hoverEnabled: true
                  cursorShape: Qt.PointingHandCursor
                  onClicked: {
                    root.featureIndex = featureRow.index
                    root.toggleFeature(featureRow.modelData.key)
                  }
                }
              }

              // What it does, once open.
              Column {
                visible: featureRow.open
                width: parent.width - Style.space(24)
                x: Style.space(18)
                spacing: Style.space(4)
                bottomPadding: Style.space(6)

                PlainText {
                  visible: text !== ""
                  width: parent.width
                  wrapMode: Text.WordWrap
                  // The first use is beside the name already.
                  text: featureRow.f ? [featureRow.f.source].concat(featureRow.f.uses.slice(1)).filter(function(x) { return x !== "" }).join(" · ") : ""
                  color: root.dimFg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.caption
                }
                PlainText {
                  visible: text !== ""
                  width: parent.width
                  wrapMode: Text.WordWrap
                  text: featureRow.f ? featureRow.f.text : ""
                  color: root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.bodySmall
                  lineHeight: 1.15
                }
                Repeater {
                  model: featureRow.f ? featureRow.f.options : []
                  Column {
                    required property var modelData
                    width: parent.width
                    spacing: Style.space(2)
                    PlainText {
                      width: parent.width
                      wrapMode: Text.WordWrap
                      text: modelData.name + (modelData.uses.length > 0 ? "  ·  " + modelData.uses.join(" · ") : "")
                      color: root.fg
                      font.family: root.fontFamily
                      font.pixelSize: Style.font.bodySmall
                      font.bold: true
                    }
                    PlainText {
                      visible: text !== ""
                      width: parent.width
                      wrapMode: Text.WordWrap
                      text: modelData.text
                      color: root.fg
                      font.family: root.fontFamily
                      font.pixelSize: Style.font.bodySmall
                      lineHeight: 1.15
                    }
                  }
                }
              }
            }
          }

          PlainText {
            width: parent.width
            topPadding: Style.space(8)
            wrapMode: Text.WordWrap
            text: strings.t("features.keys")
            color: Qt.darker(root.fg, 2)
            font.family: root.fontFamily
            font.pixelSize: Style.font.caption
          }
        }

        Column {
          id: spellsTab
          objectName: "spellsTab"
          visible: root.tab === "spells"
          width: parent.width
          spacing: Style.space(4)

          readonly property var c: root.selectedCharacter
          readonly property var entry: c ? root.spellbooks[c.id] : null
          readonly property var rows: root.currentSpellRows
          readonly property var slotGroups: root.currentSlots.slots.concat(root.currentSlots.pact ? [Object.assign({ pact: true }, root.currentSlots.pact)] : [])

          Connections {
            target: root
            function onSpellRevealRequested() {
              var item = spellRepeater.itemAt(root.spellIndex)
              if (!item || !item.visible) return
              item.forceLayout()
              spellsTab.forceLayout()
              mainColumn.forceLayout()
              var top = item.mapToItem(mainColumn, 0, 0).y
              var bottom = top + Math.min(item.height, scroller.height)
              if (top < scroller.contentY) scroller.contentY = Math.max(0, top - Style.space(8))
              else if (bottom > scroller.contentY + scroller.height)
                scroller.contentY = Math.min(scroller.contentHeight - scroller.height, bottom - scroller.height + Style.space(8))
            }
          }

          // ---- Who, and how they cast.
          Row {
            visible: !!spellsTab.c
            spacing: Style.space(2)
            bottomPadding: Style.space(4)

            PanelActionButton {
              anchors.verticalCenter: parent.verticalCenter
              visible: root.characters.length > 1
              iconText: Commons.I18n.rightToLeft ? "󰅂" : "󰅁"
              tooltipText: strings.t("sheet.previous")
              foreground: root.fg
              fontFamily: root.fontFamily
              onClicked: root.stepCharacter(-1)
            }
            Column {
              anchors.verticalCenter: parent.verticalCenter
              PlainText {
                text: spellsTab.c ? spellsTab.c.name : ""
                color: root.fg
                font.family: root.fontFamily
                font.pixelSize: Style.font.title
                font.bold: true
              }
              PlainText {
                text: {
                  var c = spellsTab.c
                  if (!c) return ""
                  var line = root.classLine(c)
                  // Each casting class's numbers: the sheet's, or the app's.
                  var casts = root.currentBook && root.currentBook.casting.length > 0 ? root.currentBook.casting : []
                  var stats = casts.length > 0 ? null : Chars.statsOf(c)
                  if (stats && stats.castings.length > 1)
                    casts = stats.castings.map(function(k) { return { "class": k["class"], dc: k.dc, attack: (k.attack >= 0 ? "+" : "") + k.attack } })
                  var several = casts.length > 1
                  for (var i = 0; i < casts.length; i++)
                    if (casts[i].dc)
                      line += " · " + (several && casts[i]["class"] ? casts[i]["class"] + " " : "")
                              + strings.t("spells.casting").arg(casts[i].dc).arg(casts[i].attack)
                  if (casts.length === 0 && stats && typeof stats.spellDc === "number")
                    line += " · " + strings.t("spells.casting").arg(stats.spellDc).arg((stats.spellAtk >= 0 ? "+" : "") + stats.spellAtk)
                  return line
                }
                color: root.dimFg
                font.family: root.fontFamily
                font.pixelSize: Style.font.bodySmall
              }
            }
            PanelActionButton {
              anchors.verticalCenter: parent.verticalCenter
              visible: root.characters.length > 1
              iconText: Commons.I18n.rightToLeft ? "󰅁" : "󰅂"
              tooltipText: strings.t("sheet.next")
              foreground: root.fg
              fontFamily: root.fontFamily
              onClicked: root.stepCharacter(1)
            }
          }

          // ---- The slots: a box for each, filled while it's there to use.
          Flow {
            visible: spellsTab.slotGroups.length > 0
            width: parent.width
            spacing: Style.space(14)
            bottomPadding: Style.space(4)

            Repeater {
              model: spellsTab.slotGroups
              Row {
                id: slotGroup
                required property var modelData
                spacing: Style.space(4)
                PlainText {
                  anchors.verticalCenter: parent.verticalCenter
                  text: slotGroup.modelData.pact ? strings.t("spells.pact").arg(Commons.I18n.formatNumber(slotGroup.modelData.level))
                                                 : strings.t("spells.level").arg(Commons.I18n.formatNumber(slotGroup.modelData.level))
                  color: root.dimFg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.caption
                }
                Repeater {
                  model: slotGroup.modelData.max
                  Rectangle {
                    required property int index
                    readonly property bool there: index < slotGroup.modelData.left
                    anchors.verticalCenter: parent.verticalCenter
                    width: Style.space(11)
                    height: width
                    radius: Math.min(2, Style.cornerRadius)
                    color: there ? Style.selectedStateColor(root.fg, Commons.Color.accent)
                                 : Qt.rgba(root.fg.r, root.fg.g, root.fg.b, 0.15)
                    MouseArea {
                      anchors.fill: parent
                      cursorShape: Qt.PointingHandCursor
                      onClicked: root.useSlot(slotGroup.modelData.pact ? -1 : slotGroup.modelData.level, parent.there ? 1 : -1)
                    }
                  }
                }
              }
            }
          }

          PlainText {
            visible: spellsTab.rows.length === 0
            width: parent.width
            topPadding: Style.space(6)
            bottomPadding: Style.space(6)
            wrapMode: Text.WordWrap
            text: !spellsTab.c ? strings.t("sheet.noCharacter")
                : spellsTab.c.pdf !== "" && spellsTab.entry && spellsTab.entry.failed ? strings.t("spells.failed")
                : spellsTab.c.pdf !== "" && (!spellsTab.entry || (spellsTab.entry.loading && !root.currentBook)) ? strings.t("spells.loading")
                : root.onlyPrepared ? strings.t("spells.noneReady")
                : strings.t("spells.noSheet")
            color: root.dimFg
            font.family: root.fontFamily
            font.pixelSize: Style.font.bodySmall
          }

          Repeater {
            id: spellRepeater
            model: spellsTab.rows

            Column {
              id: spellRow
              required property var modelData
              required property int index
              readonly property bool isSpell: modelData.kind === "spell"
              readonly property bool open: isSpell && !!root.openSpells[modelData.key]
              readonly property var s: isSpell ? modelData.spell : null
              readonly property var info: open ? root.spellTexts[Chars.spellKey(s.name)] || null : null
              readonly property bool ready: isSpell && root.spellReady(s)
              width: spellsTab.width
              spacing: Style.space(2)

              PanelSectionHeader {
                visible: !spellRow.isSpell
                width: parent.width
                topPadding: (spellRow.index === 0 ? 0 : Style.space(8)) + Math.ceil(Style.font.caption * 0.15)
                text: spellRow.isSpell ? "" : spellRow.modelData.title
                foreground: root.fg
                fontFamily: root.fontFamily
              }

              Rectangle {
                visible: spellRow.isSpell
                width: parent.width
                height: spellLine.implicitHeight + Style.space(10)
                radius: Math.min(4, Style.cornerRadius)
                color: spellRow.index === root.spellIndex
                       ? Qt.rgba(root.fg.r, root.fg.g, root.fg.b, 0.10)
                       : spellArea.containsMouse ? Qt.rgba(root.fg.r, root.fg.g, root.fg.b, 0.05) : "transparent"

                Item {
                  id: spellLine
                  anchors.left: parent.left
                  anchors.right: parent.right
                  anchors.verticalCenter: parent.verticalCenter
                  anchors.leftMargin: Style.space(6)
                  anchors.rightMargin: Style.space(6)
                  implicitHeight: Math.max(spellName.implicitHeight, spellTag.implicitHeight)

                  PlainText {
                    id: spellName
                    anchors.left: parent.left
                    anchors.right: spellTag.left
                    anchors.rightMargin: Style.space(8)
                    anchors.verticalCenter: parent.verticalCenter
                    text: (spellRow.open ? "▾  " : "▸  ") + (spellRow.s ? String(spellRow.s.name).replace(/\s*\[[^\]]*\]\s*$/, "") : "")
                    color: root.fg
                    opacity: spellRow.ready ? 1 : 0.55
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.body
                    font.bold: spellRow.open
                    elide: Text.ElideRight
                  }
                  PlainText {
                    id: spellTag
                    anchors.right: parent.right
                    anchors.verticalCenter: parent.verticalCenter
                    width: Math.min(implicitWidth, parent.width * 0.45)
                    text: !spellRow.s ? ""
                        : [Chars.isRitual(spellRow.s) ? strings.t("spells.ritual") : "",
                           Chars.alwaysPrepared(spellRow.s) ? strings.t("spells.alwaysPrepared")
                           : root.currentPrepares && root.needsPreparing(spellRow.s) && spellRow.s.level > 0 && !spellRow.ready ? strings.t("spells.notPrepared") : ""]
                          .filter(function(x) { return x !== "" }).join(" · ")
                    color: root.dimFg
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.caption
                    elide: Text.ElideRight
                  }
                }

                MouseArea {
                  id: spellArea
                  anchors.fill: parent
                  hoverEnabled: true
                  cursorShape: Qt.PointingHandCursor
                  onClicked: {
                    root.spellIndex = spellRow.index
                    root.toggleSpell(spellRow.modelData)
                  }
                }
              }

              // Open: how it's cast, the ways to cast it now, what it does.
              Column {
                visible: spellRow.open
                width: parent.width - Style.space(24)
                x: Style.space(18)
                spacing: Style.space(5)
                bottomPadding: Style.space(6)

                PlainText {
                  visible: text !== ""
                  width: parent.width
                  wrapMode: Text.WordWrap
                  text: {
                    var s = spellRow.s || {}, i = spellRow.info || {}
                    var time = i.time || String(s.time || "").replace(/^1A\b/, "Action").replace(/^1BA\b/, "Bonus action").replace(/^1R\b/, "Reaction")
                    return [time, i.range || s.range, i.duration || s.duration, s.saveHit, i.components || s.components]
                      .filter(function(x) { return x }).join(" · ")
                  }
                  color: Commons.Color.accent
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.caption
                }

                Row {
                  visible: !!spellRow.s && spellRow.s.level > 0
                  spacing: Style.space(4)
                  readonly property var ways: spellRow.open ? root.castWays(spellRow.s) : []
                  PlainText {
                    anchors.verticalCenter: parent.verticalCenter
                    text: parent.ways.length > 0 ? strings.t("spells.castWith")
                        : strings.t("spells.noWay").arg(Commons.I18n.formatNumber(spellRow.s ? spellRow.s.level : 0))
                    color: root.dimFg
                    font.family: root.fontFamily
                    font.pixelSize: Style.font.caption
                  }
                  Repeater {
                    model: parent.ways
                    Button {
                      required property var modelData
                      text: modelData.slot === 0 ? strings.t("spells.ritualButton")
                          : modelData.slot < 0 ? strings.t("spells.pactButton")
                          : strings.t("spells.slotButton").arg(Commons.I18n.formatNumber(modelData.slot))
                      bordered: true
                      foreground: root.fg
                      fontFamily: root.fontFamily
                      fontSize: Style.font.caption
                      onClicked: root.castSpell(spellRow.s, modelData.slot)
                    }
                  }
                }

                PlainText {
                  visible: text !== ""
                  width: parent.width
                  wrapMode: Text.WordWrap
                  text: {
                    var s = spellRow.s
                    if (!s) return ""
                    return String(s.notes || "").split(/,\s*/).filter(function(part) {
                      return part !== "" && !/^D:/.test(part) && !/^[VSM](\/[VSM])*$/.test(part) && String(s.range || "").indexOf(part) < 0
                    }).join(", ")
                  }
                  color: root.dimFg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.caption
                }
                PlainText {
                  width: parent.width
                  wrapMode: Text.WordWrap
                  text: !spellRow.info ? strings.t("spells.lookingUp")
                      : spellRow.info.missing ? strings.t("spells.missing")
                      : spellRow.info.text
                  color: !spellRow.info || spellRow.info.missing ? root.dimFg : root.fg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.bodySmall
                  lineHeight: 1.15
                }
                PlainText {
                  visible: text !== ""
                  width: parent.width
                  wrapMode: Text.WordWrap
                  text: spellRow.info && spellRow.info.kind ? spellRow.info.kind : ""
                  color: root.dimFg
                  font.family: root.fontFamily
                  font.pixelSize: Style.font.caption
                  font.italic: true
                }
              }
            }
          }

          PlainText {
            width: parent.width
            topPadding: Style.space(8)
            wrapMode: Text.WordWrap
            text: strings.t("spells.keys")
            color: Qt.darker(root.fg, 2)
            font.family: root.fontFamily
            font.pixelSize: Style.font.caption
          }
        }

        // =================================================================
        // Settings
        // =================================================================
        Column {
          id: settingsTab
          objectName: "settingsTab"
          visible: root.tab === "settings"
          width: parent.width
          spacing: Style.space(14)

          SettingRow {
            foreground: root.fg
            fontFamily: root.fontFamily
            onPicked: function(key, value) { root.setOption(key, value) }
            label: strings.t("settings.button")
            key: "button"
            value: root.opts.button
            options: [
              { value: "die", label: strings.t("settings.button.die") },
              { value: "portrait", label: strings.t("settings.button.portrait") },
              { value: "hp", label: strings.t("settings.button.hp") }
            ]
          }
          SettingRow {
            foreground: root.fg
            fontFamily: root.fontFamily
            onPicked: function(key, value) { root.setOption(key, value) }
            label: strings.t("settings.openOn")
            key: "openOn"
            value: root.opts.openOn
            options: [
              { value: "last", label: strings.t("settings.openOn.last") },
              { value: "dice", label: strings.t("tab.dice") },
              { value: "characters", label: strings.t("tab.characters") },
              { value: "sheet", label: strings.t("tab.sheet") }
            ]
          }
          SettingRow {
            foreground: root.fg
            fontFamily: root.fontFamily
            onPicked: function(key, value) { root.setOption(key, value) }
            label: strings.t("settings.flash")
            key: "flash"
            boolean: true
            value: root.opts.flash
            options: [
              { value: true, label: strings.t("settings.on") },
              { value: false, label: strings.t("settings.off") }
            ]
          }

          // Where the characters are.
          Column {
            width: parent.width
            spacing: Style.space(6)
            PlainText {
              text: strings.t("settings.folder")
              color: root.fg
              font.family: root.fontFamily
              font.pixelSize: Style.font.body
            }
            PlainText {
              objectName: "settingsFolderNow"
              width: parent.width
              text: root.dataDir
              elide: Text.ElideMiddle
              color: root.fg
              font.family: root.fontFamily
              font.pixelSize: Style.font.bodySmall
            }
            PlainText {
              width: parent.width
              wrapMode: Text.WordWrap
              text: root.opts.folder !== "" ? strings.t("settings.folder.own")
                    : root.appSettings.sample ? strings.t("settings.folder.sample")
                    : strings.t("settings.folder.app")
              color: root.dimFg
              font.family: root.fontFamily
              font.pixelSize: Style.font.caption
            }
            Row {
              width: parent.width
              spacing: Style.space(6)
              TextField {
                id: folderField
                objectName: "settingsFolderField"
                width: parent.width - useFolder.width - followApp.width - parent.spacing * 2
                placeholderText: strings.t("settings.folder.placeholder")
                foreground: root.fg
                font.family: root.fontFamily
                onAccepted: root.useFolder(text)
                Keys.onEscapePressed: function(event) { text = ""; root.focusKeys() }
              }
              Button {
                id: useFolder
                anchors.verticalCenter: parent.verticalCenter
                text: strings.t("settings.folder.use")
                bordered: true
                foreground: root.fg
                fontFamily: root.fontFamily
                onClicked: root.useFolder(folderField.text)
              }
              Button {
                id: followApp
                anchors.verticalCenter: parent.verticalCenter
                visible: root.opts.folder !== ""
                width: visible ? implicitWidth : 0
                text: strings.t("settings.folder.followApp")
                bordered: true
                foreground: root.fg
                fontFamily: root.fontFamily
                onClicked: root.setOption("folder", "")
              }
            }
            PlainText {
              width: parent.width
              visible: root.folderError !== ""
              wrapMode: Text.WordWrap
              text: root.folderError
              color: root.bar ? root.bar.urgent : Commons.Color.urgent
              font.family: root.fontFamily
              font.pixelSize: Style.font.caption
            }
          }
        }
      }
      }
    }
  }
}
