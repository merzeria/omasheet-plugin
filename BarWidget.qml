import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Characters.js" as Chars

// A d20 in the bar. Left click opens the tray, right click rolls the tray's
// current dice straight away, and the result shows beside the die for a
// few seconds after any roll.
BarWidget {
  id: root
  moduleName: "io.github.merzeria.omasheet"

  Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  readonly property var panelItem: panelLoader.item
  readonly property string flashText: panelItem ? panelItem.flashText : ""
  readonly property var lastRoll: panelItem ? panelItem.lastRoll : null
  readonly property var opts: Chars.readSettings(root.settings)
  // The die, or the character's portrait or hit points (the bar button
  // setting); a roll's result shows with the die for a few seconds either way.
  readonly property bool flashing: opts.flash && flashText !== "" && !root.vertical
  readonly property var face: panelItem ? Chars.buttonFace(opts.button, panelItem.selectedCharacter, panelItem.dataDir)
                                        : ({ kind: "die" })
  readonly property bool showPortrait: face.kind === "portrait" && !flashing
  readonly property bool showHp: face.kind === "hp" && !flashing && !root.vertical

  // Shape contract for the bar's summon/hide/toggle routing.
  readonly property bool opened: panelItem ? panelItem.opened === true : false
  function open() { if (panelItem) panelItem.open() }
  function close() { if (panelItem) panelItem.close() }
  function togglePanel() { if (panelItem) panelItem.toggle() }

  readonly property real openPanelIndicatorWidth: button.labelWidth
  readonly property real openPanelIndicatorHeight: Math.max(Style.space(10), Math.round(Style.bar.iconSlot * 0.55))
  readonly property bool popoutSwitchClosing: panelItem ? panelItem.popoutSwitchClosing === true : false
  function closeForPopoutSwitch() { if (panelItem) panelItem.closeForPopoutSwitch() }

  function injectPanel() {
    var target = panelLoader.item
    if (!target) return
    target.bar = root.bar
    target.settings = root.settings
    target.anchorItem = button
    target.hostWidget = root
  }

  implicitWidth: button.implicitWidth
  implicitHeight: button.implicitHeight

  onBarChanged: injectPanel()
  onSettingsChanged: injectPanel()

  Loader {
    id: panelLoader
    active: true
    source: Qt.resolvedUrl("Panel.qml")
    visible: false
    onLoaded: {
      root.injectPanel()
      Qt.callLater(root.injectPanel)
    }
  }

  ShellIpc {
    target: "io.github.merzeria.omasheet"

    function open(): void { root.open() }
    function close(): void { root.close() }
    function show(): void { root.open() }
    function hide(): void { root.close() }
    function toggle(): void { root.togglePanel() }
    function roll(notation: string): void { if (root.panelItem) root.panelItem.rollText(notation) }
    function dice(): void { if (root.panelItem) { root.open(); root.panelItem.tab = "dice" } }
    function characters(): void { if (root.panelItem) { root.open(); root.panelItem.tab = "characters" } }
    function sheet(): void { if (root.panelItem) { root.open(); root.panelItem.tab = "sheet" } }
    function features(): void { if (root.panelItem) { root.open(); root.panelItem.tab = "features" } }
    function spells(): void { if (root.panelItem) { root.open(); root.panelItem.tab = "spells" } }
    function app(): void { if (root.panelItem) root.panelItem.openSelectedInApp() }
  }

  WidgetButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    text: root.flashing ? "󱅕 " + root.flashText
          : root.showHp ? "󰋑 " + root.face.text
          : root.showPortrait ? "" : "󱅕"
    // Low on hit points: the bar's warning colour.
    active: root.showHp && root.face.low
    fixedWidth: root.showPortrait ? Style.bar.iconSlot : -1
    // An empty label would hide the button; the portrait is its content.
    hasVisualContent: text !== "" || root.showPortrait
    tooltipText: root.lastRoll
      ? strings.t("tooltipLast").arg(root.lastRoll.notation).arg(Commons.I18n.formatNumber(root.lastRoll.total))
      : strings.t("tooltip")
    onPressed: function(mouseButton) {
      if (mouseButton === Qt.RightButton) { if (root.panelItem) root.panelItem.rollPool() }
      else if (mouseButton === Qt.MiddleButton) { if (root.panelItem) root.panelItem.openSelectedInApp() }
      else root.togglePanel()
    }

    // The character's round portrait, in the die's place.
    CharacterPortrait {
      visible: root.showPortrait
      anchors.centerIn: parent
      size: Math.round(Style.bar.iconSlot * 0.8)
      // No full picture here, so its click stays off and reaches the button.
      pictures: ({ token: root.showPortrait ? root.face.url : "", full: "", portrait: "" })
    }
  }
}
