pragma ComponentBehavior: Bound

import QtQuick
import qs.Commons
import "Emergence.js" as Sims

// The verse of the day, as the page the reader opens on: the verse set large
// in a clearing, a slow simulation in the theme's colours all round it, and
// one clear way in. It lies under the panel's header, across the whole
// panel, and is laid over the reader's place rather than moving it: Enter
// goes back to where the reader was, and only "Read in context" turns the
// page.
//
// Nothing here runs unless the splash is on show and the panel is open.
Item {
  id: splash

  required property Theme theme
  // { reference, text, translation, date }
  property var reading: null
  property string dateLabel: ""
  // On show: the reader is in its daily mode.
  property bool shown: false
  // The panel is open; the field only moves while it is.
  property bool live: false
  property bool fullscreen: false
  // The header's height, which the splash runs under.
  property int topInset: 0
  // Which action the keyboard is on: 0 enter, 1 read in context, 2 another.
  property int cursor: 0
  // Which simulation. Each day starts on the next one along.
  property int sim: 0

  signal enterRequested()
  signal readRequested()
  signal anotherRequested()

  function move(delta) { splash.cursor = (splash.cursor + delta + 3) % 3; }
  function choose(delta) { splash.sim = Sims.simIndex(splash.sim + delta); }
  function pick(index) { if (index >= 0 && index < Sims.SIMS.length) splash.sim = index; }
  function activate() {
    if (splash.cursor === 1) splash.readRequested();
    else if (splash.cursor === 2) splash.anotherRequested();
    else splash.enterRequested();
  }
  // The splash asked for: back on Enter, and on a new day the next
  // simulation along.
  property string day: ""
  function reset(day) {
    splash.cursor = 0;
    if (day === splash.day) return;
    splash.day = day;
    splash.sim = Sims.seedOf(String(day)) % Sims.SIMS.length;
  }

  readonly property string body: reading && reading.text ? reading.text : ""
  readonly property int gutter: Style.space(fullscreen ? 40 : 24)
  readonly property int column: Math.min(Style.space(fullscreen ? 860 : 600), width - Style.space(fullscreen ? 160 : 96))
  // The verse, as large as its length lets it be.
  readonly property int verseSize: {
    var n = splash.body.length;
    var scale = splash.fullscreen
      ? (n > 520 ? 1.75 : (n > 340 ? 2.05 : (n > 180 ? 2.4 : 2.8)))
      : (n > 420 ? 1.42 : (n > 240 ? 1.6 : 1.84));
    return Math.round(Style.font.body * scale);
  }

  visible: field.opacity > 0 || words.opacity > 0

  // A new verse settles in rather than swapping under the eye.
  property real settle: 1
  onBodyChanged: { settling.stop(); splash.settle = 0; settling.start(); }
  NumberAnimation { id: settling; target: splash; property: "settle"; to: 1; duration: Style.duration(240); easing.type: Easing.OutCubic }

  // ---- The field, and the clearing in it -------------------------------
  Loader {
    id: field
    anchors.fill: parent
    active: splash.visible || splash.shown
    opacity: splash.shown ? 0.9 : 0
    scale: splash.shown ? 1 : 1.06
    // Arriving, the field comes up slowly behind the words; leaving, it
    // opens outward and is gone.
    Behavior on opacity { NumberAnimation { duration: Style.duration(splash.shown ? 700 : 420); easing.type: Easing.OutCubic } }
    Behavior on scale {
      enabled: !splash.shown
      NumberAnimation { duration: Style.duration(420); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut }
    }

    sourceComponent: Emergence {
      theme: splash.theme
      index: splash.sim
      running: splash.live && splash.visible
      seed: splash.reading && splash.reading.date ? splash.reading.date : splash.dateLabel
    }
  }

  // A soft clearing behind the words and a floor under the foot, painted
  // once at a small size and stretched: it is all gradient.
  Canvas {
    id: veil
    width: 256
    height: 256
    opacity: splash.shown ? 1 : 0
    transform: Scale { xScale: splash.width / veil.width; yScale: splash.height / veil.height }
    Behavior on opacity { NumberAnimation { duration: Style.duration(splash.shown ? 260 : 420); easing.type: Easing.OutCubic } }

    readonly property color paper: splash.theme.paper
    // The clearing, as shares of the splash: its centre and its two radii.
    readonly property real centre: splash.height > 0 ? (words.y + words.height / 2) / splash.height : 0.5
    readonly property real across: splash.width > 0 ? Math.min(0.72, (splash.column * 0.5 + Style.space(110)) / splash.width) : 0.5
    readonly property real down: splash.height > 0 ? Math.min(0.62, (words.height * 0.5 + Style.space(70)) / splash.height) : 0.5
    onPaperChanged: requestPaint()
    onCentreChanged: requestPaint()
    onAcrossChanged: requestPaint()
    onDownChanged: requestPaint()

    function tone(alpha) {
      return "rgba(" + Math.round(paper.r * 255) + "," + Math.round(paper.g * 255) + "," + Math.round(paper.b * 255) + "," + alpha + ")";
    }

    onPaint: {
      var ctx = getContext("2d");
      ctx.reset();
      ctx.save();
      ctx.translate(width / 2, height * centre);
      ctx.scale(width * across, height * down);
      var clearing = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      clearing.addColorStop(0, tone(0.96));
      clearing.addColorStop(0.55, tone(0.9));
      clearing.addColorStop(0.8, tone(0.5));
      clearing.addColorStop(1, tone(0));
      ctx.fillStyle = clearing;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      var floor = ctx.createLinearGradient(0, height, 0, height * 0.82);
      floor.addColorStop(0, tone(0.9));
      floor.addColorStop(0.45, tone(0.6));
      floor.addColorStop(1, tone(0));
      ctx.fillStyle = floor;
      ctx.fillRect(0, height * 0.82, width, height * 0.18);
      // And a little shade under the header's tools.
      var roof = ctx.createLinearGradient(0, 0, 0, height * 0.12);
      roof.addColorStop(0, tone(0.7));
      roof.addColorStop(1, tone(0));
      ctx.fillStyle = roof;
      ctx.fillRect(0, 0, width, height * 0.12);
    }
  }

  // ---- The words -------------------------------------------------------
  Column {
    id: words
    width: splash.column
    anchors.horizontalCenter: parent.horizontalCenter
    y: Math.round(splash.topInset + (foot.y - splash.topInset - height) / 2)
    spacing: 0
    opacity: splash.shown ? 1 : 0
    Behavior on opacity { NumberAnimation { duration: Style.duration(splash.shown ? 260 : 120); easing.type: Easing.OutCubic } }
    // The words rise a little into place.
    transform: Translate {
      y: splash.shown ? 0 : Style.space(8)
      Behavior on y { NumberAnimation { duration: Style.duration(splash.shown ? 260 : 0); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut } }
    }

    Dove {
      anchors.horizontalCenter: parent.horizontalCenter
      size: Style.space(splash.fullscreen ? 44 : 36)
      ring: true
      color: splash.theme.accent
    }

    Item { width: 1; height: Style.space(splash.fullscreen ? 22 : 16) }

    Caps {
      width: parent.width
      horizontalAlignment: Text.AlignHCenter
      text: splash.dateLabel
      color: splash.theme.muted
      font.family: splash.theme.ui
      font.letterSpacing: Style.font.caption * 0.22
    }

    Item { width: 1; height: Style.space(splash.fullscreen ? 34 : 24) }

    Text {
      id: passage
      width: parent.width
      height: Math.min(implicitHeight, Math.max(Style.space(90), splash.height - splash.topInset - foot.height - Style.space(splash.fullscreen ? 330 : 266)))
      horizontalAlignment: Text.AlignHCenter
      verticalAlignment: Text.AlignVCenter
      textFormat: Text.PlainText
      text: splash.body
      // Scripture's own tone: a step under full strength, so a large verse
      // is calm to read and not a glare.
      color: splash.theme.ink
      font.family: splash.theme.text
      font.pixelSize: Math.round(splash.verseSize * splash.theme.scale)
      font.letterSpacing: splash.fullscreen && !splash.theme.plain ? -0.2 : 0
      // Literata carries its own leading; this brings it to about 1.5, and
      // further for a script that needs the room.
      lineHeight: (splash.fullscreen ? 1.12 : 1.22) * splash.theme.spread
      wrapMode: Text.WordWrap
      fontSizeMode: Text.VerticalFit
      minimumPixelSize: Style.font.body
      elide: Text.ElideRight
      opacity: splash.settle
    }

    Item { width: 1; height: Style.space(splash.fullscreen ? 30 : 22) }

    Row {
      anchors.horizontalCenter: parent.horizontalCenter
      spacing: Style.space(8)
      opacity: splash.settle

      Text {
        anchors.verticalCenter: parent.verticalCenter
        textFormat: Text.PlainText
        text: "—"
        color: splash.theme.accent
        font.family: splash.theme.serif
        font.pixelSize: Style.font.heading
      }

      Text {
        anchors.verticalCenter: parent.verticalCenter
        textFormat: Text.PlainText
        text: splash.reading ? splash.reading.reference : ""
        color: splash.theme.strong
        font.family: splash.theme.label
        font.italic: !splash.theme.plain
        font.pixelSize: Style.font.heading + (splash.fullscreen ? 4 : 1)
        font.features: ({ "lnum": 1 })
      }
    }

    Item { width: 1; height: Style.space(7) }

    Caps {
      width: parent.width
      horizontalAlignment: Text.AlignHCenter
      text: splash.reading ? splash.reading.translation : ""
      color: splash.theme.muted
      font.family: splash.theme.ui
      opacity: splash.settle
    }

    Item { width: 1; height: Style.space(splash.fullscreen ? 38 : 28) }

    // The one way in.
    Item {
      id: enter
      anchors.horizontalCenter: parent.horizontalCenter
      width: enterRow.implicitWidth + Style.space(44)
      height: Style.space(splash.fullscreen ? 38 : 34)

      // The keyboard's ring, a little way off the button.
      Rectangle {
        anchors.fill: parent
        anchors.margins: -Style.space(3)
        radius: height / 2
        color: "transparent"
        border.width: Math.max(1, Style.space(1.5))
        border.color: splash.theme.accent
        visible: splash.cursor === 0
      }

      Rectangle {
        anchors.fill: parent
        radius: height / 2
        color: enterMouse.pressed ? splash.theme.soft : (enterMouse.containsMouse ? splash.theme.strong : splash.theme.ink)
        Behavior on color { ColorAnimation { duration: Style.duration(80) } }
      }

      Row {
        id: enterRow
        anchors.centerIn: parent
        spacing: Style.space(8)

        Text {
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: "Enter"
          color: splash.theme.paper
          font.family: splash.theme.ui
          font.pixelSize: Style.font.subtitle
          font.weight: Font.DemiBold
        }

        Text {
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: "↵"
          color: Util.mix(splash.theme.paper, splash.theme.ink, 0.35)
          font.family: splash.theme.ui
          font.pixelSize: Style.font.caption
        }
      }

      MouseArea {
        id: enterMouse
        anchors.fill: parent
        enabled: splash.shown
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onClicked: splash.enterRequested()
      }
    }

    Item { width: 1; height: Style.space(14) }

    Row {
      anchors.horizontalCenter: parent.horizontalCenter
      spacing: Style.space(6)

      Pill {
        theme: splash.theme
        quiet: true
        enabled: splash.shown
        text: "Read in context"
        hint: "c"
        cursor: splash.cursor === 1
        onClicked: splash.readRequested()
      }

      Pill {
        theme: splash.theme
        quiet: true
        enabled: splash.shown
        text: "Another verse"
        hint: "a"
        cursor: splash.cursor === 2
        onClicked: splash.anotherRequested()
      }
    }
  }

  // ---- The foot: what is moving, and the others to choose from ---------
  Item {
    id: foot
    anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
    anchors.leftMargin: splash.gutter
    anchors.rightMargin: splash.gutter
    height: Style.space(splash.fullscreen ? 96 : 56)
    opacity: splash.shown ? 1 : 0
    Behavior on opacity { NumberAnimation { duration: Style.duration(splash.shown ? 420 : 120); easing.type: Easing.OutCubic } }

    readonly property var entry: Sims.SIMS[Sims.simIndex(splash.sim)]

    Column {
      anchors.left: parent.left
      anchors.right: picker.left
      anchors.rightMargin: Style.space(24)
      anchors.bottom: parent.bottom
      anchors.bottomMargin: Style.space(splash.fullscreen ? 30 : 18)
      spacing: Style.space(9)

      Text {
        visible: splash.fullscreen
        width: Math.min(parent.width, Style.space(520))
        textFormat: Text.PlainText
        text: foot.entry.line
        color: splash.theme.soft
        font.family: splash.theme.serif
        font.italic: true
        font.pixelSize: Style.font.heading + 1
        wrapMode: Text.WordWrap
      }

      Row {
        spacing: Style.space(8)

        Caps {
          text: "—"
          color: splash.theme.accent
          font.family: splash.theme.ui
        }

        Caps {
          text: foot.entry.name
          color: splash.theme.muted
          font.family: splash.theme.ui
          font.letterSpacing: Style.font.caption * 0.18
        }

        Caps {
          text: "·   ← →   ·   Esc closes"
          color: splash.theme.faint
          font.family: splash.theme.ui
          font.capitalization: Font.MixedCase
          font.letterSpacing: 0
        }
      }
    }

    Row {
      id: picker
      anchors.right: parent.right
      anchors.rightMargin: -Style.space(6)
      anchors.bottom: parent.bottom
      anchors.bottomMargin: Style.space(splash.fullscreen ? 22 : 10)

      Repeater {
        model: Sims.SIMS.length

        Item {
          id: choice

          required property int index
          readonly property bool on: Sims.simIndex(splash.sim) === index

          width: Style.space(30)
          height: Style.space(30)

          Text {
            anchors.centerIn: parent
            textFormat: Text.PlainText
            text: "0" + (choice.index + 1)
            color: choice.on ? splash.theme.accent : (choiceMouse.containsMouse ? splash.theme.strong : splash.theme.muted)
            font.family: splash.theme.ui
            font.pixelSize: Style.font.caption
            font.letterSpacing: Style.font.caption * 0.08
          }

          Rectangle {
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.bottom: parent.bottom
            anchors.bottomMargin: Style.space(3)
            width: choice.on ? Style.space(14) : 0
            height: Math.max(1, Style.spacing.hairline)
            color: splash.theme.accent
            Behavior on width { NumberAnimation { duration: Style.duration(200); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut } }
          }

          MouseArea {
            id: choiceMouse
            anchors.fill: parent
            enabled: splash.shown
            hoverEnabled: true
            cursorShape: Qt.PointingHandCursor
            onClicked: splash.pick(choice.index)
          }
        }
      }
    }
  }
}
