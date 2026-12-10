import QtQuick
import qs.Commons

// A quiet text button: a label, an optional lead before it and key hint after
// it, and one of three looks.
// `primary` fills with the accent wash, `current` marks the chosen one of a
// set, and `cursor` draws the keyboard cursor so the focused action is never
// a guess.
Rectangle {
  id: pill

  required property Theme theme
  property string text: ""
  property string hint: ""
  property string lead: ""
  property string leadFamily: ""
  property int leadWidth: 0
  property string icon: ""
  property bool primary: false
  property bool current: false
  property bool cursor: false
  property bool quiet: false
  property int textSize: Style.font.bodySmall

  signal clicked()

  implicitWidth: row.implicitWidth + Style.space(quiet ? 16 : 24)
  implicitHeight: Style.space(quiet ? 24 : 30)
  radius: Style.cornerRadius
  color: mouse.pressed ? theme.hover
    : (current || primary ? theme.accentWash : (mouse.containsMouse || cursor ? theme.hover : (quiet ? "transparent" : theme.wash)))
  border.width: cursor ? Math.max(1, Style.space(1)) : 0
  border.color: theme.accent
  opacity: enabled ? 1 : 0.4

  Behavior on color { ColorAnimation { duration: Style.duration(80) } }

  Row {
    id: row
    anchors.centerIn: parent
    spacing: Style.space(7)

    Text {
      visible: pill.icon !== ""
      anchors.verticalCenter: parent.verticalCenter
      textFormat: Text.PlainText
      text: pill.icon
      color: pill.current || pill.primary ? pill.theme.accent : pill.theme.soft
      font.family: pill.theme.ui
      font.pixelSize: pill.textSize
    }

    // What comes before the label and yields to it: cut short where there is
    // no room, so the label itself never is.
    Text {
      visible: pill.lead !== ""
      anchors.verticalCenter: parent.verticalCenter
      width: pill.leadWidth > 0 ? Math.min(implicitWidth, pill.leadWidth) : implicitWidth
      textFormat: Text.PlainText
      text: pill.lead
      color: pill.current || pill.primary ? pill.theme.accent : pill.theme.strong
      font.family: pill.leadFamily !== "" ? pill.leadFamily : pill.theme.ui
      font.pixelSize: pill.textSize
      elide: Text.ElideRight
    }

    Text {
      visible: pill.lead !== ""
      anchors.verticalCenter: parent.verticalCenter
      textFormat: Text.PlainText
      text: "·"
      color: pill.theme.faint
      font.family: pill.theme.ui
      font.pixelSize: pill.textSize
    }

    Text {
      anchors.verticalCenter: parent.verticalCenter
      textFormat: Text.PlainText
      text: pill.text
      color: pill.current || pill.primary ? pill.theme.accent : pill.theme.strong
      font.family: pill.theme.ui
      font.pixelSize: pill.textSize
    }

    Text {
      visible: pill.hint !== ""
      anchors.verticalCenter: parent.verticalCenter
      textFormat: Text.PlainText
      text: pill.hint
      color: pill.theme.faint
      font.family: pill.theme.ui
      font.pixelSize: Style.font.caption
    }
  }

  MouseArea {
    id: mouse
    anchors.fill: parent
    hoverEnabled: true
    cursorShape: Qt.PointingHandCursor
    onClicked: pill.clicked()
  }
}
