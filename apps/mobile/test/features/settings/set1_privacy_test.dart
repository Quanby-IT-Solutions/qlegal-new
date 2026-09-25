import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/settings/data/data_rights_client.dart';
import 'package:mobile/features/settings/domain/data_right.dart';
import 'package:mobile/features/settings/presentation/screens/privacy_screen.dart';

import 'set1_test_support.dart';

void main() {
  late Set1TestHarness harness;

  setUp(() async => harness = await Set1TestHarness.create());

  group('SET1-T02 — FR-SET-04 / SEC-12: rights, consequences and receipts', () {
    Widget privacy({
      bool rightsAvailable = false,
      bool consentsAvailable = false,
      List<ConsentRecordSummary>? consents,
      DataRightReceipt? receipt,
      void Function(DataRight)? onExercise,
      VoidCallback? onContact,
    }) => harness.wrap(
      PrivacyScreen(
        onExercise: onExercise ?? (DataRight _) {},
        onContact: onContact ?? () {},
        onEditLegalName: () {},
        onBack: () {},
        consents: consents,
        areRightsAvailable: rightsAvailable,
        areConsentsAvailable: consentsAvailable,
        receipt: receipt,
      ),
      key: '$rightsAvailable-$consentsAvailable-${receipt?.reference}',
    );

    test('every right carries its own consequence statement', () {
      // FR-SET-04 requires a plain consequence per right. Held as a property of the enum,
      // so the fifth right cannot ship without one.
      // **Two rights, not four.** Viewing and withdrawing a consent left this list: both
      // are now done on the consent itself, where the record the user is acting on is in
      // front of them, rather than as abstract "rights" a row away from it.
      expect(DataRight.values, hasLength(2));
      expect(DataRight.values.map((DataRight r) => r.name), <String>[
        'requestCopy',
        'deleteAccount',
      ]);
    });

    test('only erasure is destructive', () {
      // Confirming both would teach the user to dismiss the one that matters.
      expect(
        DataRight.values.where((DataRight r) => r.isDestructive),
        <DataRight>[DataRight.deleteAccount],
      );
    });

    testWidgets('each right shows its label and consequence together', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(privacy());
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );

      for (final DataRight right in DataRight.values) {
        expect(
          find.text(right.labelOf(l10n)),
          findsWidgets,
          reason: right.name,
        );
        expect(
          find.text(right.consequenceOf(l10n)),
          findsOneWidget,
          reason: '${right.name} must state its consequence beside its control',
        );
      }
      // The erasure consequence denies the two things a person would wrongly assume.
      expect(
        l10n.setRightDeleteConsequence.toLowerCase(),
        contains('stay valid'),
      );
      expect(
        l10n.setRightDeleteConsequence.toLowerCase(),
        contains("can't be undone"),
      );
      // A copy request is not a deletion request, and says so.
      expect(
        l10n.setRightCopyConsequence.toLowerCase(),
        contains('nothing is deleted'),
      );
    });

    testWidgets('every right is listed even when the transport is missing', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(privacy());
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );

      // The right exists under RA 10173 whether or not our button does. Hiding it would
      // be the app deciding the user has fewer rights than they have.
      expect(find.text(l10n.setRightDelete), findsWidgets);
      expect(find.text(l10n.setRightsUnavailableTitle), findsWidgets);
      expect(find.text(l10n.setRightsUnavailableBody), findsOneWidget);
      // …and the support channel, which takes the request today, is offered.
      expect(find.text(l10n.setContact), findsOneWidget);
    });

    testWidgets(
      'an absent consent list is never rendered as "you agreed to nothing"',
      (WidgetTester tester) async {
        await tester.pumpWidget(privacy());
        await tester.pump();
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(PrivacyScreen)),
        );
        expect(find.text(l10n.setConsentsUnavailable), findsOneWidget);
      },
    );

    testWidgets('when consents are available they show what and when', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        privacy(
          consentsAvailable: true,
          consents: <ConsentRecordSummary>[
            ConsentRecordSummary(
              purpose: 'Identity verification',
              agreedAt: DateTime.utc(2026, 8, 26),
            ),
          ],
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );
      expect(find.text('Identity verification'), findsOneWidget);
      expect(
        find.text(
          l10n.setConsentRecordedOn(PhFormats.date(DateTime.utc(2026, 8, 26))),
        ),
        findsOneWidget,
      );
    });

    testWidgets('a receipt carries a reference, not just a tick', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        privacy(
          receipt: DataRightReceipt(
            right: DataRight.requestCopy,
            reference: 'DSR-2026-0007',
            submittedAt: DateTime.utc(2026, 8, 28),
          ),
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );
      expect(find.text(l10n.setReceiptTitle), findsOneWidget);
      // "We got it" with nothing to quote is an animation, not a receipt.
      expect(find.text(l10n.setReceiptBody('DSR-2026-0007')), findsOneWidget);
    });

    test('a receipt with no reference is not a receipt', () {
      expect(
        DataRightReceipt.fromJson(DataRight.requestCopy, <String, Object?>{}),
        isNull,
      );
      expect(
        DataRightReceipt.fromJson(DataRight.requestCopy, <String, Object?>{
          'reference': '   ',
        }),
        isNull,
      );
      final DataRightReceipt? ok = DataRightReceipt.fromJson(
        DataRight.requestCopy,
        <String, Object?>{
          'reference': 'DSR-1',
          'submittedAt': '2026-08-28T00:00:00Z',
        },
      );
      expect(ok!.reference, 'DSR-1');
    });

    test(
      'the shipped client refuses rather than returning an empty consent list',
      () async {
        const DataRightsClient client = UnavailableDataRightsClient();
        // An empty list renders as "you have agreed to nothing" — false, and exactly the
        // reassuring lie a privacy screen must never tell.
        await expectLater(client.consents(), throwsA(isA<Object>()));
        await expectLater(client.requestCopy(), throwsA(isA<Object>()));
        await expectLater(client.requestDeletion(), throwsA(isA<Object>()));
        await expectLater(client.withdraw('x'), throwsA(isA<Object>()));
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — the legal-name warning (FR-SET-06).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SET1-T03 — FR-SET-06: changing a legal name', () {
    testWidgets('the warning is attached to the control, not discovered after', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        harness.wrap(
          PrivacyScreen(
            onExercise: (DataRight _) {},
            onContact: () {},
            onEditLegalName: () {},
            onBack: () {},
          ),
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );

      expect(find.text(l10n.setLegalNameEdit), findsWidgets);
      expect(find.text(l10n.setLegalNameWarning), findsOneWidget);
      // "May", not "will": whether re-verification is required is the Client's rule.
      expect(l10n.setLegalNameWarning.toLowerCase(), contains('may mean'));
      // …and it gives the reason, so the warning is not an arbitrary threat.
      expect(l10n.setLegalNameWarning.toLowerCase(), contains('match your id'));
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 4 — a change applies immediately and persists (FR-SET-01..03).
}
