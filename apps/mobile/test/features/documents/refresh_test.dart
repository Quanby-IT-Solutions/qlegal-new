import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';

/// `WN-183` — nothing in the app could ask for fresh data.
void main() {
  String read(String path) => File(path).readAsStringSync();

  Widget wrap(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(body: child),
  );

  group('WN183-T01 — pulling down fetches again', () {
    testWidgets('the gesture reaches the caller', (WidgetTester tester) async {
      int refreshed = 0;
      await tester.pumpWidget(
        wrap(
          DocumentListScreen(
            list: const DocumentList(
              documents: <DocumentSummary>[
                DocumentSummary(
                  id: 'd1',
                  title: 'Deed of Sale',
                  status: PlainStatus.waitingForNotary,
                ),
              ],
            ),
            onOpen: (DocumentSummary _) {},
            onGetHelp: (DocumentSummary _) {},
            onRefresh: () async => refreshed++,
          ),
        ),
      );
      await tester.pump();

      await tester.fling(
        // A `ListView` since `WN-283`: the sliver scrollable `QRefreshable` requires, and
        // the one this screen was still missing when the other four were fixed.
        find.byType(ListView),
        const Offset(0, 320),
        1000,
      );
      await tester.pumpAndSettle();

      expect(
        refreshed,
        1,
        reason:
            'WN-161 keeps the tabs alive, which removed the rebuild that happened to '
            'refetch on every tab switch; this is the deliberate replacement',
      );
    });

    testWidgets('an empty list can still be pulled', (
      WidgetTester tester,
    ) async {
      // Always-scrollable physics, or a list shorter than the viewport cannot be dragged
      // and the gesture silently does nothing — which is the state a user most wants to
      // refresh out of.
      int refreshed = 0;
      await tester.pumpWidget(
        wrap(
          DocumentListScreen(
            list: const DocumentList(documents: <DocumentSummary>[]),
            onOpen: (DocumentSummary _) {},
            onGetHelp: (DocumentSummary _) {},
            onRefresh: () async => refreshed++,
          ),
        ),
      );
      await tester.pump();

      await tester.fling(
        // A `ListView` since `WN-283`: the sliver scrollable `QRefreshable` requires, and
        // the one this screen was still missing when the other four were fixed.
        find.byType(ListView),
        const Offset(0, 320),
        1000,
      );
      await tester.pumpAndSettle();
      expect(refreshed, 1);
    });
  });

  group('WN183-T02 — every tab, and by the same means', () {
    test('all three tab screens take a refresher', () {
      for (final String path in <String>[
        'lib/features/documents/presentation/screens/document_list_screen.dart',
        'lib/features/notifications/presentation/screens/notification_centre_screen.dart',
        'lib/features/home/presentation/screens/home_dashboard.dart',
      ]) {
        final String source = read(path);
        expect(source, contains('QRefreshable('), reason: path);
        expect(
          source,
          contains('AlwaysScrollableScrollPhysics'),
          reason: '$path — a short page must still be pullable',
        );
      }
    });

    test('and each route gives it something to fetch', () {
      expect(
        read(
          'lib/features/documents/presentation/screens/document_list_route.dart',
        ),
        contains('.refresh()'),
      );
      expect(
        read(
          'lib/features/notifications/presentation/screens/notification_centre_route.dart',
        ),
        contains('invalidate(notificationCentreProvider)'),
      );
      expect(
        read('lib/features/home/presentation/screens/home_route.dart'),
        contains('invalidate(currentProfileProvider)'),
      );
    });
  });
}
