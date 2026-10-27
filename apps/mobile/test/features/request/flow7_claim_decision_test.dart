import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/pending_claim_section.dart';

/// FLOW-7 (PAL-194) — the client accepts or denies the notary who claimed their upload.
///
/// On `dev` a claimed client upload stays `pending` until the client accepts the notary
/// (`clientAcceptedEnpAt`); the quote is refused until then, and a denial returns it to
/// the pool with that notary kept off for 30 minutes (`reclaimAvailableAt`). Today's
/// staging sends no `clientAcceptedEnpAt`: nothing must change there.
void main() {
  Map<String, Object?> review(Map<String, Object?> extra) => <String, Object?>{
    'id': 'r1',
    'status': 'pending',
    'initiatedBy': 'client',
    'enpId': 'enp-1',
    'enpName': 'Atty. Maria Reyes',
    ...extra,
  };

  group('when a decision is owed', () {
    test('today\'s staging: no field, nothing to decide', () {
      expect(PendingClaim.fromReview(review(<String, Object?>{})), isNull);
    });
    test('dev, not yet accepted: the notary waits for the client', () {
      expect(
        PendingClaim.fromReview(
          review(<String, Object?>{'clientAcceptedEnpAt': null}),
        )?.notaryName,
        'Atty. Maria Reyes',
      );
    });
    test('already accepted, or notary-started: nothing to decide', () {
      expect(
        PendingClaim.fromReview(
          review(<String, Object?>{
            'clientAcceptedEnpAt': '2026-10-27T06:00:00.000Z',
          }),
        ),
        isNull,
      );
      expect(
        PendingClaim.fromReview(
          review(<String, Object?>{
            'clientAcceptedEnpAt': null,
            'initiatedBy': 'enp',
          }),
        ),
        isNull,
      );
    });
  });

  group('the client', () {
    late _Client client;
    late int decided;

    Future<void> pump(WidgetTester tester) async {
      decided = 0;
      await tester.pumpWidget(
        ProviderScope(
          overrides: [requestClientProvider.overrideWithValue(client)],
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: Scaffold(
              body: SingleChildScrollView(
                child: PendingClaimSection(
                  requestId: 'r1',
                  onDecided: () => decided++,
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('sees nothing when nothing is owed', (
      WidgetTester tester,
    ) async {
      client = _Client(null);
      await pump(tester);
      expect(find.byKey(const Key('pending-claim')), findsNothing);
    });

    testWidgets('accepts the notary', (WidgetTester tester) async {
      client = _Client(const PendingClaim(notaryName: 'Atty. Maria Reyes'));
      await pump(tester);
      expect(
        find.text('Atty. Maria Reyes picked up your request'),
        findsOneWidget,
      );
      await tester.tap(find.byKey(const Key('claim-accept')));
      await tester.pumpAndSettle();
      expect(client.calls, <String>['accept:r1']);
      expect(decided, 1);
    });

    testWidgets('declines with a reason', (WidgetTester tester) async {
      client = _Client(const PendingClaim(notaryName: 'Atty. Maria Reyes'));
      await pump(tester);
      await tester.tap(find.byKey(const Key('claim-deny')));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const Key('claim-deny-reason')),
        'Too far',
      );
      await tester.tap(find.byKey(const Key('claim-deny-confirm')));
      await tester.pumpAndSettle();
      expect(client.calls, <String>['deny:r1:Too far']);
    });
  });

  group('the notary', () {
    test('waits for the client on dev, not on staging', () {
      expect(
        EnpRecord(<String, dynamic>{
          ...review(<String, Object?>{'clientAcceptedEnpAt': null}),
        }).waitsForClientAcceptance,
        isTrue,
      );
      expect(
        EnpRecord(<String, dynamic>{
          ...review(<String, Object?>{}),
        }).waitsForClientAcceptance,
        isFalse,
      );
    });

    test('sees when a denial lifts, and only while it lasts', () {
      final DateTime later = DateTime.now().add(const Duration(minutes: 20));
      final DateTime earlier = DateTime.now().subtract(
        const Duration(minutes: 1),
      );
      expect(
        EnpRecord(<String, dynamic>{
          'id': 'r1',
          'reclaimAvailableAt': later.toUtc().toIso8601String(),
        }).reclaimAvailableAt,
        isNotNull,
      );
      expect(
        EnpRecord(<String, dynamic>{
          'id': 'r1',
          'reclaimAvailableAt': earlier.toUtc().toIso8601String(),
        }).reclaimAvailableAt,
        isNull,
      );
    });
  });
}

class _Client extends UnavailableRequestClient {
  _Client(this.claim);

  PendingClaim? claim;
  final List<String> calls = <String>[];

  @override
  Future<PendingClaim?> pendingClaim(String requestId) async => claim;

  @override
  Future<void> acceptAssignedEnp(String requestId) async {
    calls.add('accept:$requestId');
    claim = null;
  }

  @override
  Future<void> denyAssignedEnp(String requestId, {String? reason}) async {
    calls.add('deny:$requestId:${reason ?? ''}');
    claim = null;
  }
}
