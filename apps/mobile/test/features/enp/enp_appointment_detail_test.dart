import 'dart:io';
import 'dart:ui' as ui;
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:mobile/core/theme/enp_theme.dart';
import 'package:dio/dio.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_appointment_detail_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

void main() {
  setUpAll(() async {
    final font = FontLoader('Montserrat')
      ..addFont(
        rootBundle.load('assets/fonts/montserrat/Montserrat-Regular.ttf'),
      );
    await font.load();
  });
  testWidgets(
    'upload details fetch fresh data and show the web timeline and sections',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final calls = <String>[];
      final dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (o, h) {
              calls.add(o.path);
              h.resolve(
                Response(
                  requestOptions: o,
                  data: {
                    'id': 'review-1',
                    'title': 'Fresh upload',
                    'status': 'pending',
                    'clientName': 'Client One',
                    'enpId': 'enp-1',
                    'enpName': 'Notary One',
                    'createdAt': '2026-10-01T08:00:00Z',
                    'updatedAt': '2026-10-02T08:00:00Z',
                    'sessionMode': 'remote',
                    'files': [],
                  },
                ),
              );
            },
          ),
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
            theme: EnpTheme.from(ThemeData(fontFamily: 'Montserrat')),
            home: EnpAppointmentDetailScreen(
              id: 'review-1',
              review: true,
              profile: const UserProfile(
                id: 'enp-1',
                name: 'Notary One',
                email: 'enp@example.com',
                role: 'enp',
              ),
              onClaim: (_) async {},
              onQuote: (_) async {},
              onCancel: (_) async {},
              fileBuilder: (_) => const Text('File'),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(calls.single, endsWith('/document-review-requests/review-1'));
      expect(find.text('Fresh upload'), findsOneWidget);
      if (Platform.environment['ENP_DETAIL_SCREENSHOT'] == '1') {
        await tester.runAsync(() async {
          final boundary = tester.renderObject<RenderRepaintBoundary>(
            find.byType(RepaintBoundary).first,
          );
          final image = await boundary.toImage(pixelRatio: 2);
          final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
          await File(
            '/tmp/enp-appointment-details.png',
          ).writeAsBytes(bytes!.buffer.asUint8List());
          image.dispose();
        });
      }
      expect(find.text('Upload details'), findsOneWidget);
      expect(find.text('Send quote'), findsOneWidget);
      await tester.scrollUntilVisible(find.text('Timeline history'), 250);
      expect(find.text('Upload received'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets(
    'approved upload loads its appointment and polls updated meeting controls',
    (tester) async {
      var canStart = false;
      final paths = <String>[];
      final dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (o, h) {
              paths.add(o.path);
              h.resolve(
                Response(
                  requestOptions: o,
                  data: o.path.contains('document-review-requests')
                      ? {
                          'id': 'review-1',
                          'title': 'Approved upload',
                          'status': 'approved',
                          'approvedPath': 'meeting',
                          'approvedAppointmentId': 'appointment-1',
                          'enpId': 'enp-1',
                          'files': [],
                        }
                      : {
                          'id': 'appointment-1',
                          'title': 'Meeting',
                          'status': 'confirmed',
                          'sessionMode': 'remote',
                          'enpId': 'enp-1',
                          'clientName': 'Client One',
                          'enpName': 'Notary One',
                          'scheduledAt': '2026-10-04T10:00:00Z',
                          'canStart': canStart,
                          'documentsCount': 2,
                        },
                ),
              );
            },
          ),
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
            theme: EnpTheme.from(ThemeData(fontFamily: 'Montserrat')),
            home: EnpAppointmentDetailScreen(
              id: 'review-1',
              review: true,
              profile: const UserProfile(
                id: 'enp-1',
                name: 'Notary One',
                email: 'enp@example.com',
                role: 'enp',
                identityStatus: IdentityStatus.verified,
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
      expect(
        paths.any((p) => p.endsWith('/appointments/appointment-1')),
        isTrue,
      );
      expect(find.text('Scheduled'), findsOneWidget);
      expect(find.text('Prepare lobby'), findsOneWidget);
      expect(
        tester
            .widget<FilledButton>(
              find.widgetWithText(FilledButton, 'Start meeting'),
            )
            .onPressed,
        isNull,
      );
      canStart = true;
      await tester.pump(const Duration(seconds: 10));
      await tester.pumpAndSettle();
      expect(find.text('Prepare lobby'), findsNothing);
      expect(
        tester
            .widget<FilledButton>(
              find.widgetWithText(FilledButton, 'Start meeting'),
            )
            .onPressed,
        isNotNull,
      );
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets(
    'failed details offer retry instead of showing a stale list snapshot',
    (tester) async {
      var fail = true;
      final dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (o, h) {
              if (fail) {
                h.reject(DioException(requestOptions: o));
                return;
              }
              h.resolve(
                Response(
                  requestOptions: o,
                  data: {
                    'id': 'a',
                    'title': 'Loaded session',
                    'status': 'ended',
                    'documentsCount': 0,
                  },
                ),
              );
            },
          ),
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
            theme: EnpTheme.from(ThemeData(fontFamily: 'Montserrat')),
            home: EnpAppointmentDetailScreen(
              id: 'a',
              review: false,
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
      expect(find.text('Retry'), findsOneWidget);
      fail = false;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();
      expect(find.text('Loaded session'), findsOneWidget);
      await tester.scrollUntilVisible(find.text('Payment receipt'), 250);
      expect(find.text('Payment and changes'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets('unchanged live schedules cannot be saved or charged', (
    tester,
  ) async {
    final requests = <RequestOptions>[];
    final dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (o, h) {
            requests.add(o);
            h.resolve(
              Response(
                requestOptions: o,
                data: {
                  'id': 'a',
                  'title': 'Live session',
                  'status': 'in_session',
                  'enpId': 'enp-1',
                  'sessionMode': 'remote',
                  'sessionSignerSlots': [
                    {
                      'role': 'principal',
                      'scheduledAt': '2027-01-01T10:00:00Z',
                    },
                    {'role': 'enp', 'scheduledAt': '2027-01-01T10:00:00Z'},
                  ],
                },
              ),
            );
          },
        ),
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
          home: EnpAppointmentDetailScreen(
            id: 'a',
            review: false,
            profile: const UserProfile(
              id: 'enp-1',
              name: 'Notary',
              email: 'enp@example.com',
              role: 'enp',
              identityStatus: IdentityStatus.verified,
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
    // Reschedule moved into the sticky footer's ⋯ menu (p1 spec 4.2.1).
    await tester.tap(find.byKey(const Key('enp-detail-more')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Reschedule').last);
    await tester.pumpAndSettle();
    expect(
      find.text(
        'Updating schedules closes the live meeting and charges 1 Qredit.',
      ),
      findsOneWidget,
    );
    expect(
      tester
          .widget<FilledButton>(
            find.widgetWithText(FilledButton, 'Save schedules'),
          )
          .onPressed,
      isNull,
    );
    expect(requests.every((o) => o.method == 'GET'), isTrue);
    await tester.pumpWidget(const SizedBox());
  });
}
