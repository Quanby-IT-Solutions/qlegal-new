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
      for (final MapEntry<String, String> entry in english.entries) {
        for (final RegExpMatch match in RegExp(
          r'\{[^{}]*\}',
        ).allMatches(entry.value)) {
          expect(
            pseudo[entry.key],
            contains(match.group(0)),
            reason: '${entry.key} lost ${match.group(0)}',
          );
        }
      }
    });
  });
}
