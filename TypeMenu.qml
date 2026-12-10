pragma ComponentBehavior: Bound

import QtQuick
import qs.Commons

// How the page is set: the size of the text, and whose colours it wears. It
// hangs under the Aa in the header, as the type sheet does on the website.
// The keys work while it is open (+ − 0 and o), so nothing here needs a cursor.
Rectangle {
  id: menu

  required property Theme theme
  property int fontSize: 18
  property int smallest: 14
  property int largest: 30
  property int standard: 18
  property bool followTheme: false

  signal stepped(int delta)
  signal resetRequested()
  signal followPicked(bool follow)

  width: Style.space(292)
  height: column.implicitHeight + Style.space(24)
  radius: Style.cornerRadius
  color: theme.raised
  border.width: Math.max(1, Style.spacing.hairline)
  border.color: theme.rule

  // Clicks on the menu itself go no further.
  // The wheel stops here too, so it never turns the page underneath.
  MouseArea {
    anchors.fill: parent
    onWheel: function(wheel) { wheel.accepted = true }
  }

  // A letter to press: the small A and the large one.
  component Letter: Rectangle {
    id: letter

    property int delta: 1
    readonly property bool live: delta < 0 ? menu.fontSize > menu.smallest : menu.fontSize < menu.largest

    width: Style.space(44)
    height: Style.space(36)
    radius: Style.cornerRadius
    color: letterMouse.pressed && live ? menu.theme.hover : (letterMouse.containsMouse && live ? menu.theme.hover : menu.theme.wash)
    opacity: live ? 1 : 0.4

    Text {
      anchors.centerIn: parent
      textFormat: Text.PlainText
      text: "A"
      color: menu.theme.strong
      font.family: menu.theme.serif
      font.pixelSize: letter.delta < 0 ? Style.font.bodySmall : Style.font.heading + 3
    }

    Text {
      anchors.right: parent.right
      anchors.rightMargin: Style.space(5)
      y: Style.space(2)
      textFormat: Text.PlainText
      text: letter.delta < 0 ? "−" : "+"
      color: menu.theme.muted
      font.family: menu.theme.ui
      font.pixelSize: Style.font.caption
    }

    MouseArea {
      id: letterMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: letter.live ? Qt.PointingHandCursor : Qt.ArrowCursor
      onClicked: if (letter.live) menu.stepped(letter.delta)
    }
  }

  Column {
    id: column
    x: Style.space(14)
    y: Style.space(12)
    width: parent.width - Style.space(28)
    spacing: Style.space(10)

    Item {
      width: parent.width
      height: Style.space(16)

      Caps {
        anchors.verticalCenter: parent.verticalCenter
        text: "Text size"
        color: menu.theme.muted
        font.family: menu.theme.ui
      }

      Text {
        anchors.right: parent.right
        anchors.verticalCenter: parent.verticalCenter
        visible: menu.fontSize !== menu.standard
        textFormat: Text.PlainText
        text: "Reset"
        color: resetMouse.containsMouse ? menu.theme.strong : menu.theme.accent
        font.family: menu.theme.ui
        font.pixelSize: Style.font.caption

        MouseArea {
          id: resetMouse
          anchors.fill: parent
          anchors.margins: -Style.space(6)
          hoverEnabled: true
          cursorShape: Qt.PointingHandCursor
          onClicked: menu.resetRequested()
        }
      }
    }

    Item {
      width: parent.width
      height: Style.space(36)

      Letter { delta: -1; anchors.left: parent.left }

      Text {
        anchors.centerIn: parent
        textFormat: Text.PlainText
        text: menu.fontSize + " px"
        color: menu.theme.strong
        font.family: menu.theme.ui
        font.pixelSize: Style.font.body
        font.features: ({ "tnum": 1 })
      }

      Letter { delta: 1; anchors.right: parent.right }
    }

    // Where the size sits between the smallest and the largest.
    Item {
      width: parent.width
      height: Style.space(4)

      Rectangle {
        anchors.fill: parent
        radius: height / 2
        color: menu.theme.hover
      }

      Rectangle {
        width: Math.max(parent.height, Math.round(parent.width * (menu.fontSize - menu.smallest) / Math.max(1, menu.largest - menu.smallest)))
        height: parent.height
        radius: height / 2
        color: menu.theme.accent

        Behavior on width { NumberAnimation { duration: Style.duration(100); easing.type: Easing.OutCubic } }
      }
    }

    Item { width: 1; height: Style.space(2) }

    Rectangle { width: parent.width; height: Math.max(1, Style.spacing.hairline); color: menu.theme.rule }

    Caps {
      text: "Colours"
      color: menu.theme.muted
      font.family: menu.theme.ui
    }

    Row {
      spacing: Style.space(6)

      Pill {
        theme: menu.theme
        text: "The Bible's own"
        current: !menu.followTheme
        onClicked: menu.followPicked(false)
      }

      Pill {
        theme: menu.theme
        text: "Omarchy theme"
        current: menu.followTheme
        onClicked: menu.followPicked(true)
      }
    }

    Text {
      width: parent.width
      wrapMode: Text.WordWrap
      textFormat: Text.PlainText
      text: "Ctrl with the wheel, + or −, or a pinch.\nCtrl 0 resets  ·  o trades the colours"
      color: menu.theme.faint
      font.family: menu.theme.ui
      font.pixelSize: Style.font.caption
      lineHeight: 1.25
    }
  }
}
