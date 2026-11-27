import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_appointment_detail_screen.dart';
import 'package:mobile/features/enp/presentation/enp_external_payment_card.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

/// The lawyer's side of "direct payment": the card that confirms or rejects the proof.
void main() {
  Map<String, dynamic> status({
    String proof = 'submitted',
    bool paid = false,
    bool external = true,
    String? reference = 'GC-12345',
  }) => {
    'paid': paid,
    'status': 'pending',
    'totalFeePhp': 500,
    'externalPayment': external
        ? {
            'details': {
              'method': 'gcash',
              'accountName': 'Juan',
              'accountNumber': '09171234567',
            },
            'proofStatus': proof,
            'referenceNo': proof == 'submitted' ? reference : null,
            'proofSubmittedAt': proof == 'submitted'
                ? '2026-10-14T03:30:00Z'
                : null,
            'rejectionReason': null,
            'hasProof': proof == 'submitted',
          }
        : null,
  };

  /// Records `METHOD path` for every request and answers from [routes].
  Dio fakeDio(
    List<String> calls,
    List<Object?> bodies,
    Object? Function(RequestOptions) routes,
  ) => Dio()
    ..interceptors.add(
      InterceptorsWrapper(
        onRequest: (o, h) {
          calls.add('${o.method} ${o.path.split('/v1/').last}');
          bodies.add(o.data);
          try {
            final data = routes(o);
            h.resolve(Response(requestOptions: o, data: data));
          } on DioException catch (e) {
            h.reject(e);
          }
        },
      ),
    );

  Future<void> mountCard(
    WidgetTester tester,
    Dio dio, {
    Stream<int>? events,
    VoidCallback? onChanged,
    ProofLinkOpener? openLink,
  }) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          enpAppointmentEventsProvider.overrideWith(
            (ref) => events ?? const Stream.empty(),
          ),
          enpAppointmentsClientProvider.overrideWithValue(
            EnpAppointmentsClient(dio),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          theme: AppTheme.light(),
          home: Scaffold(
            body: SingleChildScrollView(
              child: EnpExternalPaymentCard(
                appointmentId: 'appt-1',
                onChanged: onChanged,
                openLink: openLink ?? (_) async => true,
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Finder key(String k) => find.byKey(Key(k));

  group('states', () {
    testWidgets('proof submitted shows the reference, date and actions', (
      tester,
    ) async {
      final calls = <String>[];
      await mountCard(tester, fakeDio(calls, [], (_) => status()));
      expect(calls, ['GET appointments/appt-1/booking-quote/payment']);
      expect(find.text('Direct payment'), findsOneWidget);
      expect(find.text('Proof submitted'), findsOneWidget);
      expect(find.text('Reference no.'), findsOneWidget);
      expect(find.text('GC-12345'), findsOneWidget);
      expect(find.text('Submitted'), findsOneWidget);
      expect(find.textContaining('2026'), findsOneWidget);
      expect(
        find.text(
          'Check that the amount arrived in your account before confirming.',
        ),
        findsOneWidget,
      );
      expect(find.text('View proof'), findsOneWidget);
      expect(find.text('Confirm payment'), findsOneWidget);
      expect(find.text('Reject'), findsOneWidget);
    });

    testWidgets('awaiting proof says waiting for payment', (tester) async {
      await mountCard(
        tester,
        fakeDio([], [], (_) => status(proof: 'awaiting_proof')),
      );
      expect(find.text('Waiting for payment'), findsOneWidget);
      expect(
        find.text("The client hasn't uploaded proof of payment yet."),
        findsOneWidget,
      );
      expect(find.text('Confirm payment'), findsNothing);
    });

    testWidgets('a rejected proof says waiting for new proof', (tester) async {
      await mountCard(
        tester,
        fakeDio([], [], (_) => status(proof: 'rejected')),
      );
      expect(find.text('Waiting for new proof'), findsOneWidget);
      expect(
        find.text(
          'You rejected the last proof. The client can upload a new one.',
        ),
        findsOneWidget,
      );
      expect(find.text('Confirm payment'), findsNothing);
    });

    testWidgets('nothing shows when not external, paid, or unreadable', (
      tester,
    ) async {
      await mountCard(tester, fakeDio([], [], (_) => status(external: false)));
      expect(key('enp-external-payment-card'), findsNothing);
      await mountCard(tester, fakeDio([], [], (_) => status(paid: true)));
      expect(key('enp-external-payment-card'), findsNothing);
      await mountCard(
        tester,
        fakeDio(
          [],
          [],
          (o) => throw DioException(
            requestOptions: o,
            response: Response(requestOptions: o, statusCode: 403),
            type: DioExceptionType.badResponse,
          ),
        ),
      );
      expect(key('enp-external-payment-card'), findsNothing);
    });

    testWidgets('a payment-updated socket event refetches the status', (
      tester,
    ) async {
      final events = StreamController<int>();
      addTearDown(events.close);
      var proof = 'awaiting_proof';
      final calls = <String>[];
      await mountCard(
        tester,
        fakeDio(calls, [], (_) => status(proof: proof)),
        events: events.stream,
      );
      expect(find.text('Waiting for payment'), findsOneWidget);
      proof = 'submitted';
      events.add(1);
      await tester.pumpAndSettle();
      expect(find.text('Proof submitted'), findsOneWidget);
      expect(calls, hasLength(2));
    });
  });

  group('actions', () {
    testWidgets('Confirm payment posts, says so, and refreshes the record', (
      tester,
    ) async {
      final calls = <String>[];
      var paid = false;
      var changed = 0;
      await mountCard(
        tester,
        fakeDio(calls, [], (o) {
          if (o.method == 'POST') {
            paid = true;
            return <String, dynamic>{};
          }
          return status(paid: paid);
        }),
        onChanged: () => changed++,
      );
      await tester.tap(key('enp-external-payment-confirm'));
      await tester.pumpAndSettle();
      expect(
        calls,
        contains(
          'POST appointments/appt-1/booking-quote/external-payment/confirm',
        ),
      );
      expect(
        find.text('Payment confirmed, the appointment is booked'),
        findsOneWidget,
      );
      expect(changed, 1);
      expect(key('enp-external-payment-card'), findsNothing);
    });

    testWidgets('Reject needs a reason of 1 to 500 characters', (tester) async {
      final calls = <String>[];
      final bodies = <Object?>[];
      await mountCard(
        tester,
        fakeDio(calls, bodies, (o) => o.method == 'POST' ? {} : status()),
      );
      await tester.tap(key('enp-external-payment-reject'));
      await tester.pumpAndSettle();
      expect(find.text('Reject proof of payment'), findsOneWidget);
      await tester.tap(key('enp-external-payment-reject-send'));
      await tester.pumpAndSettle();
      expect(find.text('Tell the client what is wrong.'), findsOneWidget);
      await tester.enterText(key('enp-external-payment-reason'), 'r' * 501);
      await tester.tap(key('enp-external-payment-reject-send'));
      await tester.pumpAndSettle();
      expect(
        find.text('Keep the reason to 500 characters or fewer.'),
        findsOneWidget,
      );
      expect(calls.where((c) => c.startsWith('POST')), isEmpty);
      await tester.enterText(
        key('enp-external-payment-reason'),
        '  Amount is short by 50  ',
      );
      await tester.tap(key('enp-external-payment-reject-send'));
      await tester.pumpAndSettle();
      final post = calls.indexWhere((c) => c.startsWith('POST'));
      expect(
        calls[post],
        'POST appointments/appt-1/booking-quote/external-payment/reject',
      );
      expect(bodies[post], {'reason': 'Amount is short by 50'});
      expect(
        find.text('The client was asked to upload a new proof of payment'),
        findsOneWidget,
      );
    });

    testWidgets('a refused action shows words, never the server text', (
      tester,
    ) async {
      await mountCard(
        tester,
        fakeDio([], [], (o) {
          if (o.method == 'GET') return status();
          throw DioException(
            requestOptions: o,
            type: DioExceptionType.badResponse,
            response: Response(
              requestOptions: o,
              statusCode: 400,
              data: {
                'message': 'The client has not submitted proof of payment yet',
              },
            ),
          );
        }),
      );
      await tester.tap(key('enp-external-payment-confirm'));
      await tester.pumpAndSettle();
      expect(find.textContaining('has not submitted proof'), findsNothing);
      expect(find.byType(SnackBar), findsOneWidget);
    });

    testWidgets('Confirm payment waits 60 s, not the shared 10 s', (
      tester,
    ) async {
      Duration? waited;
      await mountCard(
        tester,
        fakeDio([], [], (o) {
          if (o.method == 'POST') {
            waited = o.receiveTimeout;
            return <String, dynamic>{};
          }
          return status();
        }),
      );
      await tester.tap(key('enp-external-payment-confirm'));
      await tester.pumpAndSettle();
      expect(waited, const Duration(seconds: 60));
    });

    testWidgets(
      'a confirm that got no reply says to refresh, not that it failed',
      (tester) async {
        var reads = 0;
        await mountCard(
          tester,
          fakeDio([], [], (o) {
            if (o.method == 'GET') {
              reads++;
              return status();
            }
            throw DioException.receiveTimeout(
              timeout: const Duration(seconds: 60),
              requestOptions: o,
            );
          }),
        );
        await tester.tap(key('enp-external-payment-confirm'));
        await tester.pumpAndSettle();
        expect(
          find.text(
            'We could not confirm this yet. Pull to refresh before trying again.',
          ),
          findsOneWidget,
        );
        expect(find.textContaining('slow at the moment'), findsNothing);
        // The status is re-read, so a payment that did land shows as landed.
        expect(reads, 2);
      },
    );

    testWidgets('View proof opens an image in the app', (tester) async {
      final calls = <String>[];
      await mountCard(
        tester,
        fakeDio(
          calls,
          [],
          (o) => o.path.endsWith('/proof')
              ? {'url': 'https://files.example/p.png', 'mimeType': 'image/png'}
              : status(),
        ),
      );
      await tester.tap(key('enp-external-payment-view'));
      await tester.pumpAndSettle();
      expect(
        calls,
        contains(
          'GET appointments/appt-1/booking-quote/external-payment/proof',
        ),
      );
      expect(find.text('Proof of payment'), findsOneWidget);
      expect(find.byType(InteractiveViewer), findsOneWidget);
    });

    testWidgets('View proof hands a PDF to the device viewer', (tester) async {
      Uri? opened;
      await mountCard(
        tester,
        fakeDio(
          [],
          [],
          (o) => o.path.endsWith('/proof')
              ? {
                  'url': 'https://files.example/p.pdf',
                  'mimeType': 'application/pdf',
                }
              : status(),
        ),
        openLink: (uri) async {
          opened = uri;
          return true;
        },
      );
      await tester.tap(key('enp-external-payment-view'));
      await tester.pumpAndSettle();
      expect(opened.toString(), 'https://files.example/p.pdf');
    });
  });

  group('on the detail screen', () {
    Future<void> mountDetail(
      WidgetTester tester, {
      required bool review,
      required Map<String, dynamic> record,
      required List<String> calls,
    }) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final dio = fakeDio(
        calls,
        [],
        (o) => o.path.contains('booking-quote/payment') ? status() : record,
      );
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
            theme: AppTheme.light(),
            home: EnpAppointmentDetailScreen(
              id: record['id'] as String,
              review: review,
              profile: const UserProfile(
                id: 'enp-1',
                name: 'Notary One',
                email: 'enp@example.com',
                role: 'enp',
              ),
              onClaim: (_) async {},
              onQuote: (_) async {},
              onCancel: (_) async {},
              fileBuilder: (_) => const SizedBox(),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    Map<String, dynamic> record(String status, {String? quoteAppointmentId}) =>
        {
          'id': 'rec-1',
          'title': 'Affidavit',
          'status': status,
          'clientName': 'Maria',
          'enpId': 'enp-1',
          'sessionMode': 'remote',
          'createdAt': '2026-10-01T08:00:00Z',
          'files': <dynamic>[],
          'quoteAppointmentId': ?quoteAppointmentId,
        };

    testWidgets('a quoted review reads the payment of its quote appointment', (
      tester,
    ) async {
      final calls = <String>[];
      await mountDetail(
        tester,
        review: true,
        record: record('quote_sent', quoteAppointmentId: 'quote-appt'),
        calls: calls,
      );
      expect(key('enp-external-payment-card'), findsOneWidget);
      expect(
        calls,
        contains('GET appointments/quote-appt/booking-quote/payment'),
      );
    });

    testWidgets('a review with no payment appointment draws no card', (
      tester,
    ) async {
      final calls = <String>[];
      await mountDetail(
        tester,
        review: true,
        record: record('quote_sent'),
        calls: calls,
      );
      expect(key('enp-external-payment-card'), findsNothing);
      expect(calls.where((c) => c.contains('booking-quote')), isEmpty);
    });

    testWidgets('a quoted booking reads its own id', (tester) async {
      final calls = <String>[];
      await mountDetail(
        tester,
        review: false,
        record: record('quote_sent'),
        calls: calls,
      );
      expect(key('enp-external-payment-card'), findsOneWidget);
      expect(calls, contains('GET appointments/rec-1/booking-quote/payment'));
    });

    testWidgets('a booking that is not quoted reads nothing', (tester) async {
      final other = <String>[];
      await mountDetail(
        tester,
        review: false,
        record: record('confirmed'),
        calls: other,
      );
      expect(key('enp-external-payment-card'), findsNothing);
      expect(other.where((c) => c.contains('booking-quote')), isEmpty);
    });
  });
}
