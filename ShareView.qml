pragma ComponentBehavior: Bound

import QtQuick
import qs.Commons
import "ArtCard.js" as Art

// The share page: the verse card at the size it fits, what it is made of
// beside it, and the ways to take it. There are two cards: the dark one, and
// Artwork, the verse over a picture of the reader's own. The dark card's PNG
// is drawn at full size off to the side; the artwork card is one canvas at
// full size shown scaled down, so neither is a scaled picture of the preview.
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
  // The look of the picture in hand. It is changed here as the picture is
  // dragged, and handed back to be remembered when the hand lets go.
  property var look: Art.look(null)
  onItemIdChanged: share.look = Art.look(share.item ? share.item.look : null)
  Component.onCompleted: share.look = Art.look(share.item ? share.item.look : null)

  readonly property var cardSize: share.withArt ? Art.shapeSize(share.shape) : [900, 1200]
  readonly property int sideWidth: Style.space(292)
  readonly property int gutter: Style.space(32)
  readonly property real fit: {
    var byWidth = (width - sideWidth - gutter - Style.space(48)) / cardSize[0];
    var byHeight = (height - Style.space(28)) / cardSize[1];
    return Math.max(0.16, Math.min(0.78, Math.min(byWidth, byHeight)));
  }

  // Writes the full-size card to `path` and tells `done` whether it did.
  function saveTo(path, done) {
    if (share.withArt) { done(artCard.save(path)); return; }
    full.grabToImage(function(result) { done(!!result && result.saveToFile(path)); });
  }

  // Whether there is a card to take.
  readonly property bool takeable: !share.withArt || artCard.ready
  // For a preview or a test to ask how the card was set.
  readonly property alias artwork: artCard

  function setLook(changes, keep) {
    if (!share.item) return;
    share.look = Art.look(Object.assign({}, share.look, changes));
    if (keep !== false) share.lookEdited(share.itemId, share.look);
  }

  // ---- The keys ---------------------------------------------------------
  function toggleCard() { share.artEdited({ card: share.withArt ? "dark" : "art" }); }
  function cycle(list, value) { return list[(list.indexOf(value) + 1) % list.length]; }
  function cycleShape() { if (share.withArt) share.artEdited({ shape: cycle(Art.SHAPE_NAMES, share.shape) }); }
  function cyclePlace() { if (share.withArt) share.setLook({ place: cycle(Art.PLACES, share.look.place) }); }
  function cycleTone() { if (share.withArt) share.setLook({ tone: cycle(Art.TONES, share.look.tone) }); }
  function stepPicture(delta) {
    if (!share.withArt || share.items.length < 2) return;
    var at = 0;
    for (var i = 0; i < share.items.length; i++) if (share.items[i].id === share.itemId) at = i;
    share.artEdited({ current: share.items[(at + delta + share.items.length) % share.items.length].id });
  }
  function zoomBy(factor) { if (share.withArt) share.setLook({ zoom: share.look.zoom * factor }); }
  function removeCurrent() { if (share.withArt && share.item) share.pictureRemoved(share.itemId); }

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
      clip: true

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
        // The card is drawn at full size and shown smaller through a
        // mipmapped layer, so the small letters stay clean.
        visible: share.withArt && share.item !== null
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

      // Drag the picture to place it; the wheel brings it nearer.
      MouseArea {
        id: hand

        property real lastX: 0
        property real lastY: 0

        anchors.fill: parent
        enabled: share.withArt && artCard.ready
        cursorShape: enabled ? (pressed ? Qt.ClosedHandCursor : Qt.OpenHandCursor) : Qt.ArrowCursor
        onPressed: function(mouse) { lastX = mouse.x; lastY = mouse.y; artCard.hold = true; }
        onPositionChanged: function(mouse) {
          if (!pressed) return;
          var at = artCard.frame(), changes = {};
          var dx = (mouse.x - lastX) / share.fit, dy = (mouse.y - lastY) / share.fit;
          lastX = mouse.x; lastY = mouse.y;
          if (at.w > artCard.width + 1) changes.fx = share.look.fx - dx / (at.w - artCard.width);
          if (at.h > artCard.height + 1) changes.fy = share.look.fy - dy / (at.h - artCard.height);
          share.setLook(changes, false);
        }
        onReleased: { artCard.hold = false; share.lookEdited(share.itemId, share.look); }
        onCanceled: { artCard.hold = false; share.lookEdited(share.itemId, share.look); }
        onWheel: function(wheel) {
          var turn = wheel.angleDelta.y !== 0 ? wheel.angleDelta.y / 120 : wheel.pixelDelta.y / 60;
          artCard.hold = true;
          share.setLook({ zoom: share.look.zoom * Math.exp(turn * 0.1) }, false);
          settle.restart();
          wheel.accepted = true;
        }
      }

      Timer {
        id: settle
        interval: 320
        onTriggered: { if (!hand.pressed) artCard.hold = false; share.lookEdited(share.itemId, share.look); }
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
  component Choice: Column {
    id: choice

    property string label: ""
    property string hint: ""
    // [[value, name], ...]
    property var options: []
    property string value: ""
    signal chosen(string value)

    width: share.sideWidth
    spacing: Style.space(6)

    Row {
      spacing: Style.space(8)

      Caps { text: choice.label; color: share.theme.faint; font.family: share.theme.ui }
      Text {
        visible: choice.hint !== ""
        textFormat: Text.PlainText
        text: choice.hint
        color: share.theme.faint
        opacity: 0.7
        font.family: share.theme.ui
        font.pixelSize: Style.font.caption
      }
    }

    Row {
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

  Column {
    id: side
    x: stage.x + frame.width + share.gutter
    width: share.sideWidth
    anchors.verticalCenter: parent.verticalCenter
    spacing: Style.space(16)

    Choice {
      label: "Card"
      hint: "a"
      options: [["dark", "Dark"], ["art", "Artwork"]]
      value: share.withArt ? "art" : "dark"
      onChosen: function(value) { share.artEdited({ card: value }) }
    }

    Choice {
      visible: share.withArt
      label: "Shape"
      hint: "z"
      options: [["portrait", "Portrait"], ["square", "Square"], ["story", "Story"]]
      value: share.shape
      onChosen: function(value) { share.artEdited({ shape: value }) }
    }

    Column {
      visible: share.withArt
      width: parent.width
      spacing: Style.space(6)

      Row {
        spacing: Style.space(8)
        Caps { text: "Picture"; color: share.theme.faint; font.family: share.theme.ui }
        Text {
          textFormat: Text.PlainText
          visible: share.items.length > 0
          text: share.items.length > 1 ? "← →  x" : "x"
          color: share.theme.faint
          opacity: 0.7
          font.family: share.theme.ui
          font.pixelSize: Style.font.caption
        }
      }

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

    Choice {
      visible: share.withArt && share.item !== null
      label: "Words"
      hint: "w"
      options: [["auto", "Auto"], ["top", "Top"], ["middle", "Middle"], ["bottom", "Bottom"]]
      value: share.look.place
      onChosen: function(value) { share.setLook({ place: value }) }
    }

    Choice {
      visible: share.withArt && share.item !== null
      label: "Ink"
      hint: "k"
      options: [["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]]
      value: share.look.tone
      onChosen: function(value) { share.setLook({ tone: value }) }
    }

    Text {
      visible: share.withArt && share.item !== null
      width: parent.width
      textFormat: Text.PlainText
      wrapMode: Text.WordWrap
      text: "Drag the picture to place it; the wheel, or + and −, brings it nearer."
      color: share.theme.faint
      font.family: share.theme.serif
      font.pixelSize: Style.font.bodySmall
    }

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
