import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:dio/dio.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_appointment_detail_screen.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

/// The lawyer's side: commission gate and detail screen (CON-20, PAL-71).
///
/// One file per area of the consultation flow, as CON-20 lays it out. Each group below is
/// one ticket's tests, opened by that ticket's own note: what was wrong, the server rule it
/// follows, and the file that rule or arithmetic was transcribed from. The `CONn-Tnn` ids
/// are the audit's, unchanged.
void main() {
  // CON-13 (PAL-64) — a commission-blocked lawyer can act on a consultation.
  //
  // A "lawyer" in this product is commission-blocked by definition, and the server asks no
  // commission for any consultation action. The detail screen used one record-less gate
  // (identity verified AND commission not blocked), so the one professional the consultation
  // product exists for saw every control disabled. The gate is now per record, the same rule
  // the list screen already applied: identity always, commission only for a notarisation.
  group(
    'CON-13 (PAL-64) — a commission-blocked lawyer can act on a consultation.',
    () {
      const UserProfile lawyer = UserProfile(
        id: 'enp-1',
        name: 'Atty. Lawyer',
        email: 'lawyer@example.com',
        role: 'enp',
        commissionBlocked: true,
        accountRoleBadge: 'lawyer',
        identityStatus: IdentityStatus.verified,
      );
      const UserProfile unverifiedLawyer = UserProfile(
        id: 'enp-1',
        name: 'Atty. Lawyer',
        email: 'lawyer@example.com',
        role: 'enp',
        commissionBlocked: true,
        accountRoleBadge: 'lawyer',
      );

      Map<String, dynamic> review(String purpose, String status) => {
        'id': 'review-1',
        'title': 'Request',
        'status': status,
        'appointmentPurpose': purpose,
        'enpId': status == 'open' ? null : 'enp-1',
        'clientName': 'Client One',
        'sessionMode': 'remote',
        'files': <Object>[],
      };

      Map<String, dynamic> appointment(String purpose) => {
        'id': 'appointment-1',
        'title': 'Meeting',
        'status': 'confirmed',
        'appointmentPurpose': purpose,
        'sessionMode': 'remote',
        'enpId': 'enp-1',
        'enpName': 'Atty. Lawyer',
        'clientName': 'Client One',
        'scheduledAt': '2026-10-06T10:00:00Z',
        'durationMinutes': 60,
        'canStart': true,
      };

      Future<void> pump(
        WidgetTester tester, {
        required UserProfile profile,
        required Map<String, dynamic> data,
        required bool isReview,
      }) async {
        tester.view.physicalSize = const Size(390, 844);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        final Dio dio = Dio()
          ..interceptors.add(
            InterceptorsWrapper(
              onRequest: (o, h) =>
                  h.resolve(Response(requestOptions: o, data: data)),
            ),
          );
        // A fresh tree, or the previous screen's State (and its loaded record) is reused.
        await tester.pumpWidget(const SizedBox());
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              enpAppointmentEventsProvider.overrideWith(
                (ref) => const Stream.empty(),
              ),
              enpAppointmentsClientProvider.overrideWithValue(
                EnpAppointmentsClient(dio),
              ),
            ],
            child: MaterialApp(
              localizationsDelegates: AppL10n.localizationsDelegates,
              supportedLocales: AppL10n.supportedLocales,
              home: EnpAppointmentDetailScreen(
                id: '${data['id']}',
                review: isReview,
                profile: profile,
                onClaim: (_) async {},
                onQuote: (_) async {},
                onCancel: (_) async {},
                fileBuilder: (_) => const Text('File'),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
      }

      bool enabled<T extends ButtonStyleButton>(
        WidgetTester tester,
        String label,
      ) {
        final Finder button = find.widgetWithText(T, label);
        expect(button, findsOneWidget, reason: '"$label" is not on screen');
        return tester.widget<T>(button).onPressed != null;
      }

      /// Claim, quote, start and cancel, each read off its own screen state.
      Future<Map<String, bool>> controls(
        WidgetTester tester, {
        required UserProfile profile,
        required String purpose,
      }) async {
        final Map<String, bool> result = <String, bool>{};
        await pump(
          tester,
          profile: profile,
          data: review(purpose, 'open'),
          isReview: true,
        );
        result['claim'] = enabled<FilledButton>(tester, 'Approve');
        await pump(
          tester,
          profile: profile,
          data: review(purpose, 'pending'),
          isReview: true,
        );
        result['quote'] = enabled<FilledButton>(tester, 'Send quote');
        await pump(
          tester,
          profile: profile,
          data: appointment(purpose),
          isReview: false,
        );
        result['start'] =
            find
                .widgetWithText(FilledButton, 'Start meeting')
                .evaluate()
                .isNotEmpty &&
            enabled<FilledButton>(tester, 'Start meeting');
        // Cancel lives in the sticky footer's ⋯ menu (p1 spec 4.2).
        final Finder more = find.byKey(const Key('enp-detail-more'));
        expect(more, findsOneWidget);
        await tester.tap(more);
        await tester.pumpAndSettle();
        final Finder cancel = find.widgetWithText(
          PopupMenuItem<String>,
          'Cancel appointment',
        );
        expect(
          cancel,
          findsOneWidget,
          reason: 'Cancel appointment is not in the menu',
        );
        result['cancel'] = tester.widget<PopupMenuItem<String>>(cancel).enabled;
        await tester.pumpWidget(const SizedBox());
        return result;
      }

      testWidgets(
        'CON13-T01: a commission-blocked lawyer can claim, quote, start '
        'and cancel a consultation',
        (tester) async {
          expect(
            await controls(tester, profile: lawyer, purpose: 'consultation'),
            {'claim': true, 'quote': true, 'start': true, 'cancel': true},
          );
        },
      );

      testWidgets('CON13-T02: the same profile still cannot act on a '
          'notarisation', (tester) async {
        expect(
          await controls(tester, profile: lawyer, purpose: 'notarization'),
          {'claim': false, 'quote': false, 'start': false, 'cancel': false},
        );
      });

      testWidgets(
        'CON13-T03: an identity-unverified lawyer can act on nothing, '
        'consultation included',
        (tester) async {
          expect(
            await controls(
              tester,
              profile: unverifiedLawyer,
              purpose: 'consultation',
            ),
            {'claim': false, 'quote': false, 'start': false, 'cancel': false},
          );
        },
      );

      group('CON13-T04: the blocked notice states the real reason', () {
        testWidgets('a verified lawyer on a consultation sees no notice', (
          tester,
        ) async {
          await pump(
            tester,
            profile: lawyer,
            data: appointment('consultation'),
            isReview: false,
          );
          expect(find.textContaining('Verify identity'), findsNothing);
          expect(find.textContaining('commission'), findsNothing);
          await tester.pumpWidget(const SizedBox());
        });

        testWidgets('a verified lawyer on a notarisation is told it is the '
            'commission, not identity', (tester) async {
          await pump(
            tester,
            profile: lawyer,
            data: appointment('notarization'),
            isReview: false,
          );
          expect(find.textContaining('Verify identity'), findsNothing);
          expect(
            find.text(
              'Your commission is not active. Notarial actions are unavailable.',
            ),
            findsOneWidget,
          );
          await tester.pumpWidget(const SizedBox());
        });

        testWidgets(
          'an unverified lawyer on a consultation is told to verify',
          (tester) async {
            await pump(
              tester,
              profile: unverifiedLawyer,
              data: appointment('consultation'),
              isReview: false,
            );
            expect(
              find.text('Verify identity on Profile to join'),
              findsOneWidget,
            );
            await tester.pumpWidget(const SizedBox());
          },
        );
      });

      group('the shared commission rule', () {
        EnpRecord record(String purpose) => EnpRecord(appointment(purpose));

        test('blocks a notarisation for a commission-blocked profile', () {
          expect(enpCommissionBlocks(lawyer, record('notarization')), isTrue);
        });

        test('never blocks a consultation', () {
          expect(enpCommissionBlocks(lawyer, record('consultation')), isFalse);
        });

        test(
          'blocks a notarisation for a lawyer badge even without the flag',
          () {
            const UserProfile badgeOnly = UserProfile(
              id: 'enp-1',
              name: 'x',
              email: 'x@example.com',
              accountRoleBadge: 'lawyer',
            );
            expect(
              enpCommissionBlocks(badgeOnly, record('notarization')),
              isTrue,
            );
          },
        );
      });
    },
  );

  // CON-14 (PAL-65) — the lawyer's detail screen describes a consultation as one.
  //
  // The screen labelled the purpose row "Notarization" (value "Consultation"), printed the
  // length as a bare "N minutes" (or "0 minutes" when absent), and kept notarial copy in its
  // status, timeline and next-step lines. The lawyer reads this screen when deciding what to
  // charge, so it now says "Service", "Lawyer" and "consultation", and the length comes from
  // the same catalogue helper the client app uses.
  group(
    "CON-14 (PAL-65) — the lawyer's detail screen describes a consultation as one.",
    () {
      const UserProfile lawyer = UserProfile(
        id: 'enp-1',
        name: 'Atty. Lawyer',
        email: 'lawyer@example.com',
        role: 'enp',
        commissionBlocked: true,
        accountRoleBadge: 'lawyer',
        identityStatus: IdentityStatus.verified,
      );

      Map<String, dynamic> appointment(String purpose, {int? minutes = 90}) => {
        'id': 'appointment-1',
        'title': 'Meeting',
        'status': 'confirmed',
        'appointmentPurpose': purpose,
        'notarizationType': 'jurat',
        'sessionMode': 'remote',
        'enpId': 'enp-1',
        'enpName': 'Atty. Lawyer',
        'clientName': 'Client One',
        'scheduledAt': '2026-10-06T10:00:00Z',
        'durationMinutes': ?minutes,
      };

      Map<String, dynamic> review({int? minutes = 90}) => {
        'id': 'review-1',
        'title': 'Consultation',
        'status': 'pending',
        'appointmentPurpose': 'consultation',
        'enpId': 'enp-1',
        'enpName': 'Atty. Lawyer',
        'clientName': 'Client One',
        'sessionMode': 'remote',
        'quoteDurationMinutes': minutes,
        'clientRecordingRequested': true,
        'createdAt': '2026-10-06T08:00:00Z',
        'updatedAt': '2026-10-06T08:00:00Z',
        'files': <Object>[],
      };

      Future<void> pump(
        WidgetTester tester,
        Map<String, dynamic> data, {
        required bool isReview,
      }) async {
        tester.view.physicalSize = const Size(390, 844);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        final Dio dio = Dio()
          ..interceptors.add(
            InterceptorsWrapper(
              onRequest: (o, h) =>
                  h.resolve(Response(requestOptions: o, data: data)),
            ),
          );
        await tester.pumpWidget(const SizedBox());
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              enpAppointmentEventsProvider.overrideWith(
                (ref) => const Stream.empty(),
              ),
              enpAppointmentsClientProvider.overrideWithValue(
                EnpAppointmentsClient(dio),
              ),
            ],
            child: MaterialApp(
              localizationsDelegates: AppL10n.localizationsDelegates,
              supportedLocales: AppL10n.supportedLocales,
              home: EnpAppointmentDetailScreen(
                id: '${data['id']}',
                review: isReview,
                profile: lawyer,
                onClaim: (_) async {},
                onQuote: (_) async {},
                onCancel: (_) async {},
                fileBuilder: (_) => const Text('File'),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
      }

      /// Every text on the screen, built or not, so a line below the fold still counts.
      Finder notarial() => find.textContaining(
        RegExp('notar', caseSensitive: false),
        skipOffstage: false,
      );

      testWidgets('CON14-T01: a consultation appointment shows Service and '
          'Lawyer, and no notarial copy anywhere', (tester) async {
        await pump(tester, appointment('consultation'), isReview: false);
        expect(find.text('SERVICE', skipOffstage: false), findsOneWidget);
        expect(find.text('LAWYER', skipOffstage: false), findsOneWidget);
        expect(find.text('NOTARY', skipOffstage: false), findsNothing);
        expect(notarial(), findsNothing);
        await tester.pumpWidget(const SizedBox());
      });

      testWidgets(
        'CON14-T01: a consultation upload has no notarial copy, and no '
        'recording row',
        (tester) async {
          await pump(tester, review(), isReview: true);
          expect(notarial(), findsNothing);
          expect(find.text('RECORDING', skipOffstage: false), findsNothing);
          await tester.pumpWidget(const SizedBox());
        },
      );

      testWidgets('a notarisation keeps its Notarization and Notary rows', (
        tester,
      ) async {
        await pump(tester, appointment('notarization'), isReview: false);
        expect(find.text('NOTARIZATION', skipOffstage: false), findsOneWidget);
        expect(find.text('NOTARY', skipOffstage: false), findsOneWidget);
        expect(find.text('Jurat', skipOffstage: false), findsOneWidget);
        expect(find.text('SERVICE', skipOffstage: false), findsNothing);
        await tester.pumpWidget(const SizedBox());
      });

      group('CON14-T02: a missing duration says Not set, never 0 minutes', () {
        testWidgets('appointment shape (durationMinutes)', (tester) async {
          await pump(
            tester,
            appointment('consultation', minutes: null),
            isReview: false,
          );
          expect(find.text('Not set', skipOffstage: false), findsOneWidget);
          expect(find.textContaining('0 minutes'), findsNothing);
          await tester.pumpWidget(const SizedBox());
        });

        testWidgets('upload shape (quoteDurationMinutes)', (tester) async {
          await pump(tester, review(minutes: null), isReview: true);
          expect(find.text('DURATION', skipOffstage: false), findsOneWidget);
          expect(find.text('Not set', skipOffstage: false), findsOneWidget);
          await tester.pumpWidget(const SizedBox());
        });
      });

      group('CON14-T03: 90 minutes reads the same as on the client', () {
        testWidgets('client helper', (tester) async {
          await tester.pumpWidget(
            MaterialApp(
              localizationsDelegates: AppL10n.localizationsDelegates,
              supportedLocales: AppL10n.supportedLocales,
              home: Builder(
                builder: (context) =>
                    Text(ConsultationDuration.labelOf(AppL10n.of(context), 90)),
              ),
            ),
          );
          await tester.pumpAndSettle();
          expect(find.text('1 hour 30 minutes'), findsOneWidget);
        });

        testWidgets('ENP appointment shape', (tester) async {
          await pump(tester, appointment('consultation'), isReview: false);
          expect(
            find.text('1 hour 30 minutes', skipOffstage: false),
            findsOneWidget,
          );
          await tester.pumpWidget(const SizedBox());
        });

        testWidgets('ENP upload shape', (tester) async {
          await pump(tester, review(), isReview: true);
          expect(
            find.text('1 hour 30 minutes', skipOffstage: false),
            findsOneWidget,
          );
          await tester.pumpWidget(const SizedBox());
        });
      });
    },
  );
}
