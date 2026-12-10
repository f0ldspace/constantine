pragma ComponentBehavior: Bound

import QtQuick
import "ArtCard.js" as Art

// The artwork card: the verse over the reader's own picture, drawn at the
// size the PNG is saved at (900 wide; ArtCard.js has the shapes). The panel
// shows this same item scaled down, so what is seen is what is saved.
//
// Legibility is the website's: a small copy of the card is drawn first and
// read back (`sampler`), each cell of it is given the least veil that makes
// words readable there, and the card is then painted with that veil blurred
// under the lines alone, never a box, and a soft shadow on the letters.
Item {
  id: card

  property string body: ""
  property string reference: ""
  property string abbrev: ""
  property string lang: "en"
  property bool rtl: false
  // A script with no italic of its own is set in its own face, upright.
  property bool plain: false
  property string scriptFamily: "serif"
  property string labelFamily: scriptFamily
  // The reader's serif, for when the calligraphic faces have not loaded.
  property string fallbackFamily: "serif"
  property string shape: "portrait"
  // The picture and a small copy of it (the same file when there is none).
  property string picture: ""
  property string thumb: ""
  property var look: Art.look(null)
  // True while the picture is being moved: the words stay where they are.
  property bool hold: false

  readonly property string fullUrl: picture === "" ? "" : "file://" + picture
  readonly property string smallUrl: picture === "" ? "" : "file://" + (thumb !== "" ? thumb : picture)
  // Counts up as the canvases finish loading, so `loaded` is asked again.
  property int arrivals: 0
  readonly property bool loaded: arrivals >= 0 && fullUrl !== "" && probe.status === Image.Ready
    && canvas.isImageLoaded(fullUrl) && sampler.isImageLoaded(smallUrl)
  readonly property bool failed: picture !== "" && (probe.status === Image.Error || (arrivals >= 0 && canvas.isImageError(fullUrl)))
  // Painted at least once with this picture.
  property bool ready: false
  property var field: null
  property var plan: null
  // Milliseconds the last reading and painting took, for a test to ask.
  property int lastCost: 0

  readonly property var size: Art.shapeSize(shape)
  readonly property var sample: Art.sampleSize(shape)

  width: size[0]
  height: size[1]

  // How far the picture overhangs the card, so a drag can be turned into a
  // new fx, fy.
  function frame() {
    if (!card.loaded) return { x: 0, y: 0, w: width, h: height };
    return Art.artFrame(width, height, probe.implicitWidth, probe.implicitHeight, card.look);
  }

  // Writes the card as it stands to a PNG. False when there is none to write.
  function save(path) {
    return card.ready && canvas.save(path);
  }

  // The picture is read again, and the card drawn from the reading. While
  // the picture is being moved only the card is drawn.
  function refresh() {
    if (!card.loaded) return;
    if (card.hold && card.field && card.plan) canvas.requestPaint();
    else sampler.requestPaint();
  }

  onBodyChanged: canvas.requestPaint()
  onReferenceChanged: canvas.requestPaint()
  onAbbrevChanged: canvas.requestPaint()
  onLangChanged: canvas.requestPaint()
  onRtlChanged: canvas.requestPaint()
  onPlainChanged: canvas.requestPaint()
  onScriptFamilyChanged: canvas.requestPaint()
  onHoldChanged: if (!hold) refresh()
  onLookChanged: refresh()
  onShapeChanged: { card.plan = null; card.field = null; refresh(); }
  onPictureChanged: { card.ready = false; card.plan = null; card.field = null; }
  onFullUrlChanged: canvas.want(fullUrl)
  onSmallUrlChanged: sampler.want(smallUrl)
  Component.onCompleted: { canvas.want(fullUrl); sampler.want(smallUrl); }

  // A canvas that keeps one picture loaded, and lets go of the one before.
  component Easel: Canvas {
    property string wanted: ""
    renderStrategy: Canvas.Immediate
    renderTarget: Canvas.Image
    function want(url) {
      if (url === wanted) return;
      if (wanted !== "") unloadImage(wanted);
      wanted = url;
      if (url !== "") loadImage(url);
      card.arrivals++;
    }
    onImageLoaded: card.arrivals++
  }
  onLoadedChanged: refresh()
  onVisibleChanged: if (visible) refresh()

  FontLoader { id: italic; source: Qt.resolvedUrl("fonts/CormorantGaramond-MediumItalic.ttf"); onStatusChanged: canvas.requestPaint() }
  FontLoader { id: upright; source: Qt.resolvedUrl("fonts/CormorantGaramond-Medium.ttf"); onStatusChanged: canvas.requestPaint() }

  // The picture's shape, and whether it can be read at all. The canvases
  // load the picture themselves, by its address.
  Image {
    id: probe
    width: 1; height: 1; opacity: 0
    asynchronous: true
    cache: false
    autoTransform: true
    fillMode: Image.PreserveAspectFit
    sourceSize.width: 320
    sourceSize.height: 320
    source: card.smallUrl
  }

  Rectangle { anchors.fill: parent; color: Art.GROUND }

  // The small copy of the card that is read: the picture alone, placed as it
  // is on the card. Never seen; the card covers it.
  Easel {
    id: sampler

    property double began: 0

    width: card.sample[0]
    height: card.sample[1]

    onPaint: {
      if (!card.loaded) return;
      began = Date.now();
      var context = getContext("2d");
      context.fillStyle = Art.GROUND;
      context.fillRect(0, 0, width, height);
      var at = Art.artFrame(width, height, probe.implicitWidth, probe.implicitHeight, card.look);
      context.drawImage(card.smallUrl, at.x, at.y, at.w, at.h);
    }
    // Reading the pixels back can itself announce a painting.
    property bool reading: false
    onPainted: {
      if (!card.loaded || reading) return;
      reading = true;
      var context = getContext("2d");
      card.field = Art.readPicture(context.getImageData(0, 0, width, height).data, width / 2, height / 2);
      reading = false;
      canvas.requestPaint();
    }
  }

  Easel {
    id: canvas
    anchors.fill: parent
    opacity: card.ready ? 1 : 0

    onPaint: {
      if (!card.loaded || !card.field || card.field.h !== card.sample[1] / 2 || card.body === "") return;
      var context = getContext("2d");
      var calli = italic.status === FontLoader.Ready && upright.status === FontLoader.Ready;
      var drawn = Art.paint(context, {
        text: card.body, reference: card.reference, abbrev: card.abbrev, lang: card.lang, rtl: card.rtl,
        plain: card.plain, shape: card.shape, look: card.look,
        fonts: {
          italic: calli ? italic.name : card.fallbackFamily,
          upright: calli ? upright.name : card.fallbackFamily,
          script: card.scriptFamily, label: card.labelFamily
        },
        image: card.fullUrl, iw: probe.implicitWidth, ih: probe.implicitHeight
      }, width, height, card.field, card.hold ? card.plan : null);
      card.plan = drawn;
      card.lastCost = Date.now() - sampler.began;
    }
    onPainted: if (card.loaded && card.field && card.plan) card.ready = true
  }
}
