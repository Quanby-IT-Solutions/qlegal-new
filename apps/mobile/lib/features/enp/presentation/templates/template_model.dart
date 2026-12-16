import 'package:flutter/foundation.dart';

import 'package:mobile/core/l10n/l10n.dart';

/// The notarial act a built-in template performs (web `NotarialAct`).
enum NotarialAct {
  jurat('Jurat'),
  acknowledgment('Acknowledgment'),
  oathAffirmation('Oath and Affirmation'),
  copyCertification('Copy Certification');

  const NotarialAct(this.label);

  /// English identity/fallback; prefer [notarialActLabel] for UI.
  final String label;
}

/// Localized notarial-act label for template UI.
String notarialActLabel(AppL10n l10n, NotarialAct act) => switch (act) {
  NotarialAct.jurat => l10n.enpTplActJurat,
  NotarialAct.acknowledgment => l10n.enpTplActAcknowledgment,
  NotarialAct.oathAffirmation => l10n.enpTplActOathAffirmation,
  NotarialAct.copyCertification => l10n.enpTplActCopyCertification,
};

/// One built-in template of the catalogue (web `LEGAL_TEMPLATES`).
@immutable
class TemplateInfo {
  const TemplateInfo({
    required this.id,
    required this.title,
    required this.description,
    required this.act,
  });

  final String id;
  final String title;
  final String description;
  final NotarialAct act;
}

enum TFieldType { text, multiline, select, date, number, peso, checkbox }

/// How a date field stores and prints its value.
enum TDateFormat {
  /// `2026-08-18`, the value of an HTML date input.
  iso,

  /// `18th day of August, 2026`, the way a deed writes it.
  deed,

  /// `June 12, 2026`, free-text long form many web editors store.
  long,
}

/// A form field of a template step. [key] is the web editor's data key, so a document
/// saved on the phone opens on the web and the other way round.
@immutable
class TField implements TItem {
  const TField(
    this.key,
    this.label, {
    this.type = TFieldType.text,
    this.required = false,
    this.hint,
    this.helper,
    this.options = const <String>[],
    this.allowOther = false,
    this.digitsOnly = false,
    this.maxLength,
    this.dateFormat = TDateFormat.iso,
    this.wordsKey,
    this.visible,
    this.initial = '',
  });

  final String key;
  final String label;
  final TFieldType type;
  final bool required;
  final String? hint;

  /// Where the value is printed, shown under the field ("Appears in paragraph 2").
  final String? helper;
  final List<String> options;

  /// A select that also takes a typed value ("Or type custom").
  final bool allowOther;

  /// Strips every non-digit as it is typed (web `sanitizeNumericLikeFieldValue`).
  final bool digitsOnly;
  final int? maxLength;
  final TDateFormat dateFormat;

  /// A [TFieldType.number] / [TFieldType.peso] field fills this sibling key with its value
  /// in words as it is typed.
  final String? wordsKey;

  /// Hides the field while this answers false. Read with the values of its own scope: the
  /// whole document, or one item of a repeatable group.
  final bool Function(Map<String, dynamic> scope)? visible;

  /// The value a new item of a repeatable group starts with.
  final String initial;
}

/// A repeatable group (IDs, parties, witnesses): Add / Remove, stored as a list.
@immutable
class TGroup implements TItem {
  const TGroup(
    this.key,
    this.itemLabel,
    this.fields, {
    this.min = 1,
    this.max = 10,
    this.scalar = false,
  });

  final String key;

  /// "Seller" gives "Seller 1", "Add seller", "Remove seller 2".
  final String itemLabel;

  /// With [scalar], one field and the stored list holds plain strings (web `witnesses`).
  final List<TField> fields;
  final int min;
  final int max;
  final bool scalar;

  Map<String, String> emptyItem() => <String, String>{
    for (final TField f in fields) f.key: f.initial,
  };
}

sealed class TItem {
  const TItem();
}

/// A plain heading plus its fields; sections are separated by 24 dp and a hairline
/// (spec §1.2 item 4).
@immutable
class TSection {
  const TSection(this.title, this.items);
  final String title;
  final List<TItem> items;
}

/// A step of 1-2 sections (spec §4.6 C).
@immutable
class TStep {
  const TStep(this.title, this.sections);
  final String title;
  final List<TSection> sections;

  Iterable<TField> get fields sync* {
    for (final TSection s in sections) {
      for (final TItem i in s.items) {
        if (i is TField) yield i;
        if (i is TGroup) yield* i.fields;
      }
    }
  }
}

/// A piece of a paragraph of the document preview.
@immutable
sealed class Seg {
  const Seg();
}

class TextSeg extends Seg {
  const TextSeg(this.text, {this.bold = false, this.italic = false});
  final String text;
  final bool bold;
  final bool italic;
}

/// A blank of the document: shows [value] when filled, [fallback] when empty. Tapping it
/// jumps to the field [fieldKey].
class FieldSeg extends Seg {
  const FieldSeg(
    this.fieldKey,
    this.value,
    this.fallback, {
    this.bold = false,
    this.upper = false,
  });
  final String fieldKey;
  final String value;
  final String fallback;
  final bool bold;
  final bool upper;

  bool get isEmpty => value.trim().isEmpty;
  String get shown =>
      isEmpty ? fallback : (upper ? value.toUpperCase() : value);
}

enum DocStyle {
  title,
  heading,
  center,
  para,
  indent,
  item,
  quote,
  signature,
  small,
  spacer,
  table,
}

/// One cell of a [DocStyle.table] row.
typedef DocCell = List<Seg>;

