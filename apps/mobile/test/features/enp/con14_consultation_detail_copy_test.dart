import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_appointment_detail_screen.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

/// CON-14 (PAL-65) — the lawyer's detail screen describes a consultation as one.
///
/// The screen labelled the purpose row "Notarization" (value "Consultation"), printed the
/// length as a bare "N minutes" (or "0 minutes" when absent), and kept notarial copy in its
/// status, timeline and next-step lines. The lawyer reads this screen when deciding what to
/// charge, so it now says "Service", "Lawyer" and "consultation", and the length comes from
/// the same catalogue helper the client app uses.
void main() {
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

  testWidgets('CON14-T01: a consultation upload has no notarial copy, and no '
      'recording row', (tester) async {
    await pump(tester, review(), isReview: true);
    expect(notarial(), findsNothing);
    expect(find.text('RECORDING', skipOffstage: false), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });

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
}
