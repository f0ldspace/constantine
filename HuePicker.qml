pragma ComponentBehavior: Bound

import QtQuick
import qs.Commons
import "ArtCard.js" as Art

// A colour of the reader's own, picked from a small field: the hue across,
// and its lightness from white at the top to black at the foot. What shows
// under the mark is the colour that is given (ArtCard.js, hueColour).
Item {
  id: picker

  required property Theme theme
  property real hue: 40
  property real light: 0.8
  property bool current: false

  signal picked(real hue, real light)
  signal released()

  height: Style.space(64)

  Rectangle {
    id: field
    anchors.fill: parent
    radius: Style.cornerRadius
    border.width: picker.current ? Math.max(2, Style.space(2)) : Math.max(1, Style.spacing.hairline)
    border.color: picker.current ? picker.theme.accent : picker.theme.rule
    gradient: Gradient {
      orientation: Gradient.Horizontal
      GradientStop { position: 0; color: Art.hueColour(0, 0.5) }
      GradientStop { position: 1 / 6; color: Art.hueColour(60, 0.5) }
      GradientStop { position: 2 / 6; color: Art.hueColour(120, 0.5) }
      GradientStop { position: 3 / 6; color: Art.hueColour(180, 0.5) }
      GradientStop { position: 4 / 6; color: Art.hueColour(240, 0.5) }
      GradientStop { position: 5 / 6; color: Art.hueColour(300, 0.5) }
      GradientStop { position: 1; color: Art.hueColour(359.99, 0.5) }
    }
  }

  Rectangle {
    anchors.fill: parent
    anchors.margins: field.border.width
    radius: Style.cornerRadius
    gradient: Gradient {
      GradientStop { position: 0; color: "#ffffffff" }
      GradientStop { position: 0.5; color: "#00ffffff" }
      GradientStop { position: 0.5001; color: "#00000000" }
      GradientStop { position: 1; color: "#ff000000" }
    }
  }

  Rectangle {
    x: Math.round(picker.hue / 360 * picker.width - width / 2)
    y: Math.round((1 - picker.light) * picker.height - height / 2)
    width: Style.space(12)
    height: width
    radius: width / 2
    color: Art.hueColour(picker.hue, picker.light)
    border.width: Math.max(2, Style.space(2))
    border.color: picker.light > 0.6 ? "#1b1611" : "#ffffff"
  }

  MouseArea {
    anchors.fill: parent
    cursorShape: Qt.CrossCursor
    preventStealing: true
    function pick(mouse) {
      picker.picked(Math.max(0, Math.min(359.9, mouse.x / width * 360)), Math.max(0.04, Math.min(0.97, 1 - mouse.y / height)));
    }
    onPressed: function(mouse) { pick(mouse); }
    onPositionChanged: function(mouse) { if (pressed) pick(mouse); }
    onReleased: picker.released()
    onCanceled: picker.released()
  }
}
