pragma ComponentBehavior: Bound

import QtQuick
import qs.Commons
import "ArtCard.js" as Art

// The share page and its card editor: the verse card shown large, and beside
// it what it is made of, in sections, and the ways to take it. There are two
// cards: the dark one, and Artwork, the verse over a picture of the reader's
// own, which has a Text, a Style and a Picture section as the website's
// editor does (web/app/editor.js), keeping the same look (ArtCard.js, LOOK).
// Every change shows at once on the card itself, which is laid out at full
// size and shown scaled down; the PNG is that same card, so the picture
// saved is the picture seen.
Item {
  id: share

  required property Theme theme
  // { reference, body, translation }
  property var shared: ({})
  // { card: "dark" | "art", shape, current, items: [{ id, file, thumb, look }] }
  property var art: ({})
  // Where the pictures are kept.
  property string artDir: ""
  // A picture is being added.
  property bool busy: false
  // Across the whole screen there is no window left in sight to drag a
  // picture from, so dropping one is only offered on the card.
  property bool fullscreen: false

  signal imageRequested()
  signal textRequested()
  signal saveRequested()
  signal chooseRequested()
  signal browseRequested()
  signal pictureDropped(string path)
  signal pictureRemoved(string id)
  signal pictureFailed(string id)
  signal artEdited(var changes)
  signal lookEdited(string id, var look)

  readonly property bool withArt: share.art.card === "art"
  readonly property var items: share.art.items || []
  readonly property var item: {
    for (var i = 0; i < share.items.length; i++) if (share.items[i].id === share.art.current) return share.items[i];
    return share.items.length ? share.items[0] : null;
  }
  readonly property string itemId: share.item ? share.item.id : ""
  readonly property string shape: share.withArt && Art.SHAPES[share.art.shape] ? share.art.shape : "portrait"
  // There is a picture, and so a card to edit.
  readonly property bool editing: share.withArt && share.item !== null
  // The look of the picture in hand. It is changed here as the card is
  // edited, and handed back to be remembered when the hand lets go.
  property var look: Art.look(null)
  readonly property var info: artCard.info
  onItemIdChanged: share.begin()
  Component.onCompleted: share.begin()

  readonly property var cardSize: share.withArt ? Art.shapeSize(share.shape) : [900, 1200]
  readonly property int sideWidth: Style.space(share.fullscreen && width > Style.space(1200) ? 360 : 316)
  readonly property int gutter: Style.space(28)
  readonly property real fit: {
    var byWidth = (width - sideWidth - gutter - Style.space(36)) / cardSize[0];
    var byHeight = (height - Style.space(20)) / cardSize[1];
    return Math.max(0.12, Math.min(share.withArt ? 0.66 : 0.78, Math.min(byWidth, byHeight)));
  }

  // Writes the full-size card to `path` and tells `done` whether it did.
  function saveTo(path, done) {
    if (share.withArt) { artCard.save(path, done); return; }
    full.grabToImage(function(result) { done(!!result && result.saveToFile(path)); });
  }

  // Whether there is a card to take.
  readonly property bool takeable: !share.withArt || artCard.ready
  // For a preview or a test to ask how the card was set.
  readonly property alias artwork: artCard

  // ---- Changing the look -------------------------------------------------
  // While a slider or the pointer is moving, the card follows with its own
  // choices held still (`edit`); when it is let go the card is set in full,
  // the change joins the history, and the look is kept with the picture
  // (`settle`). A choice made at a stroke does both (`choose`).
  property var past: []
  property int at: -1
  readonly property bool canUndo: share.editing && share.at > 0
  readonly property bool canRedo: share.editing && share.at < share.past.length - 1

  function begin() {
    quiet.stop();
    artCard.hold = false;
    share.look = Art.look(share.item ? share.item.look : null);
    share.past = share.item ? [JSON.stringify(share.look)] : [];
    share.at = share.past.length - 1;
    share.picking = false;
  }
  function edit(changes) {
    if (!share.editing) return;
    artCard.hold = true;
    share.look = Art.look(Object.assign({}, share.look, changes));
  }
  function settle() {
    quiet.stop();
    artCard.hold = false;
    if (!share.editing) return;
    var now = JSON.stringify(share.look);
    if (now === share.past[share.at]) return;
    var kept = share.past.slice(Math.max(0, share.at - 78), share.at + 1);
    kept.push(now);
    share.past = kept;
    share.at = kept.length - 1;
    share.lookEdited(share.itemId, share.look);
  }
  function choose(changes) {
    if (!share.editing) return;
    share.look = Art.look(Object.assign({}, share.look, changes));
    share.settle();
  }
  // A change from the keys or the wheel: it settles when they fall quiet.
  function nudge(changes) {
    share.edit(changes);
    quiet.restart();
  }
  function setLook(changes, keep) {
    if (keep === false) share.edit(changes);
    else share.choose(changes);
  }
  function travel(by) {
    if (!share.editing || share.at + by < 0 || share.at + by >= share.past.length) return;
    quiet.stop();
    artCard.hold = false;
    share.at += by;
    share.look = Art.look(JSON.parse(share.past[share.at]));
    share.lookEdited(share.itemId, share.look);
  }
  function undo() { share.travel(-1); }
  function redo() { share.travel(1); }

  Timer { id: quiet; interval: 380; onTriggered: share.settle() }

  // The sliders, by the names ArtCard.js gives them.
  function slideTo(key, value) { share.edit(Art.slide(share.look, key, value, share.info)); }
  function slideBy(key, by) { share.nudge(Art.slide(share.look, key, 0, share.info, by)); }
  function slideAuto(key) { share.choose(Art.slideAuto(share.look, key)); }
  function reset(part) { share.choose(Art.resetPart(share.look, part)); }

  // "May be hard to read": what the reader's own choices leave under the
  // words. It keeps its word while something is being moved.
  property bool hard: false
  readonly property var contrast: share.info.contrast
  onContrastChanged: if (share.contrast !== null && share.contrast !== undefined) share.hard = share.contrast < 3
  onEditingChanged: if (!share.editing) share.hard = false

  // The colour in use, and the picker for one of the reader's own.
  property bool picking: false
  readonly property bool ownColour: {
    if (share.look.colour === "") return false;
    for (var i = 0; i < Art.INKS.length; i++) if (Art.INKS[i][0] === share.look.colour) return false;
    return true;
  }
  readonly property var hueNow: Art.hueOf(share.look.colour !== "" ? share.look.colour : "#e6c98a")
  // The picker keeps its own place, so a grey does not send the mark home.
  property real hue: 40
  property real light: 0.8
  function openPicker() {
    share.hue = share.hueNow.hue; share.light = share.hueNow.light;
    share.picking = true;
  }
  function colourName() {
    if (share.look.colour === "") return share.look.tone === "auto" ? "Automatic" : share.look.tone === "dark" ? "Dark" : "Light";
    for (var i = 0; i < Art.INKS.length; i++) if (Art.INKS[i][0] === share.look.colour) return Art.INKS[i][1];
    return "Your own";
  }
  // The swatch that is lit: a colour, or the tone the `k` key chose.
  function swatchOn(value) {
    if (share.look.colour !== "") return share.look.colour === value;
    if (value === "") return share.look.tone === "auto";
    return (share.look.tone === "light" && value === "#f7f1e4") || (share.look.tone === "dark" && value === "#1b1611");
  }

  // ---- The sections, and the keys ------------------------------------------
  readonly property var tabs: [["card", "Card"], ["text", "Text"], ["style", "Style"], ["picture", "Picture"]]
  property string tab: "card"
  readonly property string section: share.editing ? share.tab : "card"
  // The control the keyboard is on, by name; "" is none, and the arrow keys
  // then do what they always did on this page.
  property string cursor: ""
  readonly property var order: {
    if (share.section === "text") {
      var text = share.theme.plain ? [] : ["face"];
      text.push("scale", "measure", "align", "place", "leading");
      if (share.info.tracks !== false) text.push("tracking");
      text.push("abbrev");
      if (!share.theme.plain) text.push("quotes");
      text.push("refSize", "reset");
      return text;
    }
    if (share.section === "style") return ["colour"].concat(share.picking ? ["hue", "light"] : [], ["shadow", "shadowSoft", "veilShape", "veil", "veilColour", "reset"]);
    if (share.section === "picture") return ["zoom", "bright", "contrast", "sat", "filter", "blur", "dove", "reset"];
    return share.withArt ? ["card", "shape", "picture"] : ["card"];
  }
  onSectionChanged: { share.cursor = ""; tray.contentY = 0; }
  onOrderChanged: if (share.cursor !== "" && share.order.indexOf(share.cursor) < 0) share.cursor = ""

  function setTab(name) { if (share.editing || name === "card") share.tab = name; }
  function stepTab(by) {
    if (!share.editing) return;
    var index = 0;
    for (var i = 0; i < share.tabs.length; i++) if (share.tabs[i][0] === share.tab) index = i;
    share.tab = share.tabs[(index + by + share.tabs.length) % share.tabs.length][0];
  }
  function pickTab(index) { if (index >= 0 && index < share.tabs.length) share.setTab(share.tabs[index][0]); }

  function cycle(list, value, by) { return list[(list.indexOf(value) + (by || 1) + list.length) % list.length]; }
  function toggleCard() { share.artEdited({ card: share.withArt ? "dark" : "art" }); }
  function cycleShape(by) { if (share.withArt) share.artEdited({ shape: cycle(Art.SHAPE_NAMES, share.shape, by) }); }
  function cyclePlace(by) { if (share.editing) share.choose({ place: cycle(Art.PLACES, share.look.place, by), x: 0.5 }); }
  function cycleTone() { if (share.editing) share.choose({ tone: cycle(Art.TONES, share.look.tone), colour: "" }); }
  function stepPicture(delta) {
    if (!share.withArt || share.items.length < 2) return;
    var index = 0;
    for (var i = 0; i < share.items.length; i++) if (share.items[i].id === share.itemId) index = i;
    share.artEdited({ current: share.items[(index + delta + share.items.length) % share.items.length].id });
  }
  function zoomBy(factor) { if (share.editing) share.nudge({ zoom: share.look.zoom * factor }); }
  function sizeBy(steps) { if (share.editing) share.slideBy("scale", steps); }
  function removeCurrent() { if (share.withArt && share.item) share.pictureRemoved(share.itemId); }
  // + and −: the words' size in the Text section, the picture's nearness in
  // the others.
  function plus(by) {
    if (share.section === "text") share.sizeBy(by);
    else share.zoomBy(by > 0 ? 1.1 : 1 / 1.1);
  }

  // The arrow keys. Up and down walk the controls of the section; left and
  // right change the one the keyboard is on.
  function move(dx, dy) {
    if (dy) {
      // `k` has always changed the ink here, and the key catcher reads it as
      // a step up; so it still does until a control has been walked to.
      if (share.cursor === "" && dy < 0) { share.cycleTone(); return; }
      var index = share.order.indexOf(share.cursor) + dy;
      share.cursor = index < 0 || index >= share.order.length ? "" : share.order[index];
      share.reveal();
    } else if (dx) {
      if (share.cursor === "") share.stepPicture(dx);
      else share.adjust(dx);
    }
  }
  function adjust(dx) {
    var key = share.cursor, at = share.look;
    if (Art.SLIDERS[key]) share.slideBy(key, dx);
    else if (key === "card") share.toggleCard();
    else if (key === "shape") share.cycleShape(dx);
    else if (key === "picture") share.stepPicture(dx);
    else if (key === "face") share.choose({ face: cycle(Art.FACES.map(function(face) { return face.id; }), at.face, dx) });
    else if (key === "align") share.choose({ align: cycle(Art.ALIGNS, at.align === "auto" ? share.info.align || "justify" : at.align, dx) });
    else if (key === "place") share.cyclePlace(dx);
    else if (key === "abbrev" || key === "quotes" || key === "dove") share.flip(key);
    else if (key === "colour") {
      var inks = [""].concat(Art.INKS.map(function(ink) { return ink[0]; })), now = inks.indexOf(at.colour);
      share.choose({ colour: inks[((now < 0 ? 0 : now) + dx + inks.length) % inks.length], tone: "auto" });
    }
    else if (key === "hue") { share.hue = (share.hue + dx * 8 + 360) % 360; share.nudge({ colour: Art.hueColour(share.hue, share.light), tone: "auto" }); }
    else if (key === "light") { share.light = Math.max(0.04, Math.min(0.97, share.light + dx * 0.04)); share.nudge({ colour: Art.hueColour(share.hue, share.light), tone: "auto" }); }
    else if (key === "veilShape") share.choose({ veilShape: cycle(Art.VEILS, at.veilShape, dx) });
    else if (key === "veilColour") share.choose({ veilColour: cycle(Art.VEIL_COLOURS, at.veilColour, dx) });
    else if (key === "filter") share.choose({ filter: cycle(Art.FILTER_NAMES, at.filter, dx) });
  }
  function flip(key) { var changes = {}; changes[key] = share.look[key] === false; share.choose(changes); }
  // Space: the control the keyboard is on, pressed.
  function activate() {
    var key = share.cursor;
    if (key === "abbrev" || key === "quotes" || key === "dove") share.flip(key);
    else if (key === "reset") share.reset(share.section);
    else if (key === "colour") { if (share.picking) share.picking = false; else share.openPicker(); }
    else if (key === "card") share.toggleCard();
    else if (Art.SLIDERS[key] && Art.SLIDERS[key].auto) share.slideAuto(key);
  }
  // 0: the control the keyboard is on, back to what the card would choose.
  function restore() {
    var key = share.cursor;
    if (Art.SLIDERS[key]) share.slideAuto(key);
    else if (key === "colour" || key === "hue" || key === "light") share.choose({ colour: "", tone: "auto" });
    else if (key !== "" && key !== "card" && key !== "shape" && key !== "picture" && key !== "reset") {
      var changes = {}; changes[key] = Art.LOOK[key];
      if (key === "place") changes.x = 0.5;
      share.choose(changes);
    }
  }

  // The controls of the section in view, by name, so the tray can follow
  // the keyboard.
  property var spots: ({})
  function reveal() {
    var spot = share.spots[share.cursor];
    if (!spot) return;
    var top = spot.mapToItem(tray.contentItem, 0, 0).y, room = Style.space(12);
    if (top - room < tray.contentY) tray.contentY = Math.max(0, top - room);
    else if (top + spot.height + room > tray.contentY + tray.height) tray.contentY = Math.min(Math.max(0, tray.contentHeight - tray.height), top + spot.height + room - tray.height);
  }

  // ---- The card ---------------------------------------------------------
  Item {
    id: stage
    x: Math.max(Style.space(12), Math.round((share.width - frame.width - share.gutter - share.sideWidth) / 2))
    width: frame.width
    height: parent.height

    Item {
      id: frame
      width: Math.round(share.cardSize[0] * share.fit)
      height: Math.round(share.cardSize[1] * share.fit)
      anchors.verticalCenter: parent.verticalCenter

      ShareCard {
        id: preview
        visible: !share.withArt
        scale: share.fit
        transformOrigin: Item.TopLeft
        reference: share.shared.reference || ""
        body: share.shared.body || ""
        translation: share.shared.translation || ""
        serif: share.theme.text
        leading: share.theme.spread
        plain: share.theme.plain
      }

      Item {
        // The card is laid out at full size and shown smaller through a
        // mipmapped layer, so the small letters stay clean.
        visible: share.editing
        width: artCard.width
        height: artCard.height
        scale: share.fit
        transformOrigin: Item.TopLeft
        layer.enabled: visible
        layer.smooth: true
        layer.mipmap: true

        ArtCard {
          id: artCard
          body: share.shared.body || ""
          reference: share.shared.reference || ""
          abbrev: share.shared.translation || ""
          lang: share.theme.language
          rtl: share.theme.rtl
          plain: share.theme.plain
          scriptFamily: share.theme.text
          labelFamily: share.theme.label
          literataFamily: share.theme.serif
          fallbackFamily: share.theme.serif
          shape: share.shape
          picture: share.item ? share.artDir + "/" + share.item.file : ""
          thumb: share.item && share.item.thumb ? share.artDir + "/" + share.item.thumb : ""
          look: share.look
          // A picture that cannot be read is let go, once this has settled.
          onFailedChanged: {
            var id = share.itemId;
            if (failed && id !== "") Qt.callLater(function() { share.pictureFailed(id); });
          }
        }
      }

      // Drag the picture to place it; the wheel brings it nearer. With Ctrl,
      // or over the words, the wheel sizes the words.
      MouseArea {
        id: hand

        property real lastX: 0
        property real lastY: 0

        anchors.fill: parent
        enabled: share.withArt && artCard.ready
        cursorShape: enabled ? (pressed ? Qt.ClosedHandCursor : Qt.OpenHandCursor) : Qt.ArrowCursor
        onPressed: function(mouse) { lastX = mouse.x; lastY = mouse.y; }
        onPositionChanged: function(mouse) {
          if (!pressed) return;
          var at = artCard.frame(), changes = {};
          var dx = (mouse.x - lastX) / share.fit, dy = (mouse.y - lastY) / share.fit;
          lastX = mouse.x; lastY = mouse.y;
          if (at.w > artCard.width + 1) changes.fx = share.look.fx - dx / (at.w - artCard.width);
          if (at.h > artCard.height + 1) changes.fy = share.look.fy - dy / (at.h - artCard.height);
          share.edit(changes);
        }
        onReleased: share.settle()
        onCanceled: share.settle()
        onWheel: function(wheel) { frame.wheeled(wheel, (wheel.modifiers & Qt.ControlModifier) !== 0); }
      }

      function wheeled(wheel, words) {
        var turn = wheel.angleDelta.y !== 0 ? wheel.angleDelta.y / 120 : wheel.pixelDelta.y / 60;
        if (words) share.nudge({ scale: Math.round(Math.max(0.4, Math.min(2.5, share.look.scale * Math.exp(turn * 0.06))) * 100) / 100 });
        else share.nudge({ zoom: Math.round(share.look.zoom * Math.exp(turn * 0.1) * 100) / 100 });
        wheel.accepted = true;
      }

      // A pinch on the touchpad: over the words it sizes them, elsewhere it
      // brings the picture nearer.
      PinchHandler {
        id: pinch
        enabled: hand.enabled
        target: null
        acceptedDevices: PointerDevice.TouchPad | PointerDevice.TouchScreen
        property real from: 1
        property bool words: false
        onActiveChanged: {
          if (active) {
            words = box.visible && centroid.position.x >= box.x && centroid.position.x <= box.x + box.width
              && centroid.position.y >= box.y && centroid.position.y <= box.y + box.height;
            from = words ? share.look.scale : share.look.zoom;
          } else share.settle();
        }
        onActiveScaleChanged: {
          if (!active || activeScale <= 0) return;
          if (words) share.edit({ scale: Math.max(0.4, Math.min(2.5, from * activeScale)) });
          else share.edit({ zoom: from * activeScale });
        }
      }

      // The guides the words are drawn to: the centre line and the thirds.
      Rectangle {
        visible: box.guideX !== null
        x: Math.round((box.guideX || 0) * frame.width)
        width: Math.max(1, Style.spacing.hairline)
        height: parent.height
        color: share.theme.accent
      }
      Rectangle {
        visible: box.guideY !== null
        y: Math.round((box.guideY || 0) * frame.height)
        width: parent.width
        height: Math.max(1, Style.spacing.hairline)
        color: share.theme.accent
      }

      // The words' box: drag it to place the words; drag its corner for
      // their size, and its side for the length of the line.
      Item {
        id: box

        readonly property var rect: share.info.box || [0, 0, 0, 0]
        property var guideX: null
        property var guideY: null
        // What is being dragged ("move", "scale", "measure"), and from where.
        property string mode: ""
        property var from: null
        readonly property bool shown: mover.containsMouse || sizer.containsMouse || widener.containsMouse || mode !== "" || share.section === "text"

        visible: share.editing && artCard.ready && share.info.box !== undefined
        x: rect[0] * share.fit
        y: rect[1] * share.fit
        width: (rect[2] - rect[0]) * share.fit
        height: (rect[3] - rect[1]) * share.fit

        function grab(name, area, mouse) {
          var point = area.mapToItem(frame, mouse.x, mouse.y), centre = Art.centreOf(share.info);
          box.mode = name;
          box.from = { x: point.x, y: point.y, cx: centre[0], cy: centre[1], scale: share.look.scale, measure: share.look.measure, left: box.x, top: box.y, moved: false };
        }
        function drag(area, mouse) {
          if (box.mode === "" || !box.from) return;
          var point = area.mapToItem(frame, mouse.x, mouse.y), from = box.from, dx = point.x - from.x, dy = point.y - from.y;
          if (!from.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
          from.moved = true;
          if (box.mode === "move") {
            var to = Art.moveWords(share.info, from.cx + dx / frame.width, from.cy + dy / frame.height, !(mouse.modifiers & Qt.AltModifier));
            box.guideX = to.guideX; box.guideY = to.guideY;
            share.edit({ place: "free", x: to.x, y: to.y });
          } else if (box.mode === "scale") {
            var k = Math.sqrt(Math.pow(point.x - from.left, 2) + Math.pow(point.y - from.top, 2))
              / Math.max(20, Math.sqrt(Math.pow(from.x - from.left, 2) + Math.pow(from.y - from.top, 2))), next = from.scale * k;
            share.edit({ scale: Math.abs(next - 1) < 0.02 ? 1 : Math.round(Math.max(0.4, Math.min(2.5, next)) * 100) / 100 });
          } else {
            share.edit({ measure: Math.round(Math.max(0.3, Math.min(0.94, from.measure + 2 * dx / frame.width)) * 1000) / 1000 });
          }
        }
        function drop() {
          var moved = box.from && box.from.moved;
          box.mode = ""; box.from = null; box.guideX = null; box.guideY = null;
          if (moved) share.settle();
        }

        Rectangle {
          anchors.fill: parent
          anchors.margins: -Style.space(4)
          visible: box.shown
          color: "transparent"
          radius: Style.space(3)
          border.width: Math.max(1, Style.spacing.hairline)
          border.color: box.mode !== "" ? share.theme.accent : Qt.rgba(1, 1, 1, 0.7)

          Rectangle {
            anchors.fill: parent
            anchors.margins: -border.width
            color: "transparent"
            radius: parent.radius + border.width
            border.width: Math.max(1, Style.spacing.hairline)
            border.color: Qt.rgba(0, 0, 0, 0.35)
          }
        }

        MouseArea {
          id: mover
          anchors.fill: parent
          hoverEnabled: true
          cursorShape: Qt.SizeAllCursor
          preventStealing: true
          onPressed: function(mouse) { box.grab("move", mover, mouse); }
          onPositionChanged: function(mouse) { if (pressed) box.drag(mover, mouse); }
          onReleased: box.drop()
          onCanceled: box.drop()
          onWheel: function(wheel) { frame.wheeled(wheel, true); }
        }

        Handle {
          x: parent.width + Style.space(4) - width / 2
          y: parent.height / 2 - height / 2

          MouseArea {
            id: widener
            anchors.fill: parent
            anchors.margins: -Style.space(6)
            hoverEnabled: true
            cursorShape: Qt.SizeHorCursor
            preventStealing: true
            onPressed: function(mouse) { box.grab("measure", widener, mouse); }
            onPositionChanged: function(mouse) { if (pressed) box.drag(widener, mouse); }
            onReleased: box.drop()
            onCanceled: box.drop()
          }
        }

        Handle {
          x: parent.width + Style.space(4) - width / 2
          y: parent.height + Style.space(4) - height / 2

          MouseArea {
            id: sizer
            anchors.fill: parent
            anchors.margins: -Style.space(6)
            hoverEnabled: true
            cursorShape: Qt.SizeFDiagCursor
            preventStealing: true
            onPressed: function(mouse) { box.grab("scale", sizer, mouse); }
            onPositionChanged: function(mouse) { if (pressed) box.drag(sizer, mouse); }
            onReleased: box.drop()
            onCanceled: box.drop()
          }
        }
      }

      // The quiet warning, on the card's upper edge.
      Rectangle {
        visible: share.editing && artCard.ready && share.hard
        anchors.horizontalCenter: parent.horizontalCenter
        y: Style.space(10)
        width: warning.implicitWidth + Style.space(20)
        height: Style.space(24)
        radius: height / 2
        color: Qt.rgba(0.08, 0.07, 0.055, 0.86)
        border.width: Math.max(1, Style.spacing.hairline)
        border.color: Qt.rgba(1, 1, 1, 0.22)

        Text {
          id: warning
          anchors.centerIn: parent
          textFormat: Text.PlainText
          text: "May be hard to read"
          color: "#f7f1e4"
          font.family: share.theme.ui
          font.pixelSize: Style.font.caption
        }
      }

      // No picture yet: the place to put one.
      Rectangle {
        anchors.fill: parent
        visible: share.withArt && (share.item === null || !artCard.ready)
        color: share.theme.raised
        border.width: Math.max(1, Style.spacing.hairline)
        border.color: empty.containsMouse || drop.containsDrag ? share.theme.accent : share.theme.rule

        Column {
          anchors.centerIn: parent
          width: parent.width - Style.space(48)
          spacing: Style.space(8)

          Dove {
            anchors.horizontalCenter: parent.horizontalCenter
            size: Style.space(26)
            color: share.theme.faint
            visible: share.item === null && !share.busy
          }

          Text {
            width: parent.width
            horizontalAlignment: Text.AlignHCenter
            textFormat: Text.PlainText
            wrapMode: Text.WordWrap
            text: share.busy || share.item !== null ? "Preparing the picture…" : "Choose a picture…"
            color: share.theme.strong
            font.family: share.theme.serif
            font.pixelSize: Style.font.title
          }

          Text {
            width: parent.width
            visible: share.item === null && !share.busy
            horizontalAlignment: Text.AlignHCenter
            textFormat: Text.PlainText
            wrapMode: Text.WordWrap
            text: "A painting or a photograph of your own, behind the verse. Press p for your pictures, or o for any file"
              + (share.fullscreen ? "." : "; or drop one here.")
            color: share.theme.soft
            font.family: share.theme.serif
            font.pixelSize: Style.font.body
          }
        }

        MouseArea {
          id: empty
          anchors.fill: parent
          enabled: share.item === null && !share.busy
          hoverEnabled: true
          cursorShape: enabled ? Qt.PointingHandCursor : Qt.ArrowCursor
          onClicked: share.chooseRequested()
        }
      }
    }
  }

  // ---- What the card is made of ------------------------------------------
  // A control of the tray: its name over it, a note beside the name, and a
  // mark while the keyboard is on it.
  component Field: Column {
    id: field

    property string key: ""
    property string label: ""
    property string note: ""
    readonly property bool current: key !== "" && share.cursor === key

    width: parent ? parent.width : 0
    spacing: Style.space(6)
    Component.onCompleted: if (key !== "") share.spots[key] = field

    Item {
      width: parent.width
      height: Style.space(16)
      visible: field.label !== ""

      Row {
        anchors.verticalCenter: parent.verticalCenter
        spacing: Style.space(6)

        Rectangle {
          visible: field.current
          anchors.verticalCenter: parent.verticalCenter
          width: Style.space(3)
          height: Style.space(10)
          radius: width / 2
          color: share.theme.accent
        }

        Caps { text: field.label; color: field.current ? share.theme.strong : share.theme.faint; font.family: share.theme.ui }
      }

      Text {
        anchors.right: parent.right
        anchors.verticalCenter: parent.verticalCenter
        textFormat: Text.PlainText
        text: field.current && field.note === "" ? "← →" : field.note
        color: share.theme.soft
        opacity: field.note === "" ? 0.7 : 1
        font.family: share.theme.ui
        font.pixelSize: Style.font.caption
      }
    }
  }

  // One of a few, as a row of pills.
  component Choice: Field {
    id: choice

    // [[value, name], ...]
    property var options: []
    property string value: ""
    signal chosen(string value)

    Flow {
      width: parent.width
      spacing: Style.space(4)

      Repeater {
        model: choice.options

        Pill {
          required property var modelData
          theme: share.theme
          quiet: true
          text: modelData[1]
          current: choice.value === modelData[0]
          onClicked: choice.chosen(modelData[0])
        }
      }
    }
  }

  // A slider of the look, by the name ArtCard.js gives it.
  component Slide: EditSlider {
    id: slide

    property string key: ""
    readonly property var def: Art.SLIDERS[key]

    width: parent ? parent.width : 0
    theme: share.theme
    label: def.label
    from: def.min
    to: def.max
    value: def.get(share.look, share.info)
    valueText: def.text(share.look, share.info)
    auto: def.auto !== undefined
    isAuto: def.auto !== undefined && def.auto(share.look)
    buttons: def.buttons === true
    current: share.cursor === key
    onMoved: function(value) { share.slideTo(slide.key, value); }
    onReleased: share.settle()
    onStepped: function(by) { share.choose(Art.slide(share.look, slide.key, 0, share.info, by)); }
    onAutoRequested: share.slideAuto(slide.key)
    Component.onCompleted: share.spots[key] = slide
  }

  // On or off.
  component Flip: Item {
    id: flipper

    property string key: ""
    property string label: ""
    readonly property bool on: share.look[key] !== false
    readonly property bool current: share.cursor === key

    width: parent ? parent.width : 0
    height: Style.space(24)
    Component.onCompleted: share.spots[key] = flipper

    Row {
      anchors.verticalCenter: parent.verticalCenter
      spacing: Style.space(6)

      Rectangle {
        visible: flipper.current
        anchors.verticalCenter: parent.verticalCenter
        width: Style.space(3)
        height: Style.space(10)
        radius: width / 2
        color: share.theme.accent
      }

      Caps { text: flipper.label; color: flipper.current ? share.theme.strong : share.theme.faint; font.family: share.theme.ui }
    }

    Rectangle {
      anchors.right: parent.right
      anchors.verticalCenter: parent.verticalCenter
      width: Style.space(36)
      height: Style.space(20)
      radius: height / 2
      color: flipper.on ? share.theme.strong : "transparent"
      border.width: flipper.on ? 0 : Math.max(1, Style.spacing.hairline)
      border.color: share.theme.faint

      Rectangle {
        x: flipper.on ? parent.width - width - Style.space(3) : Style.space(3)
        anchors.verticalCenter: parent.verticalCenter
        width: Style.space(14)
        height: width
        radius: width / 2
        color: flipper.on ? share.theme.paper : share.theme.faint
        Behavior on x { NumberAnimation { duration: Style.duration(90); easing.type: Easing.OutCubic } }
      }

      MouseArea {
        anchors.fill: parent
        anchors.margins: -Style.space(4)
        cursorShape: Qt.PointingHandCursor
        onClicked: share.flip(flipper.key)
      }
    }
  }

  // A section back as the card would have it.
  component Reset: Item {
    id: resetter

    property string part: ""
    readonly property bool idle: Art.untouched(share.look, part)
    readonly property bool current: share.cursor === "reset"

    width: parent ? parent.width : 0
    height: Style.space(26)
    Component.onCompleted: share.spots["reset"] = resetter

    Pill {
      theme: share.theme
      quiet: true
      icon: "\uf0e2"
      text: "Reset to automatic"
      cursor: resetter.current
      enabled: !resetter.idle
      onClicked: share.reset(resetter.part)
    }
  }

  // A small square button with a mark on it.
  component Mark: Rectangle {
    id: mark

    property string text: ""
    property string tip: ""
    signal clicked()

    width: Style.space(24)
    height: width
    radius: Style.cornerRadius
    color: markMouse.pressed ? share.theme.hover : (markMouse.containsMouse ? share.theme.wash : "transparent")
    opacity: enabled ? 1 : 0.3

    Text {
      anchors.centerIn: parent
      textFormat: Text.PlainText
      text: mark.text
      color: share.theme.strong
      font.family: share.theme.ui
      font.pixelSize: Style.font.bodySmall
    }

    MouseArea {
      id: markMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: Qt.PointingHandCursor
      onClicked: mark.clicked()
    }
  }

  // A grip on the words' box.
  component Handle: Rectangle {
    width: Style.space(11)
    height: width
    radius: width / 2
    visible: box.shown
    color: "#ffffff"
    border.width: Math.max(1, Style.spacing.hairline)
    border.color: Qt.rgba(0, 0, 0, 0.5)
  }

  // A disc of colour to choose.
  component Swatch: Item {
    id: swatch

    property string value: ""
    property bool on: share.swatchOn(value)
    property alias fill: disc.color
    default property alias content: disc.data
    signal clicked()

    width: Style.space(28)
    height: width

    Rectangle {
      anchors.fill: parent
      radius: width / 2
      color: "transparent"
      border.width: swatch.on ? Math.max(2, Style.space(2)) : 0
      border.color: share.theme.strong
    }

    Rectangle {
      id: disc
      anchors.fill: parent
      anchors.margins: Style.space(4)
      radius: width / 2
      color: swatch.value
      border.width: Math.max(1, Style.spacing.hairline)
      border.color: share.theme.rule
      clip: true
    }

    MouseArea {
      anchors.fill: parent
      cursorShape: Qt.PointingHandCursor
      onClicked: swatch.clicked()
    }
  }

  // Four short lines, ranged as the words would be.
  component Lines: Item {
    id: lines

    property string way: "left"
    property color color: "white"
    readonly property var lengths: way === "justify" ? [1, 1, 1, 1] : [1, 0.62, 0.86, 0.5]

    width: Style.space(14)
    height: Style.space(12)

    Repeater {
      model: 4

      Rectangle {
        required property int index
        width: Math.round(lines.width * lines.lengths[index])
        height: Math.max(1, Style.space(1.5))
        y: Math.round(index * (lines.height - height) / 3)
        x: lines.way === "right" ? lines.width - width : lines.way === "center" ? Math.round((lines.width - width) / 2) : 0
        color: lines.color
      }
    }
  }

  Item {
    id: side
    x: stage.x + frame.width + share.gutter
    width: share.sideWidth
    anchors.top: parent.top
    anchors.bottom: parent.bottom
    anchors.topMargin: Style.space(4)
    anchors.bottomMargin: Style.space(4)

    // The sections, and undo and redo.
    Item {
      id: head
      width: parent.width
      height: Style.space(34)

      Row {
        anchors.bottom: parent.bottom

        Repeater {
          model: share.tabs

          Item {
            id: tabItem

            required property var modelData
            required property int index
            readonly property bool on: share.section === modelData[0]
            readonly property bool open: share.editing || modelData[0] === "card"

            width: tabLabel.implicitWidth + Style.space(22)
            height: Style.space(30)
            opacity: open ? 1 : 0.35

            Caps {
              id: tabLabel
              anchors.centerIn: parent
              text: tabItem.modelData[1]
              color: tabItem.on ? share.theme.strong : (tabMouse.containsMouse && tabItem.open ? share.theme.soft : share.theme.faint)
              font.family: share.theme.ui
            }

            Rectangle {
              anchors.bottom: parent.bottom
              width: parent.width
              height: Math.max(2, Style.space(2))
              color: share.theme.accent
              visible: tabItem.on
            }

            MouseArea {
              id: tabMouse
              anchors.fill: parent
              enabled: tabItem.open
              hoverEnabled: true
              cursorShape: Qt.PointingHandCursor
              onClicked: share.setTab(tabItem.modelData[0])
            }
          }
        }
      }

      Row {
        anchors.right: parent.right
        anchors.verticalCenter: parent.verticalCenter
        visible: share.editing
        spacing: Style.space(2)

        Mark { text: "\uf0e2"; enabled: share.canUndo; onClicked: share.undo() }
        Mark { text: "\uf01e"; enabled: share.canRedo; onClicked: share.redo() }
      }

      Rectangle { anchors.bottom: parent.bottom; width: parent.width; height: Math.max(1, Style.spacing.hairline); color: share.theme.rule; z: -1 }
    }

    // The section in view. It scrolls where the panel is short.
    Flickable {
      id: tray
      anchors.top: head.bottom
      anchors.bottom: foot.top
      anchors.topMargin: Style.space(14)
      anchors.bottomMargin: Style.space(10)
      width: parent.width
      clip: true
      contentWidth: width
      contentHeight: pane.item ? pane.item.implicitHeight + Style.space(8) : 0
      boundsBehavior: Flickable.StopAtBounds
      flickableDirection: Flickable.VerticalFlick
      Behavior on contentY { enabled: !tray.moving; NumberAnimation { duration: Style.duration(120); easing.type: Easing.OutCubic } }

      Loader {
        id: pane
        width: tray.width - Style.space(10)
        sourceComponent: share.section === "text" ? textPane : share.section === "style" ? stylePane : share.section === "picture" ? picturePane : cardPane
      }
    }

    // Where there is more below.
    Rectangle {
      anchors.bottom: tray.bottom
      width: tray.width
      height: Style.space(18)
      visible: tray.contentHeight > tray.height + 1 && !tray.atYEnd
      gradient: Gradient {
        GradientStop { position: 0; color: Qt.rgba(share.theme.paper.r, share.theme.paper.g, share.theme.paper.b, 0) }
        GradientStop { position: 1; color: share.theme.paper }
      }
    }

    Rectangle {
      visible: tray.contentHeight > tray.height + 1
      x: tray.width - width
      y: tray.y + tray.visibleArea.yPosition * tray.height
      width: Math.max(2, Style.space(2))
      height: tray.visibleArea.heightRatio * tray.height
      radius: width / 2
      color: share.theme.rule
    }

    Column {
      id: foot
      anchors.bottom: parent.bottom
      width: parent.width
      spacing: Style.space(10)

      Rectangle { width: parent.width; height: Math.max(1, Style.spacing.hairline); color: share.theme.rule }

      Flow {
        width: parent.width
        spacing: Style.space(6)

        Pill {
          theme: share.theme
          text: "Copy image"
          hint: "↵"
          primary: true
          enabled: share.takeable
          onClicked: share.imageRequested()
        }

        Pill {
          theme: share.theme
          text: "Save"
          hint: "s"
          enabled: share.takeable
          onClicked: share.saveRequested()
        }

        Pill {
          theme: share.theme
          text: "Copy text"
          hint: "t"
          onClicked: share.textRequested()
        }
      }
    }
  }

  // ---- Card: which card, its shape, and the picture ----------------------
  Component {
    id: cardPane

    Column {
      spacing: Style.space(16)

      Choice {
        key: "card"
        label: "Card"
        note: "a"
        options: [["dark", "Dark"], ["art", "Artwork"]]
        value: share.withArt ? "art" : "dark"
        onChosen: function(value) { share.artEdited({ card: value }) }
      }

      Choice {
        visible: share.withArt
        key: "shape"
        label: "Shape"
        note: "z"
        options: [["portrait", "Portrait"], ["square", "Square"], ["story", "Story"]]
        value: share.shape
        onChosen: function(value) { share.artEdited({ shape: value }) }
      }

      Field {
        visible: share.withArt
        key: "picture"
        label: "Picture"
        note: share.items.length > 1 ? "← →  x" : share.items.length ? "x" : ""

        Flow {
          width: parent.width
          spacing: Style.space(6)

          // Add a picture.
          Rectangle {
            width: Style.space(52)
            height: width
            radius: Style.cornerRadius
            color: adding.containsMouse ? share.theme.hover : share.theme.wash
            border.width: Math.max(1, Style.spacing.hairline)
            border.color: share.theme.rule
            opacity: share.busy ? 0.5 : 1

            Text {
              anchors.centerIn: parent
              textFormat: Text.PlainText
              text: share.busy ? "…" : "+"
              color: share.theme.soft
              font.family: share.theme.ui
              font.pixelSize: Style.font.title
            }

            MouseArea {
              id: adding
              anchors.fill: parent
              enabled: !share.busy
              hoverEnabled: true
              cursorShape: Qt.PointingHandCursor
              onClicked: share.chooseRequested()
            }
          }

          Repeater {
            model: share.items

            Item {
              id: tile

              required property var modelData
              readonly property bool chosen: modelData.id === share.itemId

              width: Style.space(52)
              height: width

              Rectangle { anchors.fill: parent; color: share.theme.raised }

              Image {
                anchors.fill: parent
                anchors.margins: tile.chosen ? Style.space(3) : 0
                asynchronous: true
                fillMode: Image.PreserveAspectCrop
                sourceSize.width: 160
                sourceSize.height: 160
                source: "file://" + share.artDir + "/" + (tile.modelData.thumb || tile.modelData.file)
              }

              Rectangle {
                anchors.fill: parent
                color: "transparent"
                border.width: tile.chosen ? Math.max(2, Style.space(2)) : Math.max(1, Style.spacing.hairline)
                border.color: tile.chosen ? share.theme.strong : share.theme.rule
              }

              MouseArea {
                anchors.fill: parent
                cursorShape: Qt.PointingHandCursor
                onClicked: share.artEdited({ current: tile.modelData.id })
              }

              // Remove the picture in hand.
              Rectangle {
                visible: tile.chosen
                width: Style.space(18)
                height: width
                radius: width / 2
                x: parent.width - width * 0.62
                y: -height * 0.38
                color: removing.containsMouse ? share.theme.accent : share.theme.strong

                Text {
                  anchors.centerIn: parent
                  anchors.verticalCenterOffset: -Math.round(Style.space(1))
                  textFormat: Text.PlainText
                  text: "×"
                  color: share.theme.paper
                  font.family: share.theme.ui
                  font.pixelSize: Style.font.bodySmall
                }

                MouseArea {
                  id: removing
                  anchors.fill: parent
                  anchors.margins: -Style.space(3)
                  hoverEnabled: true
                  cursorShape: Qt.PointingHandCursor
                  onClicked: share.pictureRemoved(tile.modelData.id)
                }
              }
            }
          }
        }

        // Where a picture comes from: Omarchy's picker over the newest in
        // Pictures and Downloads, or the file chooser for one anywhere.
        Flow {
          width: parent.width
          spacing: Style.space(6)

          Pill {
            theme: share.theme
            quiet: true
            text: "Your pictures"
            hint: "p"
            enabled: !share.busy
            onClicked: share.chooseRequested()
          }

          Pill {
            theme: share.theme
            quiet: true
            text: "Browse files…"
            hint: "o"
            enabled: !share.busy
            onClicked: share.browseRequested()
          }
        }
      }

      Text {
        visible: share.editing
        width: parent.width
        textFormat: Text.PlainText
        wrapMode: Text.WordWrap
        text: "Drag the picture to place it and the words to move them. Tab goes on to the type, the colours and the picture."
        color: share.theme.faint
        font.family: share.theme.serif
        font.pixelSize: Style.font.bodySmall
      }
    }
  }

  // ---- Text: the face, its size and measure, and where the words sit -----
  Component {
    id: textPane

    Column {
      spacing: Style.space(14)

      Text {
        visible: share.theme.plain
        width: parent.width
        textFormat: Text.PlainText
        wrapMode: Text.WordWrap
        text: "This translation is set in its own script’s face. The typefaces are for Latin and Cyrillic."
        color: share.theme.faint
        font.family: share.theme.serif
        font.pixelSize: Style.font.bodySmall
      }

      Field {
        id: faces
        visible: !share.theme.plain
        key: "face"
        label: "Typeface"
        note: artCard.face.name + " " + artCard.face.kind

        Flow {
          width: parent.width
          spacing: Style.space(6)

          Repeater {
            model: Art.FACES

            Rectangle {
              id: faceTile

              required property var modelData
              readonly property bool on: share.look.face === modelData.id

              width: Math.floor((faces.width - Style.space(18)) / 4)
              height: Style.space(70)
              radius: Style.cornerRadius
              color: on ? share.theme.accentWash : (faceMouse.containsMouse ? share.theme.hover : share.theme.wash)
              border.width: on ? Math.max(1, Style.space(1.5)) : 0
              border.color: share.theme.accent

              // The sample sits on one line in every tile, whatever its face.
              Text {
                anchors.horizontalCenter: parent.horizontalCenter
                y: Style.space(30) - baselineOffset
                textFormat: Text.PlainText
                text: "Ag"
                color: share.theme.strong
                font.family: artCard.familyOf(faceTile.modelData.font)
                font.italic: faceTile.modelData.italic
                font.pixelSize: Math.round(Style.space(22) * (0.55 + faceTile.modelData.scale * 0.5))
              }

              Text {
                anchors.horizontalCenter: parent.horizontalCenter
                anchors.bottom: kind.top
                textFormat: Text.PlainText
                text: faceTile.modelData.name
                color: share.theme.soft
                font.family: share.theme.ui
                font.pixelSize: Style.font.caption
              }

              Caps {
                id: kind
                anchors.horizontalCenter: parent.horizontalCenter
                anchors.bottom: parent.bottom
                anchors.bottomMargin: Style.space(4)
                text: faceTile.modelData.kind
                color: share.theme.faint
                font.family: share.theme.ui
                font.pixelSize: Math.round(Style.font.caption * 0.8)
              }

              MouseArea {
                id: faceMouse
                anchors.fill: parent
                hoverEnabled: true
                cursorShape: Qt.PointingHandCursor
                onClicked: share.choose({ face: faceTile.modelData.id })
              }
            }
          }
        }
      }

      Slide { key: "scale" }
      Slide { key: "measure" }

      Field {
        id: aligning
        key: "align"
        label: "Align"
        readonly property string now: share.look.align === "auto" ? share.info.align || "justify" : share.look.align
        note: share.look.align === "auto" ? "Auto" : ""

        Row {
          spacing: Style.space(4)

          Repeater {
            model: Art.ALIGNS

            Rectangle {
              id: alignTile

              required property string modelData
              readonly property bool on: aligning.now === modelData

              width: Style.space(38)
              height: Style.space(28)
              radius: Style.cornerRadius
              color: on ? share.theme.accentWash : (alignMouse.containsMouse ? share.theme.hover : share.theme.wash)

              Lines { anchors.centerIn: parent; way: alignTile.modelData; color: alignTile.on ? share.theme.accent : share.theme.soft }

              MouseArea {
                id: alignMouse
                anchors.fill: parent
                hoverEnabled: true
                cursorShape: Qt.PointingHandCursor
                onClicked: share.choose({ align: alignTile.modelData })
              }
            }
          }
        }
      }

      Choice {
        key: "place"
        label: "Position"
        note: share.look.place === "free" ? "" : "w  ·  or drag the words"
        options: [["auto", "Auto"], ["top", "Top"], ["middle", "Middle"], ["bottom", "Bottom"]].concat(share.look.place === "free" ? [["free", "By hand"]] : [])
        value: share.look.place
        onChosen: function(value) { if (value !== "free") share.choose({ place: value, x: 0.5 }) }
      }

      Slide { key: "leading" }
      Slide { key: "tracking"; visible: share.info.tracks !== false }
      Flip { key: "abbrev"; label: "Translation’s initials" }
      Flip { key: "quotes"; label: "Quotation marks"; visible: !share.theme.plain }
      Slide { key: "refSize" }
      Reset { part: "text" }
    }
  }

  // ---- Style: the colour, the shadow, and what lies behind the words -----
  Component {
    id: stylePane

    Column {
      spacing: Style.space(14)

      Field {
        key: "colour"
        label: "Colour"
        note: share.colourName()

        Row {
          spacing: Style.space(8)

          // Automatic: the card's own choice of light or dark.
          Swatch {
            value: ""
            fill: "#f7f1e4"
            onClicked: { share.picking = false; share.choose({ colour: "", tone: "auto" }); }

            Rectangle {
              width: parent.width * 1.5
              height: parent.height * 1.5
              x: parent.width * 0.18
              y: parent.height * 0.18
              rotation: 45
              transformOrigin: Item.TopLeft
              color: "#1b1611"
            }
          }

          Repeater {
            model: Art.INKS

            Swatch {
              required property var modelData
              value: modelData[0]
              onClicked: { share.picking = false; share.choose({ colour: modelData[0], tone: "auto" }); }
            }
          }

          // One of the reader's own.
          Swatch {
            on: share.ownColour || share.picking
            fill: share.ownColour ? share.look.colour : "transparent"
            onClicked: { if (share.picking) share.picking = false; else share.openPicker(); }

            Rectangle {
              anchors.fill: parent
              visible: !share.ownColour
              gradient: Gradient {
                orientation: Gradient.Horizontal
                GradientStop { position: 0; color: Art.hueColour(0, 0.6) }
                GradientStop { position: 0.33; color: Art.hueColour(60, 0.6) }
                GradientStop { position: 0.66; color: Art.hueColour(200, 0.6) }
                GradientStop { position: 1; color: Art.hueColour(300, 0.6) }
              }
            }
          }
        }

        HuePicker {
          visible: share.picking
          width: parent.width
          theme: share.theme
          hue: share.hue
          light: share.light
          current: share.cursor === "hue" || share.cursor === "light"
          onPicked: function(hue, light) { share.hue = hue; share.light = light; share.edit({ colour: Art.hueColour(hue, light), tone: "auto" }); }
          onReleased: share.settle()
          Component.onCompleted: { share.spots["hue"] = this; share.spots["light"] = this; }
        }

        Text {
          visible: share.picking && (share.cursor === "hue" || share.cursor === "light")
          textFormat: Text.PlainText
          text: share.cursor === "hue" ? "← → the hue" : "← → lighter or darker"
          color: share.theme.faint
          font.family: share.theme.ui
          font.pixelSize: Style.font.caption
        }
      }

      Slide { key: "shadow" }
      Slide { key: "shadowSoft" }

      Rectangle { width: parent.width; height: Math.max(1, Style.spacing.hairline); color: share.theme.rule }

      Text {
        textFormat: Text.PlainText
        text: "Behind the words"
        color: share.theme.strong
        font.family: share.theme.serif
        font.pixelSize: Style.font.subtitle
      }

      Choice {
        key: "veilShape"
        label: "Darkening"
        options: [["glow", "Glow"], ["band", "Band"], ["vignette", "Vignette"], ["whole", "Whole"]]
        value: share.look.veilShape
        onChosen: function(value) { share.choose({ veilShape: value }) }
      }

      Slide { key: "veil" }

      Choice {
        key: "veilColour"
        label: "Its colour"
        options: [["auto", "Auto"], ["dark", "Dark"], ["light", "Light"], ["match", "Picture’s own"]]
        value: share.look.veilColour
        onChosen: function(value) { share.choose({ veilColour: value }) }
      }

      Reset { part: "style" }
    }
  }

  // ---- Picture: its crop, its tone, and the dove -------------------------
  Component {
    id: picturePane

    Column {
      spacing: Style.space(14)

      Slide { key: "zoom" }
      Slide { key: "bright" }
      Slide { key: "contrast" }
      Slide { key: "sat" }

      Field {
        key: "filter"
        label: "Filter"

        Row {
          spacing: Style.space(6)

          Repeater {
            model: Art.FILTER_NAMES

            Column {
              id: filterTile

              required property string modelData
              readonly property bool on: share.look.filter === modelData
              readonly property var matrix: Art.toneMatrix({ filter: modelData }) || Art.PLAIN

              spacing: Style.space(4)

              Item {
                width: Style.space(54)
                height: width

                Image {
                  id: small
                  anchors.fill: parent
                  anchors.margins: Style.space(3)
                  visible: false
                  asynchronous: true
                  fillMode: Image.PreserveAspectCrop
                  sourceSize.width: 160
                  sourceSize.height: 160
                  source: share.item ? "file://" + share.artDir + "/" + (share.item.thumb || share.item.file) : ""
                }

                ShaderEffect {
                  anchors.fill: small
                  property Item source: small
                  property vector4d red: Qt.vector4d(filterTile.matrix[0], filterTile.matrix[1], filterTile.matrix[2], filterTile.matrix[3] / 255)
                  property vector4d green: Qt.vector4d(filterTile.matrix[4], filterTile.matrix[5], filterTile.matrix[6], filterTile.matrix[7] / 255)
                  property vector4d blue: Qt.vector4d(filterTile.matrix[8], filterTile.matrix[9], filterTile.matrix[10], filterTile.matrix[11] / 255)
                  fragmentShader: Qt.resolvedUrl("shaders/tone.frag.qsb")
                }

                Rectangle {
                  anchors.fill: parent
                  color: "transparent"
                  border.width: filterTile.on ? Math.max(2, Style.space(2)) : Math.max(1, Style.spacing.hairline)
                  border.color: filterTile.on ? share.theme.strong : share.theme.rule
                }

                MouseArea {
                  anchors.fill: parent
                  cursorShape: Qt.PointingHandCursor
                  onClicked: share.choose({ filter: filterTile.modelData })
                }
              }

              Caps {
                anchors.horizontalCenter: parent.horizontalCenter
                text: filterTile.modelData
                color: filterTile.on ? share.theme.strong : share.theme.faint
                font.family: share.theme.ui
                font.pixelSize: Math.round(Style.font.caption * 0.85)
              }
            }
          }
        }
      }

      Slide { key: "blur" }
      Flip { key: "dove"; label: "The dove" }
      Reset { part: "picture" }

      Text {
        width: parent.width
        textFormat: Text.PlainText
        wrapMode: Text.WordWrap
        text: "Drag the picture to place it; the wheel, or + and −, brings it nearer."
        color: share.theme.faint
        font.family: share.theme.serif
        font.pixelSize: Style.font.bodySmall
      }
    }
  }

  // A picture dropped anywhere on the page is added.
  DropArea {
    id: drop
    anchors.fill: parent
    enabled: !share.fullscreen
    onEntered: function(drag) { drag.accepted = drag.hasUrls; }
    onDropped: function(dropped) {
      if (!dropped.hasUrls) return;
      for (var i = 0; i < dropped.urls.length; i++) {
        var url = String(dropped.urls[i]);
        if (url.indexOf("file://") === 0) share.pictureDropped(decodeURIComponent(url.slice(7)));
      }
      dropped.accepted = true;
    }
  }

  ShareCard {
    id: full
    x: -4000
    reference: share.shared.reference || ""
    body: share.shared.body || ""
    translation: share.shared.translation || ""
    serif: share.theme.text
    leading: share.theme.spread
    plain: share.theme.plain
  }
}
