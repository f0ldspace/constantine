pragma ComponentBehavior: Bound

import QtQuick
import qs.Commons
import qs.Ui
import "Model.js" as Model

// The languages, each under its own name, and beside them the translations
// of the one in hand. English keeps its two wider canons set apart, and every
// translation that does not print the book being read says so. Choosing a
// language that has a single translation opens it at once, at the same book,
// chapter and verse.
Rectangle {
  id: menu

  required property Theme theme
  property string currentId: ""
  property string bookId: ""
  property string bookName: ""
  // Which column the keyboard is in: 0 the languages, 1 the translations.
  property int column: 1
  // The language whose translations are listed, and the one in hand there.
  property int languageCursor: 0
  property int cursor: 0

  signal picked(string id)

  readonly property var languages: Model.languages()
  readonly property string currentLanguage: Model.translationLanguage(menu.currentId)
  readonly property var language: menu.languages[menu.languageCursor] || menu.languages[0]
  readonly property var entries: {
    var out = [], wider = false, list = menu.language ? menu.language.translations : [];
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (item.extended && !wider) { wider = true; out.push({ divider: true, title: "With the wider canon" }); }
      out.push({
        divider: false, id: item.id, abbrev: item.abbrev, name: item.name,
        english: item.english && item.english !== item.name ? item.english : "",
        carries: Model.translationCarries(item.id, menu.bookId)
      });
    }
    return out;
  }
  readonly property var ids: (menu.language ? menu.language.translations : []).map(function(item) { return item.id; })

  function languageIndex(code) {
    for (var i = 0; i < menu.languages.length; i++) if (menu.languages[i].code === code) return i;
    return 0;
  }

  // The face a language's own name is set in.
  function faceFor(code) {
    var script = menu.theme.scripts[code];
    var wanted = script ? script.families : [];
    for (var i = 0; i < wanted.length; i++) if (menu.theme.installed.indexOf(wanted[i]) >= 0) return wanted[i];
    return menu.theme.serif;
  }

  // The translation a language opens with: the one being read if it is in
  // that language, or else the first that prints this book.
  function opening(language) {
    var list = language ? language.translations : [];
    for (var i = 0; i < list.length; i++) if (list[i].id === menu.currentId) return list[i].id;
    for (var n = 0; n < list.length; n++) if (Model.translationCarries(list[n].id, menu.bookId) !== false) return list[n].id;
    return list.length ? list[0].id : "";
  }

  function settle() { menu.cursor = Math.max(0, menu.ids.indexOf(menu.opening(menu.language))); }

  function show(languages) {
    menu.languageCursor = menu.languageIndex(menu.currentLanguage);
    menu.settle();
    menu.column = languages === true ? 0 : 1;
  }

  function move(delta) {
    if (menu.column === 0) {
      menu.languageCursor = (menu.languageCursor + delta + menu.languages.length) % menu.languages.length;
      menu.settle();
    } else if (menu.ids.length) {
      menu.cursor = (menu.cursor + delta + menu.ids.length) % menu.ids.length;
    }
  }

  // Left to the languages, right to the translations.
  function side(delta) { menu.column = delta < 0 ? 0 : 1; }

  function choose(index) {
    menu.languageCursor = index;
    menu.settle();
    // One translation: nothing more to choose. Several: go and choose.
    if (menu.ids.length === 1) menu.picked(menu.ids[0]);
    else menu.column = 1;
  }

  function activate() {
    if (menu.column === 0) menu.choose(menu.languageCursor);
    else if (menu.ids.length) menu.picked(menu.ids[menu.cursor]);
  }

  readonly property int languagesWidth: Style.space(206)
  readonly property int listWidth: Style.space(318)

  width: languagesWidth + listWidth + Style.space(17)
  // The room there is for it. Past that, each list scrolls on its own.
  property int maxHeight: 100000
  height: Math.min(maxHeight, Math.max(tongues.implicitHeight, column.implicitHeight) + Style.space(16))

  // Keeps the row the keyboard is on in sight.
  function reveal() {
    var row = Style.space(28), top = Style.space(30) + menu.languageCursor * row;
    tonguesView.show(top, row);
    for (var i = 0; i < entryRows.count; i++) {
      var item = entryRows.itemAt(i);
      if (item && !item.modelData.divider && item.modelData.id === menu.ids[menu.cursor]) { columnView.show(item.y, item.height); break; }
    }
  }
  onCursorChanged: Qt.callLater(menu.reveal)
  onLanguageCursorChanged: { columnView.contentY = 0; Qt.callLater(menu.reveal); }
  onHeightChanged: Qt.callLater(menu.reveal)
  onVisibleChanged: if (visible) Qt.callLater(menu.reveal)

  // One of the two lists: as tall as the menu, and scrolled by the wheel
  // when it is longer.
  component List: Flickable {
    id: list
    y: Style.space(8)
    height: menu.height - Style.space(16)
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    flickableDirection: Flickable.VerticalFlick
    interactive: contentHeight > height

    function show(top, tall) {
      if (contentHeight <= height) { contentY = 0; return; }
      var from = top - Style.space(30), to = top + tall + Style.space(6);
      if (from < contentY) contentY = Math.max(0, from);
      else if (to > contentY + height) contentY = Math.min(contentHeight - height, to - height);
    }

    WheelScroll { flickable: list; stepHeight: Style.space(28) }

    // Where the list is, when there is more of it than shows.
    Rectangle {
      parent: list
      visible: list.contentHeight > list.height
      anchors.right: parent.right
      width: Math.max(2, Style.space(2))
      radius: width / 2
      y: list.height * list.contentY / list.contentHeight
      height: list.height * list.height / list.contentHeight
      color: menu.theme.faint
      opacity: 0.6
    }
  }
  radius: Style.cornerRadius
  color: theme.raised
  border.width: Math.max(1, Style.spacing.hairline)
  border.color: theme.rule

  // Clicks on the menu itself go no further, and neither does the wheel: it
  // scrolls a list here or nothing, never the page underneath.
  MouseArea {
    anchors.fill: parent
    acceptedButtons: Qt.AllButtons
    onWheel: function(wheel) { wheel.accepted = true }
  }

  component Heading: Item {
    property alias text: label.text
    width: parent ? parent.width : 0
    height: Style.space(30)

    Caps {
      id: label
      anchors.left: parent.left
      anchors.leftMargin: Style.space(10)
      anchors.right: parent.right
      anchors.rightMargin: Style.space(10)
      anchors.bottom: parent.bottom
      anchors.bottomMargin: Style.space(7)
      color: menu.theme.muted
      font.family: menu.theme.ui
    }
  }

  // ---- Languages ---------------------------------------------------------
  List {
    id: tonguesView
    x: Style.space(8)
    width: menu.languagesWidth
    contentHeight: tongues.implicitHeight

  Column {
    id: tongues
    width: menu.languagesWidth

    Heading { text: "Language" }

    Repeater {
      model: menu.languages

      Item {
        id: tongue

        required property var modelData
        required property int index
        readonly property bool viewed: index === menu.languageCursor
        readonly property bool atCursor: viewed && menu.column === 0
        readonly property bool chosen: modelData.code === menu.currentLanguage

        width: tongues.width
        height: Style.space(28)

        Rectangle {
          anchors.fill: parent
          anchors.topMargin: 1
          anchors.bottomMargin: 1
          radius: Style.cornerRadius
          color: tongue.atCursor || tongueMouse.containsMouse ? menu.theme.hover : (tongue.viewed ? menu.theme.wash : "transparent")
          border.width: tongue.atCursor ? Math.max(1, Style.space(1)) : 0
          border.color: menu.theme.accent
        }

        // Its own name in its own script, then the English one.
        Text {
          id: native
          x: Style.space(10)
          width: Math.min(implicitWidth, parent.width - english.width - Style.space(28))
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: tongue.modelData.native
          color: tongue.chosen ? menu.theme.accent : menu.theme.strong
          font.family: menu.faceFor(tongue.modelData.code)
          // The scripts with small bodies are set a size up, to sit level.
          font.pixelSize: Style.font.subtitle + (menu.theme.scripts[tongue.modelData.code] ? 2 : 0)
          font.weight: tongue.chosen ? Font.DemiBold : Font.Normal
          elide: Text.ElideRight
        }

        Text {
          id: english
          anchors.right: parent.right
          anchors.rightMargin: Style.space(10)
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: tongue.modelData.native === tongue.modelData.name ? "" : tongue.modelData.name
          color: menu.theme.muted
          font.family: menu.theme.ui
          font.pixelSize: Style.font.caption
        }

        MouseArea {
          id: tongueMouse
          anchors.fill: parent
          hoverEnabled: true
          cursorShape: Qt.PointingHandCursor
          onClicked: menu.choose(tongue.index)
        }
      }
    }
  }

  }

  Rectangle {
    x: tonguesView.x + tonguesView.width + Style.space(4)
    y: Style.space(12)
    width: Math.max(1, Style.spacing.hairline)
    height: parent.height - Style.space(24)
    color: menu.theme.rule
  }

  // ---- The translations in that language ---------------------------------
  List {
    id: columnView
    x: tonguesView.x + tonguesView.width + Style.space(9)
    width: menu.listWidth - Style.space(8)
    contentHeight: column.implicitHeight

  Column {
    id: column
    width: menu.listWidth - Style.space(8)

    Heading {
      text: menu.language
        ? (menu.language.native === menu.language.name ? menu.language.name : menu.language.native + "  ·  " + menu.language.name)
        : ""
    }

    Repeater {
      id: entryRows
      model: menu.entries

      Item {
        id: entry

        required property var modelData
        readonly property bool atCursor: !modelData.divider && menu.column === 1 && menu.ids[menu.cursor] === modelData.id
        readonly property bool chosen: !modelData.divider && modelData.id === menu.currentId
        readonly property bool twoLines: !modelData.divider && modelData.english !== ""

        width: column.width
        height: modelData.divider ? Style.space(34) : Style.space(twoLines ? 48 : 30)

        Caps {
          visible: entry.modelData.divider
          anchors.left: parent.left
          anchors.leftMargin: Style.space(10)
          anchors.bottom: parent.bottom
          anchors.bottomMargin: Style.space(6)
          text: entry.modelData.title || ""
          color: menu.theme.muted
          font.family: menu.theme.ui
        }

        Rectangle {
          visible: !entry.modelData.divider
          anchors.fill: parent
          anchors.topMargin: 1
          anchors.bottomMargin: 1
          radius: Style.cornerRadius
          color: entry.atCursor || entryMouse.containsMouse ? menu.theme.hover : "transparent"
          border.width: entry.atCursor ? Math.max(1, Style.space(1)) : 0
          border.color: menu.theme.accent

          Text {
            id: abbrevText
            x: Style.space(10)
            width: Style.space(58)
            anchors.verticalCenter: parent.verticalCenter
            textFormat: Text.PlainText
            text: entry.modelData.abbrev || ""
            color: entry.chosen ? menu.theme.accent : menu.theme.strong
            font.family: menu.theme.ui
            font.pixelSize: Style.font.bodySmall
            font.bold: entry.chosen
            elide: Text.ElideRight
          }

          Column {
            anchors.left: abbrevText.right
            anchors.leftMargin: Style.space(6)
            anchors.right: trail.left
            anchors.rightMargin: Style.space(6)
            anchors.verticalCenter: parent.verticalCenter
            spacing: Style.space(1)

            Text {
              width: parent.width
              horizontalAlignment: Text.AlignLeft
              textFormat: Text.PlainText
              text: entry.modelData.name || ""
              color: entry.modelData.carries === false ? menu.theme.muted : menu.theme.ink
              font.family: menu.language ? menu.faceFor(menu.language.code) : menu.theme.serif
              font.pixelSize: Style.font.subtitle
              elide: Text.ElideRight
            }

            // What the edition is called in English, where that is not its name.
            Text {
              visible: entry.twoLines
              width: parent.width
              textFormat: Text.PlainText
              text: entry.modelData.english || ""
              color: menu.theme.muted
              font.family: menu.theme.ui
              font.pixelSize: Style.font.caption
              elide: Text.ElideRight
            }
          }

          Text {
            id: trail
            anchors.right: parent.right
            anchors.rightMargin: Style.space(10)
            anchors.verticalCenter: parent.verticalCenter
            textFormat: Text.PlainText
            text: entry.chosen ? "" : (entry.modelData.carries === false ? "no " + menu.bookName : "")
            color: entry.chosen ? menu.theme.accent : menu.theme.faint
            font.family: menu.theme.ui
            font.pixelSize: Style.font.caption
          }

          MouseArea {
            id: entryMouse
            anchors.fill: parent
            hoverEnabled: true
            cursorShape: Qt.PointingHandCursor
            onClicked: menu.picked(entry.modelData.id)
          }
        }
      }
    }
  }
  }
}
