import QtQuick
import qs.Commons
import qs.Commons as Commons

// Every label in the plugin: plain text, so names and paths read from
// sheets and files are never taken for markup.
Text {
  textFormat: Text.PlainText
  color: Commons.Color.foreground
  font.family: Style.font.family
  font.pixelSize: Style.font.body
}
