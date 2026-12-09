import QtQuick
import QtQuick.Shapes

// The glyph of the verse of the day: a four-pointed morning star, taller than
// it is wide, at the size of the header's other tools. The app's own mark is
// the dove (Dove.qml).
Item {
  id: star

  property color color: "white"
  property real size: 16

  readonly property real box: 16
  readonly property real unit: size / box
  readonly property real mid: box / 2

  width: size
  height: size

  Shape {
    width: star.box
    height: star.box
    scale: star.unit
    transformOrigin: Item.TopLeft
    preferredRendererType: Shape.CurveRenderer

    ShapePath {
      strokeWidth: -1
      fillColor: star.color
      startX: star.mid; startY: star.mid - 8
      PathQuad { x: star.mid + 6.4; y: star.mid; controlX: star.mid + 1.5; controlY: star.mid - 1.5 }
      PathQuad { x: star.mid; y: star.mid + 8; controlX: star.mid + 1.5; controlY: star.mid + 1.5 }
      PathQuad { x: star.mid - 6.4; y: star.mid; controlX: star.mid - 1.5; controlY: star.mid + 1.5 }
      PathQuad { x: star.mid; y: star.mid - 8; controlX: star.mid - 1.5; controlY: star.mid - 1.5 }
    }
  }
}
