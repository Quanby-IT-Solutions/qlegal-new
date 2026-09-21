import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';

import '../../support/catalogue.dart';

/// NFR-LOC-01 / DES-31 — the catalogue itself.
void main() {
  final Map<String, String> english = readCatalogue('app_en.arb');
  final Map<String, String> pseudo = readCatalogue('app_en_XA.arb');

  group('the catalogue is complete', () {
    test('it is not empty', () {
      expect(english, isNotEmpty);
    });

    test('no message is blank', () {
      final Iterable<String> blank = english.entries
          .where((MapEntry<String, String> e) => e.value.trim().isEmpty)
          .map((MapEntry<String, String> e) => e.key);
      expect(blank, isEmpty);
    });

    test('the pseudo-locale covers exactly the same keys', () {
      // A key present in one and not the other is a string that falls back silently —
      // and, for AC-A-13, a string the longest-string sample never exercises.
      expect(pseudo.keys.toSet(), english.keys.toSet());
    });
  });

  group('the delegate serves what the ARB holds', () {
    testWidgets('English resolves through AppL10n to the ARB values', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      // A sample spanning every namespace in the catalogue: shell, onboarding,
      // navigation, support and the security notice.
      expect(l10n.appTitle, english['appTitle']);
      expect(l10n.onbWelcomeAction, english['onbWelcomeAction']);
      expect(l10n.onbIntentInvited, english['onbIntentInvited']);
      expect(l10n.onbIdCaptureTipGlare, english['onbIdCaptureTipGlare']);
      expect(l10n.navNotifications, english['navNotifications']);
      expect(l10n.supportChatSubtitle, english['supportChatSubtitle']);
      expect(l10n.securityNoticeTitle, english['securityNoticeTitle']);
    });

    testWidgets('the pseudo-locale resolves to the expanded values', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.pseudo);

      expect(l10n.onbWelcomeAction, pseudo['onbWelcomeAction']);
      expect(l10n.onbWelcomeAction, isNot(english['onbWelcomeAction']));
      expect(l10n.onbWelcomeAction, startsWith('«'));
      expect(l10n.onbWelcomeAction, endsWith('»'));
    });

    testWidgets('placeholders substitute in both locales', (
      WidgetTester tester,
    ) async {
      final AppL10n en = await AppL10n.delegate.load(AppLocale.english);
      final AppL10n xa = await AppL10n.delegate.load(AppLocale.pseudo);

      expect(
        en.onbVerifyEmailSentTo('sean@example.com'),
        contains('sean@example.com'),
      );
      expect(
        xa.onbVerifyEmailSentTo('sean@example.com'),
        contains('sean@example.com'),
      );
      expect(en.commonStepOf(3, 10), 'Step 3 of 10');
      expect(xa.commonStepOf(3, 10), contains('3'));
    });

    testWidgets('a Client-owned value is never baked in (open item #9)', (
      WidgetTester tester,
    ) async {
      // The hotline number and hours are Client-owned and unconfirmed. The annex shows
      // placeholders; the catalogue keeps them as parameters so FND-4 supplies the real
      // values once #9 is answered, rather than a late change costing a release.
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      expect(l10n.supportCallNumber('(02) 8888 1234'), '(02) 8888 1234');
      expect(
        l10n.supportCallHours('Mon - Fri, 8AM - 5PM'),
        'Mon - Fri, 8AM - 5PM',
      );
    });
  });

  group('the pseudo-locale is a longest-string sample', () {
    test('every message with display text is longer than its English source', () {
      for (final MapEntry<String, String> entry in english.entries) {
        // A message that is only a placeholder has no display text to lengthen.
        if (entry.value.replaceAll(RegExp(r'\{[^{}]*\}'), '').trim().isEmpty) {
          continue;
        }
        expect(
          pseudo[entry.key]!.length,
          greaterThan(entry.value.length),
          reason: '${entry.key} was not expanded',
        );
      }
    });

    test('placeholders survive expansion', () {
      // **Arguments must survive; sub-message bodies must not.** `{email}` is structure
      // and has to come through untouched. `{No pages yet}` is the *body* of a plural
      // branch — display text, which the whole point of the pseudo-locale is to accent
      // and lengthen. The first version of this check matched any `{...}` and so demanded
      // that plural bodies stay in English, which DOC-1's first plural exposed.
      for (final MapEntry<String, String> entry in english.entries) {
        for (final String argument in _argumentsIn(entry.value)) {
          expect(
            pseudo[entry.key],
            contains(argument),
            reason: '${entry.key} lost $argument',
          );
        }
      }
    });
  });
}

/// The ICU **arguments** in [message] — the parts that must survive verbatim.
///
/// A simple placeholder contributes `{name}`. A plural or select contributes its header,
/// `{name, plural,`, because the selectors and keywords after it are structure too while
/// the bodies between them are not.
List<String> _argumentsIn(String message) {
  final List<String> found = <String>[];
  int i = 0;
  while (i < message.length) {
    if (message[i] != '{') {
      i++;
      continue;
    }
    final int end = _matchingBrace(message, i);
    if (end < 0) break;

    final String inner = message.substring(i + 1, end);
    final RegExpMatch? complex = RegExp(
      r'^\s*(\w+)\s*,\s*(plural|select|selectordinal)\s*,',
    ).firstMatch(inner);
    if (complex != null) {
      found.add('{${complex.group(1)}, ${complex.group(2)},');
      // Each `{...}` after the header is a **branch body**, not an argument: its contents
      // are display text and may themselves hold arguments — `other{{count} pages}`. So
      // recurse into the body's *contents*, never into the body as a whole.
      found.addAll(
        _argumentsInBranches(inner.substring(complex.group(0)!.length)),
      );
    } else if (!inner.contains('{')) {
      found.add('{$inner}');
    }
    // Past the whole argument. Without this the scan walks into the branch bodies and
    // treats `=0{No pages yet}` as a placeholder that must survive in English.
    i = end + 1;
  }
  return found;
}

/// The arguments inside a plural's or select's branch bodies.
List<String> _argumentsInBranches(String branches) {
  final List<String> found = <String>[];
  int i = 0;
  while (i < branches.length) {
    if (branches[i] != '{') {
      i++;
      continue;
    }
    final int end = _matchingBrace(branches, i);
    if (end < 0) break;
    found.addAll(_argumentsIn(branches.substring(i + 1, end)));
    i = end + 1;
  }
  return found;
}

int _matchingBrace(String message, int open) {
  int depth = 0;
  for (int i = open; i < message.length; i++) {
    if (message[i] == '{') depth++;
    if (message[i] == '}') {
      depth--;
      if (depth == 0) return i;
    }
  }
  return -1;
}
