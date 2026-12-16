import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// One row of the panel's Settings tab: what it sets, and its choices.
Item {
  id: row

  property string label: ""
  property string key: ""
  property var value
  property var options: []
  // An on/off row: the group's "true" or "false" goes back as a boolean.
  property bool boolean: false
  property color foreground: Commons.Color.foreground
  property string fontFamily: Style.font.family

  signal picked(string key, var value)

  width: parent ? parent.width : 0
  height: Math.max(name.implicitHeight, choices.implicitHeight)

  PlainText {
    id: name
    anchors.left: parent.left
    anchors.right: choices.left
    anchors.rightMargin: Style.space(8)
    anchors.verticalCenter: parent.verticalCenter
    text: row.label
    elide: Text.ElideRight
    color: row.foreground
    font.family: row.fontFamily
    font.pixelSize: Style.font.body
  }

  ButtonGroup {
    id: choices
    objectName: "setting_" + row.key
    anchors.right: parent.right
    anchors.verticalCenter: parent.verticalCenter
    foreground: row.foreground
    fontFamily: row.fontFamily
    fontSize: Style.font.bodySmall
    focusable: false
    value: String(row.value)
    options: row.options
    onChanged: function(v) { row.picked(row.key, row.boolean ? v === "true" : v) }
  }
}
