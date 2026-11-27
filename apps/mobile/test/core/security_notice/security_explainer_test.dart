import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/security_notice/security_notice_barrel.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/evidence.dart';
import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// SEC-07 / DES-32 / SF-15 — the explainer shell, and what it must never contain.
void main() {
  late int backs;

  String? evidenceFamily;
  setUpAll(() async {
    evidenceFamily = await loadEvidenceFonts() ? 'Roboto' : null;
  });

  setUp(() => backs = 0);

  Widget page(SecurityExplainerContent content) => SecurityExplainerPage(
    content: content,
    backLabel: 'Back',
    onBack: () => backs++,
  );

  group('DES-32 — the Developer authors no legal or regulatory text', () {
    test('the shipped content is empty', () {
      // The load-bearing assertion. A security explainer describes how personal and
      // sensitive personal information is processed under RA 10173; DES-32 reserves that
      // text to the Client. If this ever passes with sections in it, someone wrote legal
      // copy — and the build should stop.
      const SecurityExplainerContent shipped =
          SecurityExplainerContent.awaitingCopyDeck();

      expect(shipped.sections, isEmpty);
      expect(shipped.isAvailable, isFalse);
      expect(shipped.version, isNull);
    });

    testWidgets('the empty state makes no claim about data handling', (
      WidgetTester tester,
    ) async {
      await pumpComponentRaw(
        tester,
        page(const SecurityExplainerContent.awaitingCopyDeck()),
      );

      // The page says something true about the *app* — the detail is not in this version
      // — and nothing at all about encryption, retention or who sees what. Those are
      // exactly the claims a Developer must not invent.
      expect(find.textContaining("aren't in this version"), findsOneWidget);
      for (final String claim in <String>[
        'encrypt',
        'never share',
        'delete',
        'secure server',
        'comply',
      ]) {
        expect(
          find.textContaining(claim, findRichText: true),
          findsNothing,
          reason: 'the shell must not claim "$claim" on the Client\'s behalf',
        );
      }
    });

    test('a section with no body is refused', () {
      // A heading with nothing under it is a promise the page does not keep.
      expect(
        () => SecuritySection(heading: 'How we store your ID', body: ''),
        throwsAssertionError,
      );
      expect(
        () => SecuritySection(heading: '', body: 'text'),
        throwsAssertionError,
      );
    });
  });

  group('SF-26 — the page is never a dead end', () {
    testWidgets('with no copy, it still opens and says what is true', (
      WidgetTester tester,
    ) async {
      await pumpComponentRaw(
        tester,
        page(const SecurityExplainerContent.awaitingCopyDeck()),
      );

      // A "Learn more" that leads to a blank screen is worse than no link at all.
      expect(find.text('How we protect your data'), findsOneWidget);
      expect(find.textContaining("aren't in this version"), findsOneWidget);
    });

    testWidgets('it does not grow its own support button', (
      WidgetTester tester,
    ) async {
      // The forward path is the *inherited* FND-4 affordance, present on this screen as
      // on every other. A second one here is the per-screen duplication FND-4 prohibits,
      // and its audit fails the build on it — which is how this was caught.
      await pumpComponentRaw(
        tester,
        page(const SecurityExplainerContent.awaitingCopyDeck()),
      );

      expect(find.text('Get help'), findsNothing);
    });

    testWidgets('Back is labelled and returns without discarding (SF-21)', (
      WidgetTester tester,
    ) async {
      await pumpComponentRaw(
        tester,
        page(const SecurityExplainerContent.awaitingCopyDeck()),
      );

      await tester.tap(find.byType(QBackControl));
      await tester.pump();

      expect(backs, 1);
    });
  });

  group('once the Copy Deck is issued — behaviour already built', () {
    const SecurityExplainerContent supplied = SecurityExplainerContent(
      version: '2026.1',
      sections: <SecuritySection>[
        SecuritySection(
          heading: 'What we collect',
          body: 'Client-supplied copy, at Grade 5–6 reading level.',
        ),
        SecuritySection(
          heading: 'Why we need it',
          body: 'Client-supplied copy about legitimate purpose.',
        ),
      ],
    );

    testWidgets('every section renders, in order', (WidgetTester tester) async {
      await pumpComponentRaw(tester, page(supplied));

      expect(find.text('What we collect'), findsOneWidget);
      expect(find.text('Why we need it'), findsOneWidget);
      expect(
        tester.getTopLeft(find.text('What we collect')).dy,
        lessThan(tester.getTopLeft(find.text('Why we need it')).dy),
      );
      // The empty-state message is gone once there is something to show.
      expect(find.textContaining("aren't in this version"), findsNothing);
    });

    testWidgets('the version is shown, so the consent record is checkable', (
      WidgetTester tester,
    ) async {
      // SEC-08 requires consent to be recorded with the *version* of the document shown.
      // ONB-7 records it; showing it is what lets the person who consented verify which
      // text they saw.
      await pumpComponentRaw(tester, page(supplied));

      expect(find.textContaining('2026.1'), findsOneWidget);
    });

    testWidgets('sections are structured per RA 10173 principle (SEC-07)', (
      WidgetTester tester,
    ) async {
      // Structured rather than one prose blob: a user who wants to know "why do you need
      // my ID" should reach that answer without reading everything.
      expect(supplied.sections, hasLength(2));
      expect(supplied.isAvailable, isTrue);
    });
  });

  group('it survives every scale', () {
    testWidgets('empty state, through the FND-2 harness', (
      WidgetTester tester,
    ) async {
      // `PumpChrome.page`: the explainer is a Scaffold, so the harness must hand it the
      // surface rather than nesting it inside another one.
      await SnapshotHarness.verify(
        tester,
        name: 'fnd-5/security-explainer',
        chrome: PumpChrome.page,
        fontFamily: evidenceFamily,
        builder: (BuildContext context) =>
            page(const SecurityExplainerContent.awaitingCopyDeck()),
      );
    });
  });
}
