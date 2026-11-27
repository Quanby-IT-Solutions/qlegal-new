import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_appointments_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

import 'enp_appointments_test.dart' show review;

/// UI pass 1014 finding 11: "Loading estimate…" with no way out, and a tab labelled in the
/// singular beside two in the plural.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  const UserProfile enp = UserProfile(
    id: 'enp-1',
    name: 'enp test',
    email: 'enp@example.com',
    role: 'enp',
    appointmentsModuleEnabled: true,
  );

  /// [estimate] answers each estimate request; every other endpoint answers an empty or
  /// single-review body.
  Dio backend(
    List<RequestOptions> calls,
    FutureOr<Object?> Function(int attempt) estimate,
  ) => Dio()
    ..interceptors.add(
      InterceptorsWrapper(
        onRequest: (RequestOptions o, RequestInterceptorHandler h) async {
          calls.add(o);
          try {
            final Object? body;
            if (o.path.contains('review-request-estimate')) {
              final int attempt = calls
                  .where((c) => c.path.contains('review-request-estimate'))
                  .length;
              body = await estimate(attempt);
            } else if (o.path.endsWith('/document-review-requests')) {
              body = <Object?>[review()];
            } else if (o.path.endsWith('/in-person-sessions')) {
              body = <Object?>[];
            } else {
              body = <String, Object?>{
                'items': <Object?>[],
                'meta': <String, Object?>{'totalPages': 1},
                'statusCounts': <String, Object?>{'all': 0},
              };
            }
            h.resolve(
              Response<Object?>(requestOptions: o, data: body, statusCode: 200),
            );
          } on DioException catch (e) {
            h.reject(e);
          }
        },
      ),
    );

  Future<void> mount(WidgetTester tester, Dio dio, {double scale = 1}) async {
    tester.view.physicalSize = const Size(375, 667);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          enpAppointmentEventsProvider.overrideWith(
            (Ref ref) => const Stream<int>.empty(),
          ),
          enpAppointmentsClientProvider.overrideWithValue(
            EnpAppointmentsClient(dio),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          theme: AppTheme.light(),
          builder: (BuildContext ctx, Widget? child) => MediaQuery(
            data: MediaQuery.of(
              ctx,
            ).copyWith(textScaler: TextScaler.linear(scale)),
            child: child!,
          ),
          home: const EnpAppointmentsScreen(profile: enp),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 300));
  }

  Future<void> scrollToEstimate(WidgetTester tester) async {
    await tester.dragUntilVisible(
      find.text('Estimated session Qredits'),
      find.byType(ListView).first,
      const Offset(0, -200),
    );
  }

  testWidgets(
    'UIE11-T01 an estimate that never answers ends in unavailable, with a retry',
    (WidgetTester tester) async {
      final List<RequestOptions> calls = <RequestOptions>[];
      await mount(
        tester,
        backend(calls, (int attempt) {
          if (attempt == 1) return Completer<Object?>().future; // never answers
          return <String, Object?>{
            'totalTokens': 2,
            'availableTokens': 9,
            'tokenDebt': 0,
            'breakdown': <Object?>[],
          };
        }),
      );
      await scrollToEstimate(tester);
      expect(find.text('Loading estimate…'), findsOneWidget);

      await tester.pump(const Duration(seconds: 16));
      expect(find.text('Loading estimate…'), findsNothing);
      expect(find.text('Estimate unavailable. Try again.'), findsOneWidget);

      // Retry asks again and this time a value arrives.
      await tester.ensureVisible(find.text('Try again'));
      await tester.tap(find.text('Try again'));
      await tester.pump(const Duration(milliseconds: 100));
      await tester.pump(const Duration(milliseconds: 100));
      expect(find.text('Loading estimate…'), findsNothing);
      expect(find.text('Estimate unavailable. Try again.'), findsNothing);
      expect(find.text('Your balance: 9 Qredits'), findsOneWidget);
      expect(
        calls.where((c) => c.path.contains('review-request-estimate')),
        hasLength(2),
      );
    },
  );

  testWidgets(
    'UIE11-T02 a failing estimate request is unavailable, not loading',
    (WidgetTester tester) async {
      await mount(
        tester,
        backend(<RequestOptions>[], (int attempt) {
          throw DioException(
            requestOptions: RequestOptions(path: '/estimate'),
            type: DioExceptionType.connectionError,
          );
        }),
      );
      await scrollToEstimate(tester);
      await tester.pump(const Duration(milliseconds: 100));
      expect(find.text('Loading estimate…'), findsNothing);
      expect(find.text('Estimate unavailable. Try again.'), findsOneWidget);
      expect(find.text('Try again'), findsOneWidget);
    },
  );

  testWidgets(
    'UIE11-T03 an answer that is not an estimate is unavailable too',
    (WidgetTester tester) async {
      await mount(
        tester,
        backend(
          <RequestOptions>[],
          (int attempt) => <String, Object?>{'breakdown': 'not a list'},
        ),
      );
      await scrollToEstimate(tester);
      await tester.pump(const Duration(milliseconds: 100));
      expect(find.text('Estimate unavailable. Try again.'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('UIE11-T04 the three tabs read as plurals and fit at 200%', (
    WidgetTester tester,
  ) async {
    await mount(
      tester,
      backend(
        <RequestOptions>[],
        (int attempt) => <String, Object?>{
          'totalTokens': 1,
          'availableTokens': 3,
          'tokenDebt': 0,
          'breakdown': <Object?>[],
        },
      ),
      scale: 2,
    );
    await tester.dragUntilVisible(
      _tabText('In-person sessions'),
      find.byType(ListView).first,
      const Offset(0, -200),
    );
    // The drag can bring a review card into view, which asks for its Qredits estimate;
    // a short pump lets that answer land before the test ends (MQA-10's word-safe heading
    // made the page shorter at 200%, so a card now comes into view here).
    await tester.pump(const Duration(milliseconds: 300));
    expect(_tabText('Sessions'), findsOneWidget);
    expect(_tabText('Document reviews'), findsOneWidget);
    expect(_tabText('In-person sessions'), findsOneWidget);
    expect(find.text('In-Person Session'), findsNothing);
    expect(tester.takeException(), isNull);
  });
}

/// A tab label as the user reads it. The tabs use `QWordSafeText`, which at large text
/// puts an invisible word joiner (U+2060) after a hyphen so "In-person" cannot break at
/// it; this matches the visible words either way.
Finder _tabText(String label) => find.byWidgetPredicate(
  (Widget w) => w is Text && w.data?.replaceAll('\u2060', '') == label,
);
