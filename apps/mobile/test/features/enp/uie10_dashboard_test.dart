import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/enp/presentation/enp_dashboard_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

/// UI pass 1014 finding 10: the Document type overview listed request titles, and the
/// Upcoming sessions card kept a fixed 360 px under a single row.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  final Map<String, dynamic> profile = <String, dynamic>{
    'id': 'enp-1',
    'role': 'enp',
    'name': 'enp test',
  };

  DashboardData dataWith(List<Map<String, dynamic>> items) => DashboardData(
    profile,
    <String, Object?>{
      'tokens': <String, Object?>{'availableTokens': 3},
      'maintenance': <Object?>[],
      'appointments': <String, Object?>{
        'items': items,
        'statusCounts': <String, Object?>{'all': items.length},
        // What the server sent: slices named after request titles. Never drawn.
        'documentTypeOverview': <String, Object?>{
          'total': 2,
          'items': <Object?>[
            <String, Object?>{
              'key': 't',
              'label': 'IEN test 20261014-082646',
              'value': 2,
            },
          ],
        },
      },
    },
    <String, String>{},
  );

  Map<String, dynamic> appt(String id, Map<String, dynamic> extra) =>
      <String, dynamic>{
        'id': id,
        'title': 'IEN test 2026101$id',
        'status': 'pending',
        ...extra,
      };

  group('UIE10-T01 documentTypeCounts groups by type, never by title', () {
    test('files name the instrument, one per file', () {
      final DashboardData d = dataWith(<Map<String, dynamic>>[
        appt('1', <String, dynamic>{
          'files': <Object?>[
            <String, Object?>{'documentType': 'Affidavit'},
            <String, Object?>{'documentType': 'Affidavit'},
            <String, Object?>{'documentType': 'Deed of Sale'},
          ],
        }),
        appt('2', <String, dynamic>{
          'files': <Object?>[
            <String, Object?>{'documentType': ' Affidavit '},
          ],
        }),
      ]);
      expect(d.documentTypeCounts(), <({String key, int value})>[
        (key: 'Affidavit', value: 3),
        (key: 'Deed of Sale', value: 1),
      ]);
    });

    test(
      'falls back to documentType, notarizationType, consultation, then Other',
      () {
        final DashboardData d = dataWith(<Map<String, dynamic>>[
          appt('1', <String, dynamic>{
            'documentType': 'Special Power of Attorney',
          }),
          appt('2', <String, dynamic>{'notarizationType': 'acknowledgment'}),
          appt('3', <String, dynamic>{'appointmentPurpose': 'consultation'}),
          appt('4', <String, dynamic>{}),
          appt('5', <String, dynamic>{
            'status': 'cancelled',
            'documentType': 'Ignored',
          }),
        ]);
        final Map<String, int> got = <String, int>{
          for (final ({String key, int value}) c in d.documentTypeCounts())
            c.key: c.value,
        };
        expect(got, <String, int>{
          'Special Power of Attorney': 1,
          'acknowledgment': 1,
          'consultation': 1,
          '': 1,
        });
        expect(d.documentTypeCounts().last.key, '', reason: 'Other is last');
      },
    );

    test('request titles are never a label', () {
      final DashboardData d = dataWith(<Map<String, dynamic>>[
        appt('1', <String, dynamic>{}),
        appt('2', <String, dynamic>{}),
      ]);
      expect(d.documentTypeCounts(), <({String key, int value})>[
        (key: '', value: 2),
      ]);
    });

    test('a long tail folds into Other', () {
      final DashboardData d = dataWith(<Map<String, dynamic>>[
        for (int i = 0; i < 9; i++)
          appt('$i', <String, dynamic>{'documentType': 'Type $i'}),
      ]);
      final List<({String key, int value})> c = d.documentTypeCounts();
      expect(c, hasLength(6));
      expect(c.last, (key: '', value: 4));
    });
  });

  Future<void> mount(WidgetTester tester, DashboardData data) async {
    tester.view.physicalSize = const Size(375, 667);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [enpDashboardProvider.overrideWith((Ref ref) async => data)],
        child: MaterialApp(
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          theme: AppTheme.light(),
          home: const EnpDashboardScreen(
            profile: UserProfile(
              id: 'enp-1',
              name: 'enp test',
              email: 'e@x.ph',
              role: 'enp',
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets(
    'UIE10-T02 the donut legend shows types and Other, not request titles',
    (WidgetTester tester) async {
      await mount(
        tester,
        dataWith(<Map<String, dynamic>>[
          appt('1', <String, dynamic>{'notarizationType': 'acknowledgment'}),
          appt('2', <String, dynamic>{}),
        ]),
      );
      final Finder legend = find.text('Acknowledgment');
      await tester.scrollUntilVisible(
        legend,
        300,
        scrollable: find.byType(Scrollable).first,
      );
      expect(legend, findsOneWidget);
      expect(find.text('Other'), findsOneWidget);
      expect(find.textContaining('IEN test'), findsNothing);
    },
  );

  testWidgets('UIE10-T03 Upcoming sessions is as tall as its content', (
    WidgetTester tester,
  ) async {
    final String when = DateTime.now()
        .add(const Duration(days: 1))
        .toUtc()
        .toIso8601String();
    await mount(
      tester,
      dataWith(<Map<String, dynamic>>[
        appt('1', <String, dynamic>{
          'status': 'confirmed',
          'clientName': 'Client Testing',
          'notarizationType': 'acknowledgment',
          'scheduledAt': when,
        }),
      ]),
    );
    final Finder row = find.text('Client Testing');
    await tester.scrollUntilVisible(
      row,
      300,
      scrollable: find.byType(Scrollable).first,
    );
    // The tile is the Material ancestor that carries the card border.
    final Finder card = find
        .ancestor(of: row, matching: find.byType(Container))
        .last;
    final double height = tester.getSize(card).height;
    expect(
      height,
      lessThan(250),
      reason: 'a single row no longer reserves 360 px',
    );
  });

  testWidgets('UIE10-T04 no upcoming sessions shows the empty state', (
    WidgetTester tester,
  ) async {
    await mount(tester, dataWith(<Map<String, dynamic>>[]));
    final String empty = tester
        .element(find.byType(EnpDashboardScreen))
        .l10n
        .enpDashNoUpcomingSessions;
    await tester.scrollUntilVisible(
      find.text(empty),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text(empty), findsOneWidget);
  });
}
