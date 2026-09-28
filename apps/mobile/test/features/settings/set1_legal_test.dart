import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/features/settings/data/legal_content.dart';
import 'package:mobile/features/settings/domain/legal_document.dart';
import 'package:mobile/features/settings/presentation/screens/legal_document_screen.dart';
import 'package:mobile/features/settings/presentation/screens/legal_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import 'notarioph_settings_test_support.dart';
import 'set1_test_support.dart';

/// SET1-T21 — FR-SET-05: the Terms of Use and the Privacy Policy, in the app.
///
/// The row used to show a snackbar saying the wording was being prepared, which on a device
/// reads as "nothing happens". The wording exists: it is the Client's approved copy, already
/// published on the web product, and `scripts/mobile/legal-content-sync.mjs --check` is what
/// proves the two are still character-for-character the same document. These tests cover the
/// app's half — that both documents are reachable, complete, and readable.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('the content is whole', () {
    test('both documents ship, dated, with every part filled', () {
      expect(
        legalDocuments.map((LegalDocument document) => document.kind),
        <LegalDocumentKind>[
          LegalDocumentKind.termsOfUse,
          LegalDocumentKind.privacyPolicy,
        ],
      );

      for (final LegalDocument document in legalDocuments) {
        expect(document.heading, isNotEmpty);
        // SEC-08 records consent against the version shown, so a document with no date is
        // one the app cannot honestly ask anybody to rely on.
        expect(document.effectiveDate, isNotEmpty);
        expect(document.intro, isNotEmpty);
        expect(
          document.sections.length,
          greaterThan(10),
          reason: '${document.heading} lost most of its parts in the copy',
        );
        for (final LegalSection section in document.sections) {
          expect(section.heading, isNotEmpty);
          expect(
            section.hasBody,
            isTrue,
            reason: '${section.heading} is a heading with nothing under it',
          );
          for (final LegalClause clause in section.clauses) {
            expect(clause.heading, isNotEmpty);
            expect(
              clause.paragraphs.isNotEmpty || clause.bullets.isNotEmpty,
              isTrue,
              reason: '${clause.heading} is a heading with nothing under it',
            );
          }
        }
      }
    });

    test('a slug resolves to one document, and an unknown one to none', () {
      expect(LegalDocumentKind.bySlug('terms'), LegalDocumentKind.termsOfUse);
      expect(
        LegalDocumentKind.bySlug('privacy'),
        LegalDocumentKind.privacyPolicy,
      );
      expect(LegalDocumentKind.bySlug('data-sharing'), isNull);
      expect(LegalDocumentKind.bySlug(null), isNull);
    });

    test('both routes are published and gated on a session (FR-NAV-07)', () {
      for (final String name in <String>[
        'settingsLegal',
        'settingsLegalDocument',
      ]) {
        final AppRoute? route = RouteRegistry.byName(name);
        expect(route, isNotNull, reason: '$name must be published');
        expect(route!.gate, RouteGate.session, reason: name);
      }
    });
  });

  group('Settings reaches it', () {
    testWidgets('the legal row calls its destination (WN — was a snackbar)', (
      WidgetTester tester,
    ) async {
      final Set1TestHarness harness = await Set1TestHarness.create();
      int opened = 0;
      await tester.pumpWidget(harness.settings(onLegal: () => opened++));
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byKey(const Key('settings-row-legal'))),
      );

      await _tap(tester, find.text(l10n.setLegal));

      expect(opened, 1);
    });
  });

  group('the list', () {
    testWidgets('names both documents and which version they are', (
      WidgetTester tester,
    ) async {
      final List<LegalDocumentKind> opened = <LegalDocumentKind>[];
      await pumpSettingsSurface(
        tester,
        LegalScreen(
          documents: legalDocuments,
          onOpen: (LegalDocument document) => opened.add(document.kind),
          onBack: () {},
        ),
      );
      final AppL10n l10n = AppL10n.of(tester.element(find.byType(LegalScreen)));

      for (final LegalDocument document in legalDocuments) {
        expect(find.text(document.heading), findsOneWidget);
        expect(
          find.text(l10n.legalEffective(document.effectiveDate)),
          findsWidgets,
        );
      }

      await _tap(tester, find.byKey(const Key('legal-row-privacy')));
      expect(opened, <LegalDocumentKind>[LegalDocumentKind.privacyPolicy]);
    });

    testWidgets('a link to a document that does not exist says so', (
      WidgetTester tester,
    ) async {
      await pumpSettingsSurface(
        tester,
        LegalScreen(
          documents: legalDocuments,
          notice: 'We couldn\'t find that document.',
          onOpen: (LegalDocument _) {},
          onBack: () {},
        ),
      );

      expect(find.byKey(const Key('legal-unknown-document')), findsOneWidget);
      // …and the way on is still the list itself, not a dead end.
      expect(find.byKey(const Key('legal-row-terms')), findsOneWidget);
    });

    testWidgets('there is a way out (SF-26)', (WidgetTester tester) async {
      int left = 0;
      await pumpSettingsSurface(
        tester,
        LegalScreen(
          documents: legalDocuments,
          onOpen: (LegalDocument _) {},
          onBack: () => left++,
        ),
      );

      await _tap(tester, find.byType(QBackControl));
      expect(left, 1);
    });
  });

  group('a document', () {
    testWidgets('opens as its parts, and a part opens to its text', (
      WidgetTester tester,
    ) async {
      await pumpSettingsSurface(
        tester,
        LegalDocumentScreen(document: termsOfUse, onBack: () {}),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(LegalDocumentScreen)),
      );
      final LegalSection first = termsOfUse.sections.first;

      expect(find.text(termsOfUse.heading), findsOneWidget);
      expect(
        find.text(l10n.legalEffective(termsOfUse.effectiveDate)),
        findsOneWidget,
      );
      expect(find.text(first.heading), findsOneWidget);
      // Collapsed: the heading is there, the twenty paragraphs under it are not.
      expect(find.text(first.paragraphs.first), findsNothing);

      await _tap(tester, find.text(first.heading));
      expect(find.text(first.paragraphs.first), findsOneWidget);

      // …and closes again, or the reader is trapped below twenty-two open parts.
      await _tap(tester, find.text(first.heading));
      expect(find.text(first.paragraphs.first), findsNothing);
    });

    testWidgets('the introduction is previewed, then shown in full', (
      WidgetTester tester,
    ) async {
      await pumpSettingsSurface(
        tester,
        LegalDocumentScreen(document: privacyPolicy, onBack: () {}),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(LegalDocumentScreen)),
      );

      expect(find.text(privacyPolicy.intro.first), findsOneWidget);
      expect(find.text(privacyPolicy.intro.last), findsNothing);

      await _tap(tester, find.text(l10n.legalIntroMore));
      expect(find.text(l10n.legalIntroLess), findsOneWidget);
      expect(find.text(privacyPolicy.intro.last), findsOneWidget);
    });

    testWidgets('a part announces that it can be opened (SF-30)', (
      WidgetTester tester,
    ) async {
      await pumpSettingsSurface(
        tester,
        LegalDocumentScreen(document: termsOfUse, onBack: () {}),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(LegalDocumentScreen)),
      );
      final String heading = termsOfUse.sections.first.heading;

      final Semantics wrapper = tester
          .widgetList<Semantics>(find.byType(Semantics))
          .firstWhere(
            (Semantics candidate) => candidate.properties.label == heading,
          );
      expect(wrapper.properties.button, isTrue);
      expect(wrapper.properties.hint, l10n.legalSectionHint);
    });
  });

  group('layout', () {
    testWidgets('the list survives 100/150/200/310%', (
      WidgetTester tester,
    ) async {
      await verifySettingsViewport(
        tester,
        name: 'set-1/legal',
        builder: (_) => LegalScreen(
          documents: legalDocuments,
          onOpen: (LegalDocument _) {},
          onBack: () {},
        ),
      );
    });

    testWidgets('a document survives 100/150/200/310%', (
      WidgetTester tester,
    ) async {
      await verifySettingsViewport(
        tester,
        name: 'set-1/legal-document',
        builder: (_) =>
            LegalDocumentScreen(document: termsOfUse, onBack: () {}),
      );
    });
  });
}

/// Scrolls a control into view before tapping it.
///
/// A legal document is taller than any phone, so its parts are below the fold by
/// construction — and a tap that misses is a test that passes for the wrong reason.
Future<void> _tap(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
  await tester.tap(finder);
  await tester.pumpAndSettle();
}
