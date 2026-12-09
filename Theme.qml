import QtQuick
import qs.Commons
import qs.Commons as Commons

// The reader's tones. By default they are the Bible's own: the warm paper and
// ink of the website (web/style.css), dark on a dark Omarchy theme and light
// on a light one, with its red for the accent and the words of Christ. With
// `followTheme` every tone is drawn from the bar's theme instead: one paper,
// one ink and an accent only where the theme has one to give. Either way the
// quieter inks are held to a contrast floor, so a caption is as readable on a
// light page as on a dark one.
QtObject {
  id: theme

  property QtObject bar: null
  // Take the Omarchy theme's colours as they are, not the Bible's own.
  property bool followTheme: false

  // ---- What the Omarchy theme gives --------------------------------------
  readonly property color shellPaper: Commons.Color.popups.background
  readonly property color shellInk: bar && bar.foreground !== undefined && bar.foreground.a > 0
    ? bar.foreground : Commons.Color.popups.text
  readonly property bool dark: Util.luminance(shellPaper) < 0.4

  // ---- The Bible's own palette, as the website names it -------------------
  readonly property var own: dark
    ? ({ bg: "#0f0e0c", raised: "#171512", ink: "#ece6da", scr: "#cfcabf", soft: "#b9b0a1", faint: "#8a8275",
         accent: "#eb4034", christ: "#f0857b", rule: 0.10, edge: 0.2, sel: 0.10, hlmix: 0.30 })
    : ({ bg: "#f4efe4", raised: "#fbf8f1", ink: "#211d17", scr: "#3c3832", soft: "#4e473c", faint: "#6f6759",
         accent: "#b2221c", christ: "#a82a22", rule: 0.13, edge: 0.2, sel: 0.10, hlmix: 0.42 })

  readonly property color paper: followTheme ? shellPaper : own.bg
  // What a menu or a popover is cut from, a step off the page.
  readonly property color raised: followTheme ? shellPaper : own.raised
  readonly property color themeInk: followTheme ? shellInk : own.ink

  // Titles and anything that must stand out.
  readonly property color strong: themeInk
  // Scripture: a step under full strength, so the page reads as a calm tone
  // and the headings, numbers and controls around it as the brighter layer.
  // Never so far under that it stops being easy to read.
  readonly property color ink: {
    if (!followTheme) return floor(own.scr, 7);
    var dimmed = Util.mix(themeInk, paper, 0.14);
    return contrast(dimmed, paper) >= 9 ? dimmed : (contrast(Util.mix(themeInk, paper, 0.07), paper) >= 7 ? Util.mix(themeInk, paper, 0.07) : themeInk);
  }
  // Secondary text, captions, and the faintest text that still has to be
  // read: the website's inks, each held to the same floor as the theme's.
  readonly property color soft: followTheme ? tone(8.0) : floor(own.soft, 8.0)
  readonly property color muted: followTheme ? tone(5.4) : floor(Util.mix(Qt.color(own.soft), Qt.color(own.faint), 0.5), 5.4)
  readonly property color faint: followTheme ? tone(4.6) : floor(own.faint, 4.6)
  // Rules, washes and fills.
  readonly property color rule: Util.alpha(themeInk, followTheme ? (dark ? 0.16 : 0.2) : own.rule)
  // The line around the panel itself, solid.
  readonly property color edge: Util.mix(paper, themeInk, own.edge)
  readonly property color wash: Util.alpha(themeInk, 0.055)
  readonly property color hover: Util.alpha(themeInk, 0.09)
  readonly property color selection: Util.mix(paper, themeInk, followTheme ? (dark ? 0.15 : 0.1) : own.sel)

  // The one accent. A monochrome theme has none to give, so there emphasis
  // falls back to full-strength ink and the layout carries the rest.
  readonly property color accent: !followTheme ? Qt.color(own.accent)
    : (hasChroma(Commons.Color.accent) && contrast(Commons.Color.accent, paper) >= 3 ? Commons.Color.accent : themeInk)
  readonly property color accentWash: Util.alpha(accent, dark ? 0.16 : 0.12)
  readonly property color wordsOfChrist: !followTheme ? Qt.color(own.christ)
    : (hasChroma(Commons.Color.urgent) && contrast(Commons.Color.urgent, paper) >= 3
      ? Commons.Color.urgent : (dark ? "#e0766f" : "#a82a22"))
  readonly property color searchHit: !followTheme || hasChroma(Commons.Color.accent) ? accent : (dark ? "#e5c07b" : "#8a5a00")

  readonly property string ui: bar && bar.fontFamily ? bar.fontFamily : Style.font.family
  // A family name rich text can ask for by name (the bar font is an alias).
  readonly property string icons: Style.font.resolvedFamily
  property string serif: ui

  // ---- The script of the translation being read -----------------------
  // Literata sets Latin and Cyrillic. Every other script gets a serif of its
  // own from the fonts the system carries, with the size and leading that
  // script needs: Devanagari and Bengali hang from a headline and stack
  // marks above and below it, Arabic carries its vowels over and under the
  // line, and Nastaliq runs downhill and wants the most room of all. `serif`
  // stays the face of the reader's own words; `text` is the face of
  // Scripture, book names and references.
  property string language: "en"
  readonly property var scripts: ({
    zh: { families: ["Noto Serif CJK SC", "Noto Serif CJK TC", "Source Han Serif SC"], scale: 1.0, leading: 1.1, spread: 1.0, plain: true },
    hi: { families: ["Noto Serif Devanagari", "Noto Sans Devanagari"], scale: 1.02, leading: 1.14, spread: 0.96, plain: true },
    bn: { families: ["Noto Serif Bengali", "Noto Sans Bengali"], scale: 1.02, leading: 1.14, spread: 0.96, plain: true },
    ar: { families: ["Noto Naskh Arabic", "Amiri", "Noto Sans Arabic"], scale: 1.2, leading: 1.16, spread: 0.8, plain: true, rtl: true },
    ur: { families: ["Noto Nastaliq Urdu", "Noto Naskh Arabic", "Noto Sans Arabic"], labels: ["Noto Naskh Arabic", "Noto Sans Arabic"],
      scale: 1.04, leading: 1.5, spread: 0.92, plain: true, rtl: true }
  })
  readonly property var script: scripts[language] || null
  readonly property var installed: Qt.fontFamilies()
  // The first of a script's faces that is installed; with none, the reader's
  // serif, and the system finds the glyphs where it can.
  readonly property string text: {
    var wanted = script ? script.families : [];
    for (var i = 0; i < wanted.length; i++) if (installed.indexOf(wanted[i]) >= 0) return wanted[i];
    return serif;
  }
  // Book names and references in the chrome, where a line has only the room
  // of a line: Nastaliq is too tall for that, so Urdu's labels are in Naskh.
  readonly property string label: {
    var wanted = script && script.labels ? script.labels : [];
    for (var i = 0; i < wanted.length; i++) if (installed.indexOf(wanted[i]) >= 0) return wanted[i];
    return text;
  }
  // Scripture's size and leading against Literata's.
  readonly property real scale: script ? script.scale : 1
  readonly property real leading: script ? script.leading : 1
  // The same for a line whose height is a share of the font's own, as in
  // the splash and the share card: these faces already carry tall lines,
  // so most want less added than Literata, not more.
  readonly property real spread: script && script.spread ? script.spread : 1
  // A script with no italic and no capitals is never slanted or letterspaced:
  // a slant is not its emphasis, and spacing pulls joined letters apart.
  readonly property bool plain: script ? script.plain === true : false
  readonly property bool rtl: script ? script.rtl === true : false

  readonly property var highlighters: ["#e5c07b", "#98c379", "#61afef", "#c678dd", "#e06c75", "#d19a66"]

  function hasChroma(color) {
    return Math.max(color.r, color.g, color.b) - Math.min(color.r, color.g, color.b) > 0.08;
  }

  function contrast(a, b) {
    var la = Util.luminance(a), lb = Util.luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  // `color` as it is where it clears `ratio` on the paper, and where it does
  // not, moved toward full ink until it does.
  function floor(color, ratio) {
    var wanted = Qt.color(color);
    if (contrast(wanted, paper) >= ratio) return wanted;
    var low = 0, high = 1;
    for (var i = 0; i < 12; i++) {
      var middle = (low + high) / 2;
      if (contrast(Util.mix(wanted, themeInk, middle), paper) >= ratio) high = middle;
      else low = middle;
    }
    return Util.mix(wanted, themeInk, high);
  }

  // The quietest mix of ink into paper that still reaches `ratio`.
  function tone(ratio) {
    var low = 0, high = 1;
    for (var i = 0; i < 12; i++) {
      var middle = (low + high) / 2;
      if (contrast(Util.mix(themeInk, paper, middle), paper) >= ratio) low = middle;
      else high = middle;
    }
    return Util.mix(themeInk, paper, low);
  }

  function highlighter(index) {
    return highlighters[index - 1] || accent;
  }

  // A highlighter laid on the paper: solid, so rich text can paint it.
  function highlightFill(index) {
    return Util.mix(paper, Qt.color(highlighter(index)), followTheme ? (dark ? 0.3 : 0.38) : own.hlmix);
  }

  function hex(color) {
    function part(value) {
      var text = Math.round(Math.max(0, Math.min(1, value)) * 255).toString(16);
      return text.length < 2 ? "0" + text : text;
    }
    return "#" + part(color.r) + part(color.g) + part(color.b);
  }
}
