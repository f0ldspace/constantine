pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import "ArtCard.js" as Art

// The artwork card: the verse over the reader's own picture, laid out at the
// size the PNG is saved at (1080 wide; ArtCard.js has the shapes). The panel
// shows this same item scaled down, and the PNG is this same item taken as it
// stands, so what is seen is what is saved.
//
// It is a stack of layers, bottom to top: the picture, toned by a shader; a
// softened copy of it behind the words, if the reader asks; the veil; and the
// dove, the reference and the lines, each with its shadow. ArtCard.js works
// out where everything goes (`compose`) from the reader's look and from a
// small copy of the picture that is drawn and read back here (`sampler`), as
// the website does: each cell of it is given the least veil that makes words
// readable there.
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
  // Literata, which the reader already has loaded, and the reader's serif for
  // when a face has not loaded.
  property string literataFamily: "serif"
  property string fallbackFamily: "serif"
  property string shape: "portrait"
  // The picture and a small copy of it (the same file when there is none).
  property string picture: ""
  property string thumb: ""
  property var look: Art.look(null)
  // True while something is being moved: the card's own choices of place
  // and ink stay as they are, and the picture is not read again.
  property bool hold: false

  readonly property string fullUrl: picture === "" ? "" : "file://" + picture
  readonly property string smallUrl: picture === "" ? "" : "file://" + (thumb !== "" ? thumb : picture)
  // Counts up as the sampler finishes loading, so `loaded` is asked again.
  property int arrivals: 0
  readonly property bool loaded: arrivals >= 0 && fullUrl !== "" && pic.status === Image.Ready && sampler.isImageLoaded(smallUrl)
  readonly property bool failed: picture !== "" && (pic.status === Image.Error || (arrivals >= 0 && sampler.isImageError(smallUrl)))
  // The small copy as it was read, and with the picture's tone worked in.
  property var raw: null
  property var sample: null
  property string sampleTone: ""
  // What ArtCard.js made of it all, and the plan it chose.
  property var set: null
  property var plan: null
  readonly property bool ready: loaded && set !== null
  // What the editor shows of the card's own choices.
  readonly property var info: set ? set.info : ({})
  // Milliseconds the last setting took, for a test to ask.
  property int lastCost: 0

  readonly property var size: Art.shapeSize(shape)
  readonly property var cells: Art.sampleSize(shape)
  readonly property var face: Art.faceOf(look)
  readonly property var matrix: Art.toneMatrix(look) || Art.PLAIN

  width: size[0]
  height: size[1]
  clip: true

  // Where the picture lies, so a drag can be turned into a new fx, fy.
  function frame() {
    if (pic.status !== Image.Ready) return { x: 0, y: 0, w: width, h: height };
    return Art.artFrame(width, height, pic.implicitWidth, pic.implicitHeight, card.look);
  }

  // Writes the card as it stands to a PNG, and tells `done` whether it did.
  function save(path, done) {
    if (!card.ready) { done(false); return; }
    card.grabToImage(function(result) { done(!!result && result.saveToFile(path)); });
  }

  function familyOf(key) {
    var loader = key === "cormorant" ? upright : key === "newsreader" ? newsreader : key === "inter" ? inter : key === "pinyon" ? pinyon : null;
    if (key === "literata") return card.literataFamily;
    return loader && loader.status === FontLoader.Ready ? loader.name : card.fallbackFamily;
  }

  // The width of a line for a size of 1. A face is measured at 100 px,
  // unhinted, where a line's width grows evenly with its size.
  property var widths: ({})
  property int widthsKept: 0
  function measure(kind, text) {
    var metrics = kind === "words" ? wordsMetrics : kind === "ref" ? refMetrics : tinyMetrics;
    var key = metrics.font.family + (metrics.font.italic ? "\u0002" : "\u0001") + kind + text, found = card.widths[key];
    if (found === undefined) {
      if (card.widthsKept > 6000) { card.widths = ({}); card.widthsKept = 0; }
      found = metrics.advanceWidth(text) / 100;
      card.widths[key] = found; card.widthsKept++;
    }
    return found;
  }

  // The picture is read again where it has moved, and the card set from the
  // reading. While something is being moved only the card is set.
  property string placed: ""
  readonly property string placing: [look.fx, look.fy, look.zoom, shape, smallUrl].join("|")
  function refresh() {
    if (!card.loaded) return;
    if (card.raw && (card.hold || card.placed === card.placing)) card.compose();
    else sampler.requestPaint();
  }
  property bool asked: false
  function soon() {
    if (card.asked) return;
    card.asked = true;
    Qt.callLater(function() { card.asked = false; card.refresh(); });
  }
  function compose() {
    if (!card.raw || card.body === "") return;
    var began = Date.now(), tone = card.matrix.join(",");
    // The small copy is toned again when the hand lets go of the tone, not
    // while it moves: the picture itself follows at once, by its shader.
    if (!card.sample || card.sample.raw !== card.raw || (card.sampleTone !== tone && !card.hold)) {
      card.sample = { raw: card.raw, pic: Art.toned(card.raw, Art.toneMatrix(card.look)), w: card.cells[0] / 2, h: card.cells[1] / 2 };
      card.sampleTone = tone;
    }
    var made = Art.compose({ text: card.body, reference: card.reference, abbrev: card.abbrev, lang: card.lang, rtl: card.rtl,
      plain: card.plain, shape: card.shape, look: card.look }, card.width, card.height, card.sample, card.measure, card.hold ? card.plan : null);
    card.plan = made.plan;
    card.set = made;
    card.lastCost = Date.now() - began;
  }

  onBodyChanged: soon()
  onReferenceChanged: soon()
  onAbbrevChanged: soon()
  onLangChanged: soon()
  onRtlChanged: soon()
  onPlainChanged: soon()
  onScriptFamilyChanged: soon()
  onLiterataFamilyChanged: soon()
  onHoldChanged: if (!hold) soon()
  onLookChanged: soon()
  onShapeChanged: { card.plan = null; card.raw = null; card.set = null; soon(); }
  onPictureChanged: { card.plan = null; card.raw = null; card.set = null; }
  onSmallUrlChanged: sampler.want(smallUrl)
  onLoadedChanged: soon()
  onVisibleChanged: if (visible) soon()
  Component.onCompleted: sampler.want(smallUrl)

  component Face: FontLoader { onStatusChanged: card.soon() }
  Face { id: italic; source: Qt.resolvedUrl("fonts/CormorantGaramond-MediumItalic.ttf") }
  Face { id: upright; source: Qt.resolvedUrl("fonts/CormorantGaramond-Medium.ttf") }
  Face { id: newsreader; source: Qt.resolvedUrl("fonts/Newsreader-Card.ttf") }
  Face { id: inter; source: Qt.resolvedUrl("fonts/Inter-Card.ttf") }
  Face { id: pinyon; source: Qt.resolvedUrl("fonts/PinyonScript-Card.ttf") }

  // The three faces of a card: the words, the reference, and the
  // translation's initials.
  readonly property string wordsFamily: card.plain ? card.scriptFamily : card.familyOf(card.face.font)
  readonly property bool wordsItalic: !card.plain && card.face.italic && italic.status === FontLoader.Ready
  readonly property string refFamily: card.plain ? card.labelFamily : card.familyOf(card.face.ref)
  readonly property string tinyFamily: card.familyOf(card.plain ? "cormorant" : card.face.tiny)
  FontMetrics { id: wordsMetrics; font.family: card.wordsFamily; font.italic: card.wordsItalic; font.pixelSize: 100; font.hintingPreference: Font.PreferNoHinting }
  FontMetrics { id: refMetrics; font.family: card.refFamily; font.pixelSize: 100; font.hintingPreference: Font.PreferNoHinting }
  FontMetrics { id: tinyMetrics; font.family: card.tinyFamily; font.bold: true; font.pixelSize: 100; font.hintingPreference: Font.PreferNoHinting }

  // A Gaussian blur of `from`, `spread` card pixels wide (its sigma), in two
  // passes; a wide one is worked on a smaller copy. `result` is the blurred
  // layer, for a shader to draw from.
  component Blurred: Item {
    id: blurred

    property Item from: null
    property real spread: 0
    readonly property int shrink: Math.max(1, Math.ceil(spread / 8))
    readonly property Item result: down

    ShaderEffect {
      id: across
      width: Math.max(1, Math.ceil(blurred.width / blurred.shrink))
      height: Math.max(1, Math.ceil(blurred.height / blurred.shrink))
      visible: false
      layer.enabled: true
      layer.smooth: true
      property Item source: blurred.from
      property vector2d way: Qt.vector2d(1 / width, 0)
      property real sigma: blurred.spread / blurred.shrink
      fragmentShader: Qt.resolvedUrl("shaders/blur.frag.qsb")
    }

    ShaderEffect {
      id: down
      width: across.width
      height: across.height
      visible: false
      layer.enabled: true
      layer.smooth: true
      property Item source: across
      property vector2d way: Qt.vector2d(0, 1 / height)
      property real sigma: across.sigma
      fragmentShader: Qt.resolvedUrl("shaders/blur.frag.qsb")
    }
  }

  // Something on the card with its shadow under it: of colour `tint`, as
  // strong as `strength` (and `again`), `spread` wide as a canvas counts a
  // shadow's blur, and fallen by `fall`. `reach` is the part of the card its
  // contents keep to; the layer is that and the room the shadow needs.
  component Cast: Item {
    id: cast

    default property alias content: ink.data
    property var reach: [0, 0, 1, 1]
    property real spread: 0
    property var tint: [0, 0, 0]
    property real strength: 0
    property real again: 0
    property real fall: 0
    readonly property int room: Math.ceil(spread * 1.6 + Math.abs(fall)) + 4

    x: Math.floor(reach[0]) - room
    y: Math.floor(reach[1]) - room
    width: Math.ceil(reach[2] - reach[0]) + room * 2
    height: Math.ceil(reach[3] - reach[1]) + room * 2

    Blurred {
      id: shadow
      anchors.fill: parent
      from: ink
      spread: cast.spread / 2
    }

    ShaderEffect {
      y: cast.fall
      width: parent.width
      height: parent.height
      visible: cast.strength > 0.004
      property Item source: shadow.result
      property vector4d tint: Qt.vector4d(cast.tint[0] / 255, cast.tint[1] / 255, cast.tint[2] / 255, 1)
      property real strength: cast.strength
      property real again: cast.again
      fragmentShader: Qt.resolvedUrl("shaders/shade.frag.qsb")
    }

    Item {
      id: ink
      anchors.fill: parent
      layer.enabled: true
      layer.smooth: true
      layer.mipmap: true
    }
  }

  // A line of type on the card, by its baseline. `side` says which end of
  // it `at` is ("center" for its middle).
  component Line: Text {
    property real at: 0
    property real base: 0
    property string side: "left"
    property Item within: null

    x: Math.round((side === "left" ? at : side === "right" ? at - implicitWidth : at - implicitWidth / 2) - (within ? within.x : 0))
    y: Math.round(base - baselineOffset - (within ? within.y : 0))
    textFormat: Text.PlainText
    renderType: Text.NativeRendering
    font.hintingPreference: Font.PreferNoHinting
  }

  // A grid of cells as a picture: one colour, as deep in each cell as `map`
  // says, enlarged smoothly over the card. The veil, and the blur's mask.
  component Cells: Canvas {
    property var map: null
    property var colour: [0, 0, 0]

    width: card.cells[0] / 2
    height: card.cells[1] / 2
    visible: map !== null
    renderStrategy: Canvas.Immediate
    renderTarget: Canvas.Image
    smooth: true
    transformOrigin: Item.TopLeft
    transform: Scale { xScale: card.width / (card.cells[0] / 2); yScale: card.height / (card.cells[1] / 2) }
    onMapChanged: requestPaint()
    onColourChanged: requestPaint()
    onPaint: {
      var context = getContext("2d"), count = width * height;
      context.clearRect(0, 0, width, height);
      if (!map || map.length !== count) return;
      var image = context.createImageData(width, height), pixels = image.data, r = colour[0], g = colour[1], b = colour[2];
      for (var i = 0, p = 0; i < count; i++, p += 4) { pixels[p] = r; pixels[p + 1] = g; pixels[p + 2] = b; pixels[p + 3] = map[i] * 255 + 0.5; }
      // Drawn, not put: this canvas shows nothing of pixels that are put.
      context.drawImage(image, 0, 0);
    }
  }

  Rectangle { anchors.fill: parent; color: Art.GROUND }

  // The small copy of the card that is read: the picture alone, placed as it
  // is on the card. Never seen; the card covers it.
  Canvas {
    id: sampler

    property string wanted: ""
    // Reading the pixels back can itself announce a painting.
    property bool reading: false

    width: card.cells[0]
    height: card.cells[1]
    renderStrategy: Canvas.Immediate
    renderTarget: Canvas.Image

    // Keeps one picture loaded, and lets go of the one before.
    function want(url) {
      if (url === wanted) return;
      if (wanted !== "") unloadImage(wanted);
      wanted = url;
      if (url !== "") loadImage(url);
      card.arrivals++;
    }
    onImageLoaded: card.arrivals++
    onPaint: {
      if (!card.loaded) return;
      var context = getContext("2d");
      context.fillStyle = Art.GROUND;
      context.fillRect(0, 0, width, height);
      var at = Art.artFrame(width, height, pic.implicitWidth, pic.implicitHeight, card.look);
      context.drawImage(card.smallUrl, at.x, at.y, at.w, at.h);
    }
    onPainted: {
      if (!card.loaded || reading) return;
      reading = true;
      card.raw = Art.sampleOf(getContext("2d").getImageData(0, 0, width, height).data, width, height);
      card.placed = card.placing;
      reading = false;
      card.compose();
    }
  }

  Item {
    anchors.fill: parent
    opacity: card.ready ? 1 : 0

    // The picture as it is, and then toned.
    Item {
      id: easel
      anchors.fill: parent
      visible: false
      layer.enabled: true
      layer.smooth: true

      Rectangle { anchors.fill: parent; color: Art.GROUND }

      Image {
        id: pic

        readonly property var at: status === Image.Ready ? Art.artFrame(card.width, card.height, implicitWidth, implicitHeight, card.look)
          : ({ x: 0, y: 0, w: card.width, h: card.height })

        x: at.x
        y: at.y
        width: at.w
        height: at.h
        asynchronous: true
        cache: false
        autoTransform: true
        smooth: true
        mipmap: true
        source: card.fullUrl
      }
    }

    ShaderEffect {
      id: toned
      anchors.fill: parent
      // Layered, so the softened copy can be made from it.
      layer.enabled: true
      layer.smooth: true
      property Item source: easel
      property vector4d red: Qt.vector4d(card.matrix[0], card.matrix[1], card.matrix[2], card.matrix[3] / 255)
      property vector4d green: Qt.vector4d(card.matrix[4], card.matrix[5], card.matrix[6], card.matrix[7] / 255)
      property vector4d blue: Qt.vector4d(card.matrix[8], card.matrix[9], card.matrix[10], card.matrix[11] / 255)
      fragmentShader: Qt.resolvedUrl("shaders/tone.frag.qsb")
    }

    // The picture softened behind the words: a blurred copy of it, shown
    // only where the mask is.
    Item {
      id: soft
      anchors.fill: parent
      visible: card.set !== null && card.set.soft !== null

      Blurred {
        id: softened
        anchors.fill: parent
        from: toned
        spread: soft.visible ? card.set.soft.sigma : 0
      }

      Cells { id: softCells; map: soft.visible ? card.set.soft.mask : null }
      ShaderEffectSource { id: softMask; sourceItem: softCells; hideSource: true; smooth: true; visible: false }

      ShaderEffect {
        anchors.fill: parent
        property Item source: softened.result
        property Item mask: softMask
        fragmentShader: Qt.resolvedUrl("shaders/masked.frag.qsb")
      }
    }

    // The veil.
    Cells {
      map: card.set && card.set.veil.depth > 0 ? card.set.veil.cells : null
      colour: card.set ? card.set.veil.colour : [0, 0, 0]
    }

    // The dove.
    Cast {
      id: doveCast
      visible: card.set !== null && card.set.dove !== null
      readonly property var dove: visible ? card.set.dove : ({ x: 0, y: 0, scale: 0.3, tall: 30, wide: 23, colour: [0, 0, 0], shadow: [0, 0, 0], blur: 0 })
      reach: [dove.x, dove.y, dove.x + dove.wide, dove.y + dove.tall]
      spread: dove.blur
      tint: dove.shadow
      strength: 0.45
      opacity: 0.62

      Shape {
        x: doveCast.dove.x - doveCast.x
        y: doveCast.dove.y - doveCast.y
        width: 75.7
        height: 100
        scale: doveCast.dove.scale
        transformOrigin: Item.TopLeft
        preferredRendererType: Shape.CurveRenderer

        ShapePath {
          strokeWidth: -1
          fillColor: Qt.rgba(doveCast.dove.colour[0] / 255, doveCast.dove.colour[1] / 255, doveCast.dove.colour[2] / 255, 1)
          PathSvg { path: Art.DOVE }
        }
      }
    }

    // The translation's initials, and the reference.
    Cast {
      id: abbrevCast
      visible: card.set !== null && card.set.abbrev !== null
      readonly property var part: visible ? card.set.abbrev : ({ text: "", size: 12, x: 0, y: 0, spacing: 0, wide: 1 })
      reach: [part.x, part.y - part.size, part.x + part.wide, part.y + part.size * 0.4]
      spread: card.set ? card.set.shadow.foot : 0
      tint: card.set ? card.set.shadow.colour : [0, 0, 0]
      strength: card.set ? card.set.shadow.strength : 0
      again: card.set ? card.set.shadow.again : 0
      fall: card.set ? card.set.shadow.fall : 0
      opacity: 0.68

      Line {
        within: abbrevCast
        at: abbrevCast.part.x
        base: abbrevCast.part.y
        text: abbrevCast.part.text
        color: words.ink
        font.family: card.tinyFamily
        font.bold: true
        font.pixelSize: abbrevCast.part.size
        font.letterSpacing: abbrevCast.part.spacing
      }
    }

    Cast {
      id: refCast
      visible: card.set !== null
      readonly property var part: visible ? card.set.ref : ({ text: "", size: 12, x: 0, y: 0, wide: 1 })
      reach: [part.x, part.y - part.size * 1.6, part.x + part.wide, part.y + part.size]
      spread: abbrevCast.spread
      tint: abbrevCast.tint
      strength: abbrevCast.strength
      again: abbrevCast.again
      fall: abbrevCast.fall
      opacity: 0.94

      Line {
        within: refCast
        at: refCast.part.x
        base: refCast.part.y
        text: refCast.part.text
        color: words.ink
        font.family: card.refFamily
        font.pixelSize: refCast.part.size
      }
    }

    // The words.
    Cast {
      id: words
      visible: card.set !== null
      readonly property color ink: card.set ? Qt.rgba(card.set.ink[0] / 255, card.set.ink[1] / 255, card.set.ink[2] / 255, 1) : "white"
      readonly property real size: card.set ? card.set.size : 40
      reach: card.set ? [card.set.reach[0] - size * 0.5, card.set.reach[1] - size * (card.plain ? 1.2 : 0.4), card.set.reach[2] + size * 0.5, card.set.reach[3] + size * (card.plain ? 0.9 : 0.1)] : [0, 0, 1, 1]
      spread: card.set ? card.set.shadow.words : 0
      tint: abbrevCast.tint
      strength: abbrevCast.strength
      again: abbrevCast.again
      fall: abbrevCast.fall

      Repeater {
        model: card.set ? card.set.rows : []

        Line {
          required property var modelData
          within: words
          at: modelData.at
          base: modelData.y
          side: modelData.side
          text: modelData.text
          color: words.ink
          font.family: card.wordsFamily
          font.italic: card.wordsItalic
          font.pixelSize: words.size
          font.letterSpacing: card.set ? card.set.track : 0
          font.wordSpacing: modelData.spacing
        }
      }
    }
  }
}