/// One row of a [DocStyle.table].
typedef DocRow = List<DocCell>;

@immutable
class DocBlock {
  const DocBlock(this.style, this.segs, {this.rows});
  final DocStyle style;
  final List<Seg> segs;

  /// When [style] is [DocStyle.table], the header + body rows (each cell a list of segs).
  final List<DocRow>? rows;
}

typedef Values = Map<String, dynamic>;

/// What one template needs to be filled in natively: its steps, its starting values and
/// the wording of the document (spec §4.6 C, "TemplateStepSpec").
@immutable
class TemplateSpec {
  const TemplateSpec({
    required this.id,
    required this.steps,
    required this.defaults,
    required this.document,
    this.whatYouNeed = const <String>[],
    this.pages = 1,
  });

  final String id;
  final List<TStep> steps;

  /// A fresh copy each time, so two drafts never share a list.
  final Values Function() defaults;
  final List<DocBlock> Function(Values v) document;

  /// The editor's section names, shown on the detail page ("What you'll need").
  final List<String> whatYouNeed;
  final int pages;

  Iterable<TField> get allFields sync* {
    for (final TStep s in steps) {
      yield* s.fields;
    }
  }
}

// ── Document DSL ───────────────────────────────────────────────────────────────────

const String blankLine = '_____________';

/// Reads a string value, tolerating a missing or non-string entry.
String sv(Values v, String key) {
  final Object? x = v[key];
  return x is String ? x : (x == null ? '' : '$x');
}

/// Reads a repeatable group as a list of maps.
List<Map<String, String>> gv(Values v, String key) {
  final Object? x = v[key];
  if (x is! List) return const <Map<String, String>>[];
  return <Map<String, String>>[
    for (final Object? e in x)
      if (e is Map)
        <String, String>{
          for (final MapEntry<dynamic, dynamic> en in e.entries)
            '${en.key}': en.value is String
                ? en.value as String
                : '${en.value ?? ''}',
        },
  ];
}

/// Reads a scalar repeatable group (a list of strings).
List<String> lv(Values v, String key) {
  final Object? x = v[key];
  if (x is! List) return const <String>[];
  return <String>[for (final Object? e in x) e is String ? e : '${e ?? ''}'];
}

Seg t(String text) => TextSeg(text);
Seg tb(String text) => TextSeg(text, bold: true);
Seg ti(String text) => TextSeg(text, italic: true);

/// A blank bound to the field [key] of [v].
Seg f(
  Values v,
  String key, {
  String fallback = blankLine,
  bool bold = false,
  bool upper = false,
}) => FieldSeg(key, sv(v, key), fallback, bold: bold, upper: upper);

/// A blank with a computed [value] that still jumps to [key].
Seg fv(
  String key,
  String value, {
  String fallback = blankLine,
  bool bold = false,
}) => FieldSeg(key, value, fallback, bold: bold);

DocBlock title(String text) => DocBlock(DocStyle.title, <Seg>[tb(text)]);
DocBlock heading(String text) => DocBlock(DocStyle.heading, <Seg>[tb(text)]);
DocBlock centered(List<Seg> segs) => DocBlock(DocStyle.center, segs);
DocBlock para(List<Seg> segs) => DocBlock(DocStyle.para, segs);
DocBlock indent(List<Seg> segs) => DocBlock(DocStyle.indent, segs);
DocBlock item(List<Seg> segs) => DocBlock(DocStyle.item, segs);
DocBlock quote(List<Seg> segs) => DocBlock(DocStyle.quote, segs);
DocBlock small(List<Seg> segs) => DocBlock(DocStyle.small, segs);
DocBlock signature(List<Seg> segs) => DocBlock(DocStyle.signature, segs);
const DocBlock spacer = DocBlock(DocStyle.spacer, <Seg>[]);

/// A real table in the preview (rows of cells; put the header as the first row).
DocBlock docTable(List<DocRow> rows) =>
    DocBlock(DocStyle.table, const <Seg>[], rows: rows);

DocCell cell(List<Seg> segs) => segs;
DocCell cellText(String text, {bool bold = false}) => <Seg>[
  bold ? tb(text) : t(text),
];

void _collectEmpty(Iterable<Seg> segs, Set<String> seen, List<FieldSeg> out) {
  for (final Seg s in segs) {
    if (s is FieldSeg && s.isEmpty && seen.add(s.fieldKey)) out.add(s);
  }
}

String _segsText(Iterable<Seg> segs) => segs
    .map(
      (Seg s) => switch (s) {
        TextSeg() => s.text,
        FieldSeg() => s.shown,
      },
    )
    .join();

/// The empty fields of a document, each key once, in reading order.
List<FieldSeg> emptyBlanks(List<DocBlock> blocks) {
  final Set<String> seen = <String>{};
  final List<FieldSeg> out = <FieldSeg>[];
  for (final DocBlock b in blocks) {
    _collectEmpty(b.segs, seen, out);
    if (b.rows != null) {
      for (final DocRow row in b.rows!) {
        for (final DocCell c in row) {
          _collectEmpty(c, seen, out);
        }
      }
    }
  }
  return out;
}

/// The document as plain text, the text alternative of the preview (spec §4.6 a11y).
String plainText(List<DocBlock> blocks) {
  final List<String> lines = <String>[];
  for (final DocBlock b in blocks) {
    if (b.style == DocStyle.table && b.rows != null) {
      for (final DocRow row in b.rows!) {
        lines.add(row.map(_segsText).join(' | '));
      }
    } else {
      lines.add(_segsText(b.segs));
    }
  }
  return lines.join('\n');
}
