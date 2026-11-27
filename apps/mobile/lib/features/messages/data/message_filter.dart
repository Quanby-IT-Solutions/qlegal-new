/// The terms a draft would be refused for, before it is sent (QC-5, PAL-116).
///
/// **A port of web's preview, not a second opinion.** The server's filter is final
/// (`messages.service.ts` refuses a send with `MESSAGE_BLOCKED`); web previews it as the
/// user types (`core/lib/content-filter/client-filter.ts` over `normalize.ts`), and this
/// is that preview, so both clients warn about the same drafts. Only `block` terms matter
/// here: a `mask` term is starred out by the server and the message still goes.
///
/// One known gap: web strips every diacritic through Unicode NFD, which Dart has no
/// built-in for, so [_plain] covers the Latin accents Filipino and Spanish text uses. A
/// term disguised with a rarer accent is not warned about, and the server still refuses
/// it, which is the fallback the ticket names.
library;

/// One entry of `GET /messages/filter-terms` (`PublicMessageFilterTermSchema`).
class DmFilterTerm {
  const DmFilterTerm({required this.normalized, required this.blocks});

  final String normalized;

  /// `action: block`. A `mask` term is false.
  final bool blocks;

  static DmFilterTerm? fromJson(Map<String, Object?> json) {
    final Object? term = json['normalized'];
    if (term is! String || term.trim().isEmpty) return null;
    return DmFilterTerm(
      normalized: term.trim(),
      blocks: json['action'] == 'block',
    );
  }
}

/// The `block` terms in [text], each once, in the order of [terms].
List<String> blockedTermsIn(String text, List<DmFilterTerm> terms) {
  final String normalized = normalizeForFilter(text);
  if (normalized.isEmpty) return const <String>[];
  return <String>[
    for (final DmFilterTerm term in terms)
      if (term.blocks && _matches(normalized, term.normalized)) term.normalized,
  ];
}

/// Web's `normalize`: lower case, accents off, look-alike digits and symbols read as
/// letters, anything else a space, runs of three or more of a letter collapsed, and a
/// spaced-out word ("b a d") joined back up.
String normalizeForFilter(String input) {
  final List<String> units = <String>[];
  for (final int rune in input.toLowerCase().runes) {
    final String plain =
        _plain[String.fromCharCode(rune)] ?? String.fromCharCode(rune);
    for (final int r in plain.runes) {
      final String c = String.fromCharCode(r);
      final String mapped = _leet[c] ?? c;
      units.add(_isWordChar(mapped) ? mapped : ' ');
    }
  }

  final List<String> collapsed = <String>[];
  for (int i = 0; i < units.length;) {
    int end = i + 1;
    while (end < units.length && units[end] == units[i]) {
      end++;
    }
    if (_isWordChar(units[i]) && end - i >= 3) {
      collapsed.add(units[i]);
    } else {
      collapsed.addAll(units.sublist(i, end));
    }
    i = end;
  }

  final StringBuffer out = StringBuffer();
  String last = '';
  for (int i = 0; i < collapsed.length; i++) {
    final String unit = collapsed[i];
    if (unit == ' ' && _removableSeparator(collapsed, i)) continue;
    if (unit == ' ' && last == ' ') continue;
    out.write(unit);
    last = unit;
  }
  return out.toString().trim();
}

bool _removableSeparator(List<String> units, int i) {
  final String? prev = i > 0 ? units[i - 1] : null;
  final String? next = i + 1 < units.length ? units[i + 1] : null;
  if (prev == null || next == null || prev == ' ' || next == ' ') return false;
  final String? prevPrev = i > 1 ? units[i - 2] : null;
  final String? nextNext = i + 2 < units.length ? units[i + 2] : null;
  return prevPrev == ' ' || nextNext == ' ';
}

/// Web's `findMatches`, for a `block` term: a whole-word match, or for a term of four
/// letters or more, anywhere at all.
bool _matches(String text, String term) {
  for (int from = 0; ;) {
    final int start = text.indexOf(term, from);
    if (start == -1) break;
    final int end = start + term.length;
    final bool before = start == 0 || !_isWordChar(text[start - 1]);
    final bool after = end >= text.length || !_isWordChar(text[end]);
    if (before && after) return true;
    from = start + 1;
  }
  return term.length >= 4 && text.contains(term);
}

bool _isWordChar(String c) => RegExp(r'^[a-z0-9]$').hasMatch(c);

const Map<String, String> _leet = <String, String>{
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  r'$': 's',
};

const Map<String, String> _plain = <String, String>{
  'á': 'a',
  'à': 'a',
  'â': 'a',
  'ä': 'a',
  'ã': 'a',
  'å': 'a',
  'é': 'e',
  'è': 'e',
  'ê': 'e',
  'ë': 'e',
  'í': 'i',
  'ì': 'i',
  'î': 'i',
  'ï': 'i',
  'ó': 'o',
  'ò': 'o',
  'ô': 'o',
  'ö': 'o',
  'õ': 'o',
  'ú': 'u',
  'ù': 'u',
  'û': 'u',
  'ü': 'u',
  'ñ': 'n',
  'ç': 'c',
  'ý': 'y',
  'ÿ': 'y',
};
