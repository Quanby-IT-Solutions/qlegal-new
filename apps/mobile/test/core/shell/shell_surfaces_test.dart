import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/contrast.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// FR-GEN-05, FR-GEN-09, NFR-OFF-01/03/06, SF-23, SF-26 — the surfaces, rendered.
void main() {
  group('FND6-T18 — an error never shows a raw code or a provider message', () {
    testWidgets(
      'the words come from the catalogue, the code is the shell\'s own',
      (WidgetTester tester) async {
        await pumpComponent(
          tester,
          QErrorView(
            failure: FailureMapper.of(FailureKind.server),
            onRetry: () {},
          ),
        );

        expect(find.text('Something went wrong on our side'), findsOneWidget);
        expect(
          find.text(
            "This isn't anything you did. Please try again in a moment.",
          ),
          findsOneWidget,
        );
        expect(find.text('Reference: QL20'), findsOneWidget);
        // The things FR-GEN-05 prohibits.
        expect(find.textContaining('500'), findsNothing);
        expect(find.textContaining('DioException'), findsNothing);
        expect(find.textContaining('Exception'), findsNothing);
      },
    );

    testWidgets('every kind renders distinct copy — none falls through', (
      WidgetTester tester,
    ) async {
      final Set<String> titles = <String>{};
      for (final FailureKind kind in FailureKind.values) {
        final QFailure failure = FailureMapper.of(kind);
        await pumpComponent(
          tester,
          QErrorView(
            failure: failure,
            onRetry: () {},
            alternativeLabel: 'Go back',
            onAlternative: () {},
          ),
        );
        final Finder title = find.byType(Text).first;
        titles.add(tester.widget<Text>(title).data!);
      }
      expect(
        titles.length,
        FailureKind.values.length,
        reason: 'two kinds sharing copy means one of them is unexplained',
      );
    });
  });

  group('FND6-T19 — no failure state is a dead end (SF-26)', () {
    testWidgets('a retryable failure renders its retry, and it works', (
      WidgetTester tester,
    ) async {
      int retries = 0;
      await pumpComponent(
        tester,
        QErrorView(
          failure: FailureMapper.of(FailureKind.timeout),
          onRetry: () => retries++,
        ),
      );

      await tester.tap(find.text('Try again'));
      await tester.pump();
      expect(retries, 1);
    });

    testWidgets(
      'a retryable failure without a handler is refused at construction',
      (WidgetTester tester) async {
        expect(
          () => QErrorView(failure: FailureMapper.of(FailureKind.timeout)),
          throwsA(isA<AssertionError>()),
        );
      },
    );

    testWidgets('an alternative recovery must name its alternative', (
      WidgetTester tester,
    ) async {
      expect(
        () => QErrorView(failure: FailureMapper.of(FailureKind.conflict)),
        throwsA(isA<AssertionError>()),
      );
    });

    testWidgets('a support-recovery failure draws no help button of its own', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        QErrorView(failure: FailureMapper.of(FailureKind.unknown)),
      );

      // FND-4 mounts the affordance above every route and its audit prohibits a second
      // one. The forward path is already on screen.
      expect(find.text('Get help'), findsNothing);
      expect(find.byType(QButton), findsNothing);
      expect(find.text('Reference: QL90'), findsOneWidget);
    });
  });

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

  group(
    'FND6-T22 — a step that needs a connection says so first (NFR-OFF-06)',
    () {
      testWidgets('it states the requirement and what will happen', (
        WidgetTester tester,
      ) async {
        await pumpComponent(tester, const QConnectionRequiredView());
        expect(find.text("You'll need a connection for this"), findsOneWidget);
        expect(
          find.textContaining("as soon as you're back online"),
          findsOneWidget,
        );
      });

      testWidgets('retry label has explicit visible colors in every state', (
        WidgetTester tester,
      ) async {
        int taps = 0;
        await pumpComponent(
          tester,
          QConnectionRequiredView(onRetry: () async => taps++),
        );

        final FilledButton button = tester.widget<FilledButton>(
          find.descendant(
            of: find.byKey(const Key('connection-retry-button')),
            matching: find.byType(FilledButton),
          ),
        );
        final ThemeData theme = Theme.of(
          tester.element(find.byKey(const Key('connection-retry-button'))),
        );
        expect(
          button.style?.foregroundColor?.resolve(<WidgetState>{}),
          theme.colorScheme.onPrimary,
        );
        expect(
          button.style?.foregroundColor?.resolve(<WidgetState>{
            WidgetState.disabled,
          }),
          AppSemanticColors.disabledForeground,
        );

        await tester.tap(find.byKey(const Key('connection-retry-button')));
        await tester.pump();
        expect(taps, 1);
        expect(find.text('Try again'), findsOneWidget);
        expect(tester.takeException(), isNull);

        for (final (
              QButton control,
              String visibleLabel,
              Set<WidgetState> states,
            )
            in <(QButton, String, Set<WidgetState>)>[
              (
                QButton.primary(label: 'Retry', onPressed: () {}),
                'Retry',
                <WidgetState>{},
              ),
              (
                QButton.primary(
                  label: 'Retry',
                  loadingLabel: 'Checking connection',
                  isLoading: true,
                  onPressed: () {},
                ),
                'Checking connection',
                <WidgetState>{WidgetState.disabled},
              ),
              (
                const QButton.primary(
                  label: 'Retry unavailable',
                  disabledReason: 'Connect to the internet first.',
                  onPressed: null,
                ),
                'Retry unavailable',
                <WidgetState>{WidgetState.disabled},
              ),
            ]) {
          await pumpComponent(tester, control);
          final FilledButton stateButton = tester.widget<FilledButton>(
            find.byType(FilledButton),
          );
          expect(find.text(visibleLabel), findsOneWidget);
          expect(
            stateButton.style?.foregroundColor?.resolve(states),
            states.contains(WidgetState.disabled)
                ? AppSemanticColors.disabledForeground
                : Theme.of(
                    tester.element(find.text(visibleLabel)),
                  ).colorScheme.onPrimary,
          );
          expect(tester.takeException(), isNull);
        }
      });
    },
  );

  group('FND6-T23 — the SF-23 warning cannot cost the user anything', () {
    testWidgets('both buttons extend; neither ends the step', (
      WidgetTester tester,
    ) async {
      int extensions = 0;
      await pumpComponent(
        tester,
        QTimeoutWarning(onExtend: () => extensions++),
      );

      await tester.tap(find.text('I need more time'));
      await tester.pump();
      expect(extensions, 1);

      await tester.tap(find.text("I'm still here"));
      await tester.pump();
      expect(
        extensions,
        2,
        reason:
            'SF-23 asks for an extension, not a choice between an extension and a '
            'penalty — a moment of inattention must not cost a form',
      );
    });

    testWidgets(
      'the expired state promises the data back, and names the way in',
      (WidgetTester tester) async {
        int resumes = 0;
        await pumpComponent(
          tester,
          QTimeoutExpiredView(
            resumeLabel: 'Continue where I left off',
            onResume: () => resumes++,
          ),
        );

        expect(
          find.textContaining('Everything you entered is still here'),
          findsOneWidget,
        );
        await tester.tap(find.text('Continue where I left off'));
        await tester.pump();
        expect(resumes, 1);
      },
    );
  });

  group('FND6-T24 — every surface survives 100/150/200% scale', () {
    testWidgets('the error view', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'fnd-6/error-view',
        builder: (BuildContext context) => QErrorView(
          failure: FailureMapper.of(FailureKind.offline),
          alternativeLabel: 'Go back',
          onAlternative: () {},
          onRetry: () {},
        ),
      );
    });

    testWidgets('the connectivity banner', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'fnd-6/connectivity-banner',
        builder: (BuildContext context) => const QConnectivityBanner(),
      );
    });

    testWidgets('the loading state', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'fnd-6/loading-view',
        builder: (BuildContext context) => QLoadingView(
          label: context.l10n.shellLoadingLabel,
          body: context.l10n.shellLoadingBody,
        ),
      );
    });

    testWidgets('the connection-required state', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'fnd-6/connection-required',
        builder: (BuildContext context) =>
            QConnectionRequiredView(onRetry: () async {}),
      );
    });

    testWidgets('the timeout warning', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'fnd-6/timeout-warning',
        builder: (BuildContext context) => QTimeoutWarning(onExtend: () {}),
      );
    });

    testWidgets('the expired state', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'fnd-6/timeout-expired',
        builder: (BuildContext context) => QTimeoutExpiredView(
          resumeLabel: 'Continue where I left off',
          onResume: () {},
        ),
      );
    });

    testWidgets('and in the pseudo-locale, where every message is 40% longer', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'fnd-6/error-view-pseudo',
        builder: (BuildContext context) => QErrorView(
          failure: FailureMapper.of(FailureKind.server),
          onRetry: () {},
        ),
      );
    });
  });
}
