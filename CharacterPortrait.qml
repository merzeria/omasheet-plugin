import QtQuick
import Quickshell

// A character's round portrait: the token the Character Keeper app cut from their
// picture, already round with clear corners. A click opens their full
// picture (or the portrait) in the image viewer. Nothing shows when the
// character has no picture.
Item {
  id: portrait

  // From Chars.picturesOf.
  property var pictures: ({ token: "", full: "", portrait: "" })
  property real size: 36

  readonly property string opens: pictures.full !== "" ? pictures.full : pictures.portrait

  visible: pictures.token !== "" && image.status !== Image.Error
  width: visible ? size : 0
  height: size

  Image {
    id: image
    anchors.fill: parent
    source: portrait.pictures.token
    sourceSize.width: Math.ceil(portrait.size * 2)
    sourceSize.height: Math.ceil(portrait.size * 2)
    fillMode: Image.PreserveAspectFit
    asynchronous: true
    smooth: true
    mipmap: true
  }

  MouseArea {
    anchors.fill: parent
    enabled: portrait.opens !== ""
    cursorShape: enabled ? Qt.PointingHandCursor : Qt.ArrowCursor
    onClicked: Quickshell.execDetached(["xdg-open", portrait.opens])
  }
}
