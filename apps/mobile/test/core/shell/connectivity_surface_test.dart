import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/contrast.dart';

import '../../support/harness.dart';

void main() {
  group('FND6-T20 — the connectivity indicator (NFR-OFF-01)', () {
    testWidgets('it states the condition and answers the question it raises', (
      WidgetTester tester,
    ) async {
      await pumpComponent(tester, const QConnectivityBanner());

      expect(find.text('No connection right now'), findsOneWidget);
      expect(find.text("Don't worry — we saved your work."), findsOneWidget);
    });

    testWidgets('it takes space rather than covering the content', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        const SizedBox(
          height: 400,
          child: QConnectivityScope(
            isOffline: true,
            child: SizedBox.expand(key: Key('content')),
          ),
        ),
      );

      final double bannerBottom = tester
          .getRect(find.byType(QConnectivityBanner))
          .bottom;
      final double contentTop = tester
          .getRect(find.byKey(const Key('content')))
          .top;
      expect(
        contentTop,
        greaterThanOrEqualTo(bannerBottom),
        reason:
            'an overlay would cover a whole row of a form at 200% font scale (SF-03)',
      );
    });

    testWidgets('online, there is no banner at all', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        const SizedBox(
          height: 400,
          child: QConnectivityScope(
            isOffline: false,
            child: SizedBox.expand(key: Key('content')),
          ),
        ),
      );
      expect(find.byType(QConnectivityBanner), findsNothing);
    });
  });

  group('QAFND1-T05 — the banner\'s own words are legible (SF-06)', () {
    // Found by QA-FND-1 AC3. The banner painted `onWarning` — by the Material naming
    // convention the ink for a *filled* `warning` surface — onto `warningContainer`,
    // which is a pale wash. That is white on #FBF1DF (1.12:1) in light and deep purple
    // on #3A1659 (1.15:1) in dark, against SF-06's 4.5:1. Both appearances ship
    // (`darkAppearanceEnabled`), so both were reaching users.
    //
    // The assertion is the *property*, not the token name: a future change that swaps in
    // another illegible colour fails here, which asserting `== semantic.warning` would
    // not catch.
    for (final (String appearance, ThemeData theme) in <(String, ThemeData)>[
      ('light', AppTheme.light()),
      ('dark', AppTheme.dark()),
    ]) {
      for (final (String condition, bool isServiceOutage) in <(String, bool)>[
        ('offline', false),
        ('service outage', true),
      ]) {
        testWidgets('$appearance, $condition — both lines clear 4.5:1', (
          WidgetTester tester,
        ) async {
          await pumpComponent(
            tester,
            QConnectivityBanner(isServiceOutage: isServiceOutage),
            theme: theme,
          );

          // The banner's own Material is the outermost one it builds, so depth-first
          // order puts it first.
          final Material surface = tester.widget<Material>(
            find
                .descendant(
                  of: find.byType(QConnectivityBanner),
                  matching: find.byType(Material),
                )
                .first,
          );
          final Color background = surface.color!;

          final Iterable<Text> lines = tester.widgetList<Text>(
            find.descendant(
              of: find.byType(QConnectivityBanner),
              matching: find.byType(Text),
            ),
          );
          expect(
            lines,
            hasLength(2),
            reason: 'the condition and the reassurance that answers it',
          );

          for (final Text line in lines) {
            final Color foreground = line.style!.color!;
            expect(
              Contrast.ratio(
                Contrast.composite(foreground, background),
                background,
              ),
              greaterThanOrEqualTo(ContrastRequirement.normalText.minimumRatio),
              reason:
                  '"${line.data}" is normal-size copy on the banner, so SF-06 '
                  'requires 4.5:1',
            );
          }
        });
      }
    }
  });

  group(
    'FND6-T21 — loading is never an unexplained blank screen (FR-GEN-09)',
    () {
      testWidgets('the progress state always carries words', (
        WidgetTester tester,
      ) async {
        await pumpComponent(
          tester,
          const QLoadingView(
            label: 'Sending your code',
            body: 'This takes a moment.',
          ),
        );
        expect(find.text('Sending your code'), findsOneWidget);
        expect(find.byType(CircularProgressIndicator), findsOneWidget);
      });

      testWidgets('a wordless progress state is refused', (
        WidgetTester tester,
      ) async {
        expect(() => QLoadingView(label: ''), throwsA(isA<AssertionError>()));
      });
    },
  );
}
