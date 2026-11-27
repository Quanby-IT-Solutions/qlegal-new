import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/contrast.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

void main() {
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

      testWidgets('retry label is visibly rendered and tappable', (
        WidgetTester tester,
      ) async {
        int taps = 0;
        await pumpComponent(
          tester,
          QConnectionRequiredView(onRetry: () async => taps++),
        );

        final ThemeData theme = Theme.of(
          tester.element(find.byKey(const Key('connection-retry-button'))),
        );
        final Color foreground = tester
            .widget<RichText>(
              find.descendant(
                of: find.text('Try again'),
                matching: find.byType(RichText),
              ),
            )
            .text
            .style!
            .color!;
        expect(
          Contrast.ratio(foreground, theme.colorScheme.primary),
          greaterThanOrEqualTo(4.5),
        );
        expect(find.bySemanticsLabel('Try again'), findsOneWidget);

        await tester.tap(find.byKey(const Key('connection-retry-button')));
        await tester.pump();
        expect(taps, 1);
        expect(find.text('Try again'), findsOneWidget);
        expect(tester.takeException(), isNull);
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
