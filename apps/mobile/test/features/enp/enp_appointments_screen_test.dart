import 'dart:io';
import 'dart:async';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'dart:ui' as ui;
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_appointments_screen.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'enp_appointments_test.dart' show review;
import '../../support/consultation_acknowledgment.dart';
import '../../support/enp_quote_confirmations.dart';

const enp = UserProfile(
  id: 'enp-1',
  name: 'Test ENP',
  email: 'test@example.com',
  role: 'enp',
  appointmentsModuleEnabled: true,
);
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    final font = FontLoader('Inter')
      ..addFont(rootBundle.load('assets/fonts/inter/Inter.ttf'));
    await font.load();
    final icons = FontLoader('MaterialIcons')
      ..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'));
    await icons.load();
  });
  Future<void> mount(
    WidgetTester tester,
    Dio dio, {
    UserProfile profile = enp,
    Stream<int> events = const Stream.empty(),
  }) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          enpAppointmentEventsProvider.overrideWith((ref) => events),
          enpAppointmentsClientProvider.overrideWithValue(
            EnpAppointmentsClient(dio),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          theme: AppTheme.light(),
          home: RepaintBoundary(
            key: const Key('preview'),
            child: EnpAppointmentsScreen(profile: profile),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Dio backend(
    List<RequestOptions> calls, {
    bool fail = false,
    int balance = 3,
  }) {
    final dio = Dio();
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (o, h) {
          calls.add(o);
          if (fail) {
            h.reject(
              DioException(
                requestOptions: o,
                type: DioExceptionType.connectionError,
              ),
            );
            return;
          }
          final Object body;
          if (o.path.contains('review-request-estimate')) {
            body = {
              'totalTokens': 1,
              'availableTokens': balance,
              'tokenDebt': 0,
              'breakdown': [
                {'label': '1 × 30 min × 1 Qredit', 'tokens': 1},
              ],
            };
          } else if (o.path.endsWith('/claim')) {
            body = review({
              'status': 'pending',
              'enpId': 'enp-1',
              'appointmentPurpose': 'consultation',
            });
          } else if (o.path.endsWith('/review-1')) {
            body = review({'appointmentPurpose': 'consultation'});
          } else if (o.path.endsWith('/document-review-requests')) {
            body = [
              review({
                'title': 'Affidavit of Loss',
                'appointmentPurpose': 'consultation',
                'legalSpecializations': <String>[
                  'Criminal Law',
                  'Maritime law',
                ],
              }),
            ];
          } else if (o.path.endsWith('/in-person-sessions')) {
            body = [];
          } else {
            body = {
              'items': [],
              'meta': {'totalPages': 1},
              'statusCounts': {'all': 0},
            };
          }
          h.resolve(Response(requestOptions: o, data: body, statusCode: 200));
        },
      ),
    );
    return dio;
  }

  testWidgets(
    'ENP loads reviews by default, renders Qredits and switches sessions',
    (tester) async {
      final calls = <RequestOptions>[];
      await mount(tester, backend(calls));
      expect(find.text('Affidavit of Loss'), findsOneWidget);
      expect(find.text('Your balance: 3 Qredits'), findsOneWidget);
      expect(tester.takeException(), isNull);
      final boundary = tester.widget<RepaintBoundary>(
        find.byKey(const Key('preview')),
      );
      expect(boundary, isNotNull);
      final render = tester.renderObject<RenderRepaintBoundary>(
        find.byKey(const Key('preview')),
      );
      await tester.runAsync(() async {
        final image = await render.toImage();
        final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
        await File(
          '/tmp/qlegal-enp-appointments-preview.png',
        ).writeAsBytes(bytes!.buffer.asUint8List());
        image.dispose();
      });
      await tester.tap(find.text('Sessions'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('No sessions found'),
        150,
        scrollable: find.byType(Scrollable).last,
      );
      expect(find.text('No sessions found'), findsOneWidget);
      expect(calls.last.queryParameters['excludeInPersonQuicksign'], isTrue);
    },
  );
  testWidgets('CON-LF-1: a consultation card names the fields of law', (
    tester,
  ) async {
    await mount(tester, backend(<RequestOptions>[]));
    expect(
      find.text('Fields of law: Criminal Law, Maritime law'),
      findsOneWidget,
    );
  });

  testWidgets('web status sheet filters reviews and session requests', (
    tester,
  ) async {
    final calls = <RequestOptions>[];
    await mount(tester, backend(calls));
    // Filters live in one sheet behind the search bar's filter button (p1 spec 4.2).
    expect(find.byType(ChoiceChip), findsNothing);
    await tester.tap(find.byKey(const Key('q-filter-button')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Approved').last);
    await tester.tap(find.byKey(const Key('q-filter-apply')));
    await tester.pumpAndSettle();
    expect(find.text('No document reviews found'), findsOneWidget);
    await tester.tap(find.byKey(const Key('q-filter-button')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Yesterday').last);
    await tester.tap(find.text('Yesterday').last);
    await tester.tap(find.byKey(const Key('q-filter-apply')));
    await tester.pumpAndSettle();
    expect(find.text('Yesterday'), findsOneWidget);
    await tester.tap(find.text('Sessions'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('q-filter-button')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Confirmed').last);
    await tester.tap(find.byKey(const Key('q-filter-apply')));
    await tester.pumpAndSettle();
    expect(calls.last.queryParameters['status'], 'confirmed');
    expect(tester.takeException(), isNull);
  });

  testWidgets('non ENP and disabled module never fetch appointment data', (
    tester,
  ) async {
    final calls = <RequestOptions>[];
    await mount(
      tester,
      backend(calls),
      profile: const UserProfile(
        id: 'c',
        name: 'Client',
        email: 'c@example.com',
      ),
    );
    expect(calls, isEmpty);
    expect(
      find.text('Appointments are available to ENP accounts.'),
      findsOneWidget,
    );
  });
  testWidgets('disabled appointments module blocks ENP reads', (tester) async {
    final calls = <RequestOptions>[];
    await mount(
      tester,
      backend(calls),
      profile: const UserProfile(
        id: 'e',
        name: 'ENP',
        email: 'e@example.com',
        role: 'enp',
      ),
    );
    expect(calls, isEmpty);
    expect(
      find.text('Appointments are temporarily paused on this platform.'),
      findsOneWidget,
    );
  });
  testWidgets('insufficient Qredits prevent claiming a live upload', (
    tester,
  ) async {
    final calls = <RequestOptions>[];
    await mount(tester, backend(calls, balance: 0));
    await tester.ensureVisible(find.text('Approve'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Approve'));
    await tester.pumpAndSettle();
    expect(calls.where((r) => r.path.endsWith('/claim')), isEmpty);
    expect(
      find.text('You need more Qredits before approving this upload.'),
      findsOneWidget,
    );
  });
  testWidgets('network failures have retry and do not masquerade as empty', (
    tester,
  ) async {
    await mount(tester, backend([], fail: true));
    expect(find.text('Try again'), findsOneWidget);
    expect(find.text('No document reviews found'), findsNothing);
  });
  testWidgets(
    'approve claims the upload and opens a quote, without sending it',
    (tester) async {
      final calls = <RequestOptions>[];
      await mount(tester, backend(calls));
      await tester.scrollUntilVisible(
        find.text('Approve'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(find.text('Approve'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Approve'));
      await tester.pumpAndSettle();
      expect(find.text('Send quote to client'), findsOneWidget);
      expect(calls.where((o) => o.path.endsWith('/claim')).length, 1);
      expect(calls.where((o) => o.path.endsWith('/send-quote')), isEmpty);
    },
  );
  testWidgets('consultation quote validates fee before submitting', (
    tester,
  ) async {
    Map<String, dynamic>? body;
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        home: EnpQuoteSheet(
          record: EnpRecord(
            review({'appointmentPurpose': 'consultation', 'status': 'pending'}),
          ),
          onSend: (value) async {
            body = value;
          },
        ),
      ),
    );
    await tickQuoteConfirmations(tester);
    await tickConsultationAcknowledgment(tester);
    await tester.scrollUntilVisible(
      find.text('Send quote to client').hitTestable(),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Send quote to client').hitTestable());
    await tester.pumpAndSettle();
    expect(body, isNull);
    expect(find.text('Enter a whole peso amount, 0 or more'), findsOneWidget);
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Consultation fee (PHP)'),
      '500',
    );
    await tester.scrollUntilVisible(
      find.text('Send quote to client').hitTestable(),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Send quote to client').hitTestable());
    await tester.pumpAndSettle();
    expect(body?['consultationFeePhp'], 500);
    expect(body?['lineItems'], isEmpty);
  });
  testWidgets(
    'phone width and large text keep tabs reachable without overflow',
    (tester) async {
      await mount(tester, backend([]));
      tester.view.physicalSize = const Size(320, 700);
      tester.platformDispatcher.textScaleFactorTestValue = 1.5;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(_tabText('In-person sessions'), findsOneWidget);
      await tester.tap(_tabText('In-person sessions'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('No sessions found'),
        150,
        scrollable: find.byType(Scrollable).last,
      );
      expect(find.text('No sessions found'), findsOneWidget);
    },
  );

  testWidgets('session confirmation and cancellation reach the API and refresh', (
    tester,
  ) async {
    final calls = <RequestOptions>[];
    var status = 'pending';
    final dio = Dio();
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (o, h) {
          calls.add(o);
          Object body = <Object>[];
          if (o.path.endsWith('/status')) {
            status = 'confirmed';
            body = {'id': 'session-1', 'status': status};
          } else if (o.path.endsWith('/cancel')) {
            status = 'cancelled';
            body = {'id': 'session-1', 'status': status};
          } else if (o.path.endsWith('/appointments')) {
            body = {
              'items': [
                {
                  'id': 'session-1',
                  'title': 'Consultation session',
                  'status': status,
                  'appointmentPurpose': 'consultation',
                  'sessionMode': 'remote',
                  'clientName': 'Client',
                  'scheduledAt': '2026-10-02T02:00:00Z',
                  'durationMinutes': 30,
                  'documentsCount': 0,
                },
              ],
              'meta': {'totalPages': 1},
              'statusCounts': {'all': 1},
            };
          }
          h.resolve(Response(requestOptions: o, data: body, statusCode: 200));
        },
      ),
    );
    await mount(
      tester,
      dio,
      profile: UserProfile.fromJson({
        'id': 'enp-1',
        'name': 'ENP',
        'role': 'enp',
        'identityStatus': 'verified',
        'appointmentsModuleEnabled': true,
      })!,
    );
    expect(find.byTooltip('Notifications'), findsNothing);
    await tester.tap(find.text('Sessions'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Confirm'),
      120,
      scrollable: find.byType(Scrollable).first,
    );
    // The rows are taller now the compact ENP density is gone: bring it on screen.
    await tester.ensureVisible(find.text('Confirm'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Confirm'));
    await tester.pumpAndSettle();
    expect(calls.where((o) => o.method == 'PUT'), isEmpty);
    await tester.tap(find.widgetWithText(FilledButton, 'Confirm').last);
    await tester.pumpAndSettle();
    expect(calls.singleWhere((o) => o.path.endsWith('/status')).data, {
      'status': 'confirmed',
    });
    expect(find.text('Confirmed'), findsOneWidget);
    // The confirmation snack bar sits over the lower rows; let it go before tapping.
    await tester.pump(const Duration(seconds: 6));
    await tester.pumpAndSettle();
    // Cancel now sits in the row's ⋯ menu.
    await tester.ensureVisible(find.byKey(const Key('enp-row-more-session-1')));
    await tester.tap(find.byKey(const Key('enp-row-more-session-1')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancel').last);
    await tester.pumpAndSettle();
    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Schedule conflict').last);
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Cancel appointment'));
    await tester.pumpAndSettle();
    expect(calls.singleWhere((o) => o.path.endsWith('/cancel')).data, {
      'reason': 'Schedule conflict',
      'reasonCode': 'schedule_conflict',
    });
    expect(find.text('Cancelled'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'new client uploads appear on server events and polling without manual refresh',
    (tester) async {
      final updates = StreamController<int>.broadcast();
      addTearDown(updates.close);
      var uploaded = false;
      var reads = 0;
      final dio = Dio();
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (o, h) {
            if (o.path.endsWith('/document-review-requests')) {
              reads++;
              h.resolve(
                Response(
                  requestOptions: o,
                  data: uploaded
                      ? [
                          review({'title': 'Live client upload'}),
                        ]
                      : [],
                  statusCode: 200,
                ),
              );
            } else {
              h.resolve(
                Response(
                  requestOptions: o,
                  data: {
                    'totalTokens': 1,
                    'availableTokens': 3,
                    'tokenDebt': 0,
                    'breakdown': [],
                  },
                  statusCode: 200,
                ),
              );
            }
          },
        ),
      );
      await mount(tester, dio, events: updates.stream);
      expect(find.text('Live client upload'), findsNothing);
      uploaded = true;
      updates.add(1);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('Live client upload'),
        100,
        scrollable: find
            .byWidgetPredicate(
              (w) => w is Scrollable && w.axisDirection == AxisDirection.down,
            )
            .first,
      );
      expect(find.text('Live client upload'), findsOneWidget);
      expect(reads, 2);
      final beforePoll = reads;
      await tester.pump(const Duration(seconds: 20));
      await tester.pumpAndSettle();
      expect(reads, greaterThan(beforePoll));
      // The search field's EditableText listens to the lifecycle and asserts legal
      // transitions, so go through inactive / hidden as the OS does.
      for (final state in const [
        AppLifecycleState.inactive,
        AppLifecycleState.hidden,
        AppLifecycleState.paused,
      ]) {
        tester.binding.handleAppLifecycleStateChanged(state);
      }
      final beforePause = reads;
      await tester.pump(const Duration(seconds: 40));
      expect(reads, beforePause);
      for (final state in const [
        AppLifecycleState.hidden,
        AppLifecycleState.inactive,
        AppLifecycleState.resumed,
      ]) {
        tester.binding.handleAppLifecycleStateChanged(state);
      }
      await tester.pumpAndSettle();
      expect(reads, greaterThan(beforePause));
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump(const Duration(seconds: 40));
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('CON13-T05: a commission-blocked lawyer is told consultations '
      'are still open to them, and can approve one from the list', (
    tester,
  ) async {
    final calls = <RequestOptions>[];
    await mount(
      tester,
      backend(calls),
      profile: const UserProfile(
        id: 'enp-1',
        name: 'Atty. Lawyer',
        email: 'lawyer@example.com',
        role: 'enp',
        appointmentsModuleEnabled: true,
        commissionBlocked: true,
        accountRoleBadge: 'lawyer',
        identityStatus: IdentityStatus.verified,
      ),
    );
    expect(
      find.text(
        'Your commission is not active. Notarial actions are unavailable. '
        'You can still take consultations.',
      ),
      findsOneWidget,
    );
    final approve = find.widgetWithText(FilledButton, 'Approve');
    await tester.ensureVisible(approve);
    expect(tester.widget<FilledButton>(approve).onPressed, isNotNull);
  });
}

/// A tab label as the user reads it. The tabs use `QWordSafeText`, which at large text
/// puts an invisible word joiner (U+2060) after a hyphen so "In-person" cannot break at
/// it; this matches the visible words either way.
Finder _tabText(String label) => find.byWidgetPredicate(
  (Widget w) => w is Text && w.data?.replaceAll('\u2060', '') == label,
);
