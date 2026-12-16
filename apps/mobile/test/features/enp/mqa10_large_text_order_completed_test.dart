// MQA-10 (PAL-185), iOS walk 2026-11-03:
// - at 200% text the "Sessions" tab was shrunk beside the two longer tabs;
// - the Qredits "Q" outgrew its 48 dp circle and was clipped;
// - the Sessions tab listed the oldest session first;
// - a sealed review read "Approved" on its card while its detail read "Completed".
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/enp/presentation/enp_appointments_screen.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/presentation/daily/daily_strings.dart';
import 'package:mobile/features/enp/presentation/enp_dashboard_charts.dart';
import 'package:mobile/features/enp/presentation/enp_dashboard_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);
  TestWidgetsFlutterBinding.ensureInitialized();

  const UserProfile enp = UserProfile(
    id: 'enp-1',
    name: 'enp test',
    email: 'enp@example.com',
    role: 'enp',
    appointmentsModuleEnabled: true,
  );

  Map<String, Object?> session(String id, String scheduledAt) =>
      <String, Object?>{
        'id': id,
        'clientName': 'Client $id',
        'status': 'confirmed',
        'scheduledAt': scheduledAt,
        'createdAt': '2026-10-01T00:00:00Z',
        'sessionMode': 'remote',
        'notarizationType': 'acknowledgment',
      };

  /// A backend that answers the lists, and records the Sessions query it was sent.
  Dio backend({
    List<Object?> sessions = const <Object?>[],
    List<Object?> reviews = const <Object?>[],
    List<Map<String, dynamic>>? sessionQueries,
  }) => Dio()
    ..interceptors.add(
      InterceptorsWrapper(
        onRequest: (RequestOptions o, RequestInterceptorHandler h) {
          if (o.path.endsWith('/appointments')) {
            sessionQueries?.add(o.queryParameters);
          }
          h.resolve(
            Response<Object?>(
              requestOptions: o,
              statusCode: 200,
              data: o.path.endsWith('/in-person-sessions')
                  ? <Object?>[]
                  : o.path.endsWith('/document-review-requests')
                  ? reviews
                  : <String, Object?>{
                      'items': sessions,
                      'meta': <String, Object?>{'totalPages': 1},
                      'statusCounts': <String, Object?>{'all': sessions.length},
                    },
            ),
          );
        },
      ),
    );

  Future<void> pumpAppointments(
    WidgetTester tester,
    Dio dio, {
    double textScale = 1,
  }) async {
    tester.view.physicalSize = const Size(375, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      ProviderScope(
        overrides: <Override>[
          enpAppointmentEventsProvider.overrideWith(
            (Ref ref) => const Stream<int>.empty(),
          ),
          enpAppointmentsClientProvider.overrideWithValue(
            EnpAppointmentsClient(dio),
          ),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          builder: (BuildContext context, Widget? child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: TextScaler.linear(textScale)),
            child: child!,
          ),
          home: const EnpAppointmentsScreen(profile: enp),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  // Above 130% text QWordSafeText joins a hyphen to the next word ("In-\u2060person"),
  // so the label is matched from its last word on.
  Finder tabLabel(String label) => find.descendant(
    of: find.byType(TextButton),
    matching: find.textContaining(label.split('-').last),
  );

  group('Appointments tabs at large text', () {
    testWidgets('at 200% the three tabs stack, each label at full size', (
      WidgetTester tester,
    ) async {
      await pumpAppointments(tester, backend(), textScale: 2);
      final AppL10n l10n = await AppL10n.delegate.load(const Locale('en'));
      final List<Finder> tabs = <Finder>[
        tabLabel(l10n.enpApptsSessions),
        tabLabel(l10n.enpApptsDocumentReviews),
        tabLabel(l10n.enpApptsInPersonSession),
      ];
      final List<double> tops = <double>[
        for (final Finder t in tabs) tester.getTopLeft(t).dy,
      ];
      expect(tops[0] < tops[1] && tops[1] < tops[2], isTrue);
      // Every label at the reader's size: the old row shrank "Sessions" to fit its
      // narrow segment, so its paragraph was laid out at a smaller scale.
      final Set<double> scales = <double>{
        for (final Finder t in tabs)
          tester.renderObject<RenderParagraph>(t).textScaler.scale(12),
      };
      expect(scales, <double>{24});
      expect(tester.takeException(), isNull);
    });

    testWidgets('at normal text the three tabs keep one row', (
      WidgetTester tester,
    ) async {
      await pumpAppointments(tester, backend());
      final AppL10n l10n = await AppL10n.delegate.load(const Locale('en'));
      expect(
        tester.getTopLeft(tabLabel(l10n.enpApptsSessions)).dy,
        moreOrLessEquals(
          tester.getTopLeft(tabLabel(l10n.enpApptsInPersonSession)).dy,
          epsilon: 40,
        ),
      );
      expect(
        tester.getTopLeft(tabLabel(l10n.enpApptsSessions)).dx <
            tester.getTopLeft(tabLabel(l10n.enpApptsInPersonSession)).dx,
        isTrue,
      );
    });
  });

  group('Sessions order', () {
    testWidgets('the latest schedule is listed first and the server is asked '
        'for newest first', (WidgetTester tester) async {
      final List<Map<String, dynamic>> queries = <Map<String, dynamic>>[];
      await pumpAppointments(
        tester,
        backend(
          // The order the server sent before: oldest schedule first.
          sessions: <Object?>[
            session('Old', '2026-10-01T08:00:00Z'),
            session('Mid', '2026-10-15T08:00:00Z'),
            session('New', '2026-11-03T08:00:00Z'),
          ],
          sessionQueries: queries,
        ),
      );
      final AppL10n l10n = await AppL10n.delegate.load(const Locale('en'));
      await tester.tap(tabLabel(l10n.enpApptsSessions));
      await tester.pumpAndSettle();
      final double newTop = tester
          .getTopLeft(find.textContaining('Client New').first)
          .dy;
      final double midTop = tester
          .getTopLeft(find.textContaining('Client Mid').first)
          .dy;
      final double oldTop = tester
          .getTopLeft(find.textContaining('Client Old').first)
          .dy;
      expect(newTop < midTop && midTop < oldTop, isTrue);
      expect(queries.last['order'], 'newest');
    });

    test('a tie on the schedule puts the later booking first', () {
      final List<EnpRecord> rows = sessionsNewestFirst(<EnpRecord>[
        EnpRecord(<String, dynamic>{
          'id': 'a',
          'scheduledAt': '2026-11-03T08:00:00Z',
          'createdAt': '2026-10-01T00:00:00Z',
        }),
        EnpRecord(<String, dynamic>{
          'id': 'b',
          'scheduledAt': '2026-11-03T08:00:00Z',
          'createdAt': '2026-10-02T00:00:00Z',
        }),
      ]);
      expect(rows.map((EnpRecord r) => r.id), <String>['b', 'a']);
    });
  });

  group('Document review card status', () {
    Map<String, Object?> review(String id, {required bool sealed}) =>
        <String, Object?>{
          'id': id,
          'title': 'Review $id',
          'clientId': 'client-1',
          'clientName': 'Client $id',
          'enpId': 'enp-1',
          'status': 'approved',
          'approvedPath': 'meeting',
          'approvedAppointmentId': 'appt-$id',
          'notarizationComplete': sealed,
          'sessionMode': 'remote',
          'createdAt': '2026-11-03T08:00:00Z',
        };

    testWidgets('a sealed review reads Completed, an unsealed one Approved', (
      WidgetTester tester,
    ) async {
      await pumpAppointments(
        tester,
        backend(
          reviews: <Object?>[
            review('Sealed', sealed: true),
            review('Open', sealed: false),
          ],
        ),
      );
      final AppL10n l10n = await AppL10n.delegate.load(const Locale('en'));
      await tester.tap(tabLabel(l10n.enpApptsDocumentReviews));
      await tester.pumpAndSettle();

      // The card is the grey rounded Material around the title (p1 spec 4.2).
      Finder chipIn(String title, String label) => find.descendant(
        of: find
            .ancestor(
              of: find.text(title),
              matching: find.byWidgetPredicate(
                (Widget w) =>
                    w is Material && w.borderRadius == AppRadius.cardAll,
              ),
            )
            .first,
        matching: find.text(label),
      );
      expect(chipIn('Review Sealed', l10n.enpDetailCompleted), findsOneWidget);
      expect(chipIn('Review Sealed', 'Approved'), findsNothing);
      expect(chipIn('Review Open', 'Approved'), findsOneWidget);
      // The sealed card opens the notarized document, and says so.
      expect(
        chipIn('Review Sealed', l10n.enpApptsViewNotarizedDocument),
        findsOneWidget,
      );
      expect(chipIn('Review Sealed', l10n.enpApptsOpenSession), findsNothing);
      expect(chipIn('Review Open', l10n.enpApptsOpenSession), findsOneWidget);
    });
  });

  testWidgets('at 200% the Qredits KPI cell lays out without overflow', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(375, 3000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final DashboardData data = DashboardData(
      <String, dynamic>{'id': 'enp-1', 'role': 'enp', 'name': 'enp test'},
      <String, Object?>{
        'tokens': <String, Object?>{'availableTokens': 3},
        'maintenance': <Object?>[],
        'appointments': <String, Object?>{
          'items': <Object?>[],
          'statusCounts': <String, Object?>{},
        },
      },
      <String, String>{},
    );
    await tester.pumpWidget(
      ProviderScope(
        overrides: <Override>[
          enpDashboardProvider.overrideWith((Ref ref) async => data),
        ],
        child: MaterialApp.router(
          routerConfig: GoRouter(
            routes: <RouteBase>[
              GoRoute(
                path: '/',
                builder: (_, _) => const EnpDashboardScreen(profile: enp),
              ),
            ],
          ),
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          theme: AppTheme.light(),
          builder: (BuildContext context, Widget? child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: const TextScaler.linear(2)),
            child: child!,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    // The Qredits KPI cell (p1 spec 4.1) carries the balance as a number, not a symbol
    // in a circle: at 200% it must lay out without overflow and still read.
    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('enp-home-kpi')), findsOneWidget);
    expect(find.text(DailyStrings.kpiQredits(l10n)), findsWidgets);
  });

  group('Dashboard charts at 200%', () {
    /// How many lines [label] was laid out on.
    int linesOf(WidgetTester tester, String label) {
      final RenderParagraph p = tester.renderObject<RenderParagraph>(
        find.text(label),
      );
      return p
          .getBoxesForSelection(
            TextSelection(baseOffset: 0, extentOffset: label.length),
          )
          .map((TextBox b) => b.top.round())
          .toSet()
          .length;
    }

    Future<void> pumpChart(WidgetTester tester, Widget chart) async {
      tester.view.physicalSize = const Size(375, 1400);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          builder: (BuildContext context, Widget? child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: const TextScaler.linear(2)),
            child: child!,
          ),
          // The card's padding on a 375 dp phone leaves about 280 dp for the chart.
          home: Scaffold(
            body: Center(child: SizedBox(width: 280, child: chart)),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('the document type legend keeps "Acknowledgment" whole', (
      WidgetTester tester,
    ) async {
      await pumpChart(
        tester,
        const DashboardDonut(
          items: <Map<String, dynamic>>[
            <String, dynamic>{'label': 'Acknowledgment', 'value': 32},
          ],
          total: 32,
        ),
      );
      expect(linesOf(tester, 'Acknowledgment'), 1);
      // Laid out at a readable size, not squeezed to nothing beside its share.
      expect(
        tester.getSize(find.text('Acknowledgment')).height,
        greaterThan(12),
      );
      expect(tester.takeException(), isNull);
    });

    testWidgets('the monthly bars keep each month whole', (
      WidgetTester tester,
    ) async {
      await pumpChart(
        tester,
        DashboardBars(
          values: <({DateTime month, num amount})>[
            for (var m = 6; m <= 11; m++)
              (month: DateTime(2026, m), amount: m * 100),
          ],
        ),
      );
      for (final String month in <String>[
        'Jun',
        'Jul',
        'Aug',
        'Sep',
        'Oct',
        'Nov',
      ]) {
        expect(linesOf(tester, month), 1, reason: month);
      }
      // One size for all six (the test font cannot show the old drift: every month is
      // three equal glyphs here; the device check covers it).
      expect(<double?>{
        for (final String m in <String>[
          'Jun',
          'Jul',
          'Aug',
          'Sep',
          'Oct',
          'Nov',
        ])
          tester
              .renderObject<RenderParagraph>(find.text(m))
              .text
              .style
              ?.fontSize,
      }, hasLength(1));
      // Neighbouring months keep a visible gap, not the 1 px a fitted word leaves.
      expect(
        tester.getTopLeft(find.text('Sep')).dx -
            tester.getTopRight(find.text('Aug')).dx,
        greaterThanOrEqualTo(4),
      );
    });
  });
}
