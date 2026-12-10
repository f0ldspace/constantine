pragma ComponentBehavior: Bound

import QtQuick
import qs.Commons

// One of the card editor's sliders: its name, what it stands at, and a line
// to drag along. `auto` gives it an Auto button, lit while the card chooses
// the value for itself; `buttons` puts − and + at its ends. It only reports:
// `moved` as it is dragged, `released` when it is let go.
Column {
  id: slider

  required property Theme theme
  property string label: ""
  property string valueText: ""
  property real from: 0
  property real to: 100
  property real value: 0
  property bool auto: false
  property bool isAuto: false
  property bool buttons: false
  // The keyboard is on this slider.
  property bool current: false
  readonly property bool held: track.pressed

  signal moved(real value)
  signal released()
  signal stepped(int by)
  signal autoRequested()

  readonly property real share: Math.max(0, Math.min(1, (value - from) / Math.max(0.0001, to - from)))

  spacing: Style.space(2)

  // − or +.
  component Step: Rectangle {
    id: step
    property int by: 1
    visible: slider.buttons
    width: Style.space(22)
    height: width
    radius: width / 2
    anchors.verticalCenter: parent.verticalCenter
    color: stepMouse.pressed ? slider.theme.hover : (stepMouse.containsMouse ? slider.theme.wash : "transparent")
    border.width: Math.max(1, Style.spacing.hairline)
    border.color: slider.theme.rule

    Rectangle { anchors.centerIn: parent; width: Style.space(8); height: Math.max(1, Style.space(1.5)); color: slider.theme.strong }
    Rectangle { visible: step.by > 0; anchors.centerIn: parent; width: Math.max(1, Style.space(1.5)); height: Style.space(8); color: slider.theme.strong }

    MouseArea {
      id: stepMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: Qt.PointingHandCursor
      onClicked: slider.stepped(step.by)
    }
  }

  Item {
    width: parent.width
    height: Style.space(22)

    Row {
      anchors.verticalCenter: parent.verticalCenter
      spacing: Style.space(6)

      Rectangle {
        visible: slider.current
        anchors.verticalCenter: parent.verticalCenter
        width: Style.space(3)
        height: Style.space(10)
        radius: width / 2
        color: slider.theme.accent
      }

      Caps { text: slider.label; color: slider.current ? slider.theme.strong : slider.theme.faint; font.family: slider.theme.ui }
    }

    Row {
      anchors.right: parent.right
      anchors.verticalCenter: parent.verticalCenter
      spacing: Style.space(8)

      Text {
        anchors.verticalCenter: parent.verticalCenter
        textFormat: Text.PlainText
        text: slider.valueText
        color: slider.theme.soft
        font.family: slider.theme.ui
        font.pixelSize: Style.font.caption
      }

      Rectangle {
        visible: slider.auto
        anchors.verticalCenter: parent.verticalCenter
        width: autoLabel.implicitWidth + Style.space(14)
        height: Style.space(18)
        radius: height / 2
        color: slider.isAuto ? slider.theme.strong : (autoMouse.containsMouse ? slider.theme.hover : "transparent")
        border.width: slider.isAuto ? 0 : Math.max(1, Style.spacing.hairline)
        border.color: slider.theme.rule

        Caps { id: autoLabel; anchors.centerIn: parent; text: "Auto"; color: slider.isAuto ? slider.theme.paper : slider.theme.soft; font.family: slider.theme.ui }

        MouseArea {
          id: autoMouse
          anchors.fill: parent
          hoverEnabled: true
          cursorShape: Qt.PointingHandCursor
          onClicked: slider.autoRequested()
        }
      }
    }
  }

  Item {
    width: parent.width
    height: Style.space(24)

    Step { id: less; by: -1; anchors.left: parent.left }
    Step { id: more; by: 1; anchors.right: parent.right }

    MouseArea {
      id: track

      readonly property int knob: Style.space(14)
      readonly property real run: width - knob

      anchors.left: slider.buttons ? less.right : parent.left
      anchors.right: slider.buttons ? more.left : parent.right
      anchors.leftMargin: slider.buttons ? Style.space(8) : 0
      anchors.rightMargin: slider.buttons ? Style.space(8) : 0
      height: parent.height
      hoverEnabled: true
      cursorShape: Qt.PointingHandCursor
      preventStealing: true

      function at(x) { return slider.from + Math.max(0, Math.min(1, (x - knob / 2) / Math.max(1, run))) * (slider.to - slider.from); }
      onPressed: function(mouse) { slider.moved(at(mouse.x)); }
      onPositionChanged: function(mouse) { if (pressed) slider.moved(at(mouse.x)); }
      onReleased: slider.released()
      onCanceled: slider.released()

      Rectangle {
        x: track.knob / 2
        width: track.run
        height: Math.max(1, Style.space(2))
        radius: height / 2
        anchors.verticalCenter: parent.verticalCenter
        color: slider.theme.rule
      }

      Rectangle {
        x: track.knob / 2
        width: track.run * slider.share
        height: Math.max(1, Style.space(2))
        radius: height / 2
        anchors.verticalCenter: parent.verticalCenter
        color: slider.theme.strong
        opacity: slider.isAuto ? 0.45 : 1
      }

      Rectangle {
        x: track.run * slider.share
        width: track.knob
        height: width
        radius: width / 2
        anchors.verticalCenter: parent.verticalCenter
        color: slider.isAuto ? slider.theme.paper : slider.theme.strong
        border.width: slider.isAuto || slider.current ? Math.max(2, Style.space(2)) : 0
        border.color: slider.current ? slider.theme.accent : slider.theme.strong
        scale: track.pressed ? 1.15 : 1
        Behavior on scale { NumberAnimation { duration: Style.duration(80) } }
      }
    }
  }
}
