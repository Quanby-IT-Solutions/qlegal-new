import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/presentation/screens/home_dashboard.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';
import 'package:mobile/features/request/domain/marketplace_offer.dart';
import 'package:mobile/features/request/presentation/screens/offers_screen.dart';
import 'package:mobile/shared/widgets/q_refreshable.dart';

/// Regression coverage for the iOS pull-to-refresh jitter fixed alongside this file
/// (`fix(mobile): pull-to-refresh no longer snaps back mid-drag on iOS`).
///
/// **The mechanism, proved on a physical iPhone 16 Plus.** On iOS the pull is a
/// `BouncingScrollPhysics` overscroll — a negative `ScrollPosition.pixels`.
/// `_RenderSingleChildViewport.performLayout` clamps any out-of-range offset back into
/// `[minScrollExtent, maxScrollExtent]` on *every* relayout, with no scroll notification,
/// so a `SingleChildScrollView` snaps a mid-drag overscroll to 0 the instant its content
/// relayouts — and the next raw finger delta reapplies on top of that, which reads as
/// violent jitter. `RenderViewport` (what a sliver-based `ListView`/`CustomScrollView` is
/// built from) does not do this: its own relayout `correction` is about slivers reporting
/// `geometry.scrollOffsetCorrection`, not about forcing pixels back into range.
void main() {
  Widget wrap(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(body: child),
  );

  group('the SDK mechanism, isolated from any screen', () {
    /// Drags the scrollable under [QRefreshable] down (an iOS overscroll), then grows the
    /// content mid-drag — the relayout that snaps a `SingleChildScrollView` but not a
    /// `ListView` — and returns the scroll position's `pixels` right after that relayout,
    /// before the finger lifts.
    Future<double> pixelsAfterMidDragRelayout(
      WidgetTester tester,
      Widget Function(Widget content) viewport,
    ) async {
      // Reset synchronously before this function returns, rather than via `addTearDown`:
      // `TestWidgetsFlutterBinding._runTestBody` checks
      // `debugAssertAllFoundationVarsUnset` immediately after `await testBody()` returns,
      // which is *before* a `package:test` `addTearDown` callback ever runs.
      final TargetPlatform? previousPlatform =
          debugDefaultTargetPlatformOverride;
      debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
      try {
        final ValueNotifier<double> extraHeight = ValueNotifier<double>(0);

        await tester.pumpWidget(
          wrap(
            QRefreshable(
              onRefresh: () async {},
              child: viewport(
                ValueListenableBuilder<double>(
                  valueListenable: extraHeight,
                  builder: (BuildContext context, double value, Widget? _) =>
                      Column(
                        children: <Widget>[
                          for (int i = 0; i < 10; i++)
                            SizedBox(height: 40, child: Text('row $i')),
                          SizedBox(height: value),
                        ],
                      ),
                ),
              ),
            ),
          ),
        );
        await tester.pump();

        final Finder scrollableFinder = find.byType(Scrollable);
        final ScrollableState scrollable = tester.state<ScrollableState>(
          scrollableFinder,
        );

        // The finger goes down and drags ~120px — an overscroll pull, since the content
        // starts at the top.
        final TestGesture gesture = await tester.startGesture(
          tester.getCenter(scrollableFinder),
        );
        await gesture.moveBy(const Offset(0, 120));
        await tester.pump();

        // Mid-drag, the content grows — precisely what a fetched row, a resolved image,
        // or (on the real screens) a live-updating list does while the user is still
        // pulling.
        extraHeight.value = 200;
        await tester.pump();

        final double pixels = scrollable.position.pixels;

        // Release without ever calling `pumpAndSettle`: `QRefreshable`'s
        // `RefreshIndicator` keeps an animation controller alive through its dismiss
        // animation, so settling never completes — the same landmine
        // `offers_test.dart` documents.
        await gesture.up();
        await tester.pump();

        return pixels;
      } finally {
        debugDefaultTargetPlatformOverride = previousPlatform;
      }
    }

    testWidgets('a ListView keeps the overscroll through the relayout', (
      WidgetTester tester,
    ) async {
      final double pixels = await pixelsAfterMidDragRelayout(
        tester,
        (Widget content) => ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: <Widget>[content],
        ),
      );

      expect(
        pixels,
        lessThan(-20),
        reason:
            'RenderViewport must not clamp the finger-driven overscroll back into '
            'range when its sliver relayouts — this is the behaviour the fix relies '
            'on. If this starts failing, a Flutter upgrade changed it and '
            "QRefreshable's doc comment needs re-checking.",
      );
    });

    testWidgets(
      'documents the trap: a SingleChildScrollView snaps to 0 on the same relayout',
      (WidgetTester tester) async {
        final double pixels = await pixelsAfterMidDragRelayout(
          tester,
          (Widget content) => SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            child: content,
          ),
        );

        expect(
          pixels,
          greaterThan(-5),
          reason:
              '_RenderSingleChildViewport.performLayout corrects any offset outside '
              '[minScrollExtent, maxScrollExtent] on every relayout — this is the SDK '
              'behaviour that produced the jitter on all four screens, kept here so a '
              'future Flutter release that changes it is noticed rather than silently '
              'relied upon.',
        );
      },
    );
  });

  group('none of the four QRefreshable screens puts a SingleChildScrollView '
      'under it', () {
    Finder scrollViewUnderRefreshable() => find.descendant(
      of: find.byType(QRefreshable),
      matching: find.byType(SingleChildScrollView),
    );

    testWidgets('DocumentListScreen', (WidgetTester tester) async {
      await tester.pumpWidget(
        wrap(
          DocumentListScreen(
            list: const DocumentList(documents: <DocumentSummary>[]),
            onOpen: (DocumentSummary _) {},
            onGetHelp: (DocumentSummary _) {},
          ),
        ),
      );
      await tester.pump();

      expect(scrollViewUnderRefreshable(), findsNothing);
    });

    testWidgets('HomeDashboard', (WidgetTester tester) async {
      await tester.pumpWidget(
        wrap(
          HomeDashboard(
            summary: const HomeSummary(),
            onStartNotarization: () {},
            onSeeAllDocuments: () {},
            onOpenDocument: (HomeDocument _) {},
            onGetHelp: () {},
            onOpenSettings: () {},
          ),
        ),
      );
      await tester.pump();

      expect(scrollViewUnderRefreshable(), findsNothing);
    });

    testWidgets('NotificationCentreScreen', (WidgetTester tester) async {
      await tester.pumpWidget(
        wrap(
          NotificationCentreScreen(
            inbox: NotificationInbox.empty,
            onOpen: (AppNotification _) {},
            onMarkAllRead: () {},
            now: DateTime.utc(2026, 9, 23),
          ),
        ),
      );
      await tester.pump();

      expect(scrollViewUnderRefreshable(), findsNothing);
    });

    testWidgets('OffersScreen', (WidgetTester tester) async {
      await tester.pumpWidget(
        wrap(
          OffersScreen(
            board: const MarketplaceOfferBoard.empty(),
            onChoose: (MarketplaceOffer _) {},
            onBack: () {},
          ),
        ),
      );
      await tester.pump();

      expect(scrollViewUnderRefreshable(), findsNothing);
    });
  });
}
