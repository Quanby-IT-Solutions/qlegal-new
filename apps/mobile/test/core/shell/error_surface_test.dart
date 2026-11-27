import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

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
        expect(find.text('Support reference: QL20'), findsOneWidget);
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
      expect(find.text('Support reference: QL90'), findsOneWidget);
    });
  });
}
