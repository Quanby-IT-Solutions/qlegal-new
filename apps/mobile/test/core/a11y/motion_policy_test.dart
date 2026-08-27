import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/a11y/motion_policy.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// SF-31 / DES-29 — the Reduce Motion policy.
void main() {
  Future<BuildContext> pumpWith(
    WidgetTester tester, {
    required bool reduceMotion,
  }) async {
    late BuildContext captured;
    await tester.pumpWidget(
      MediaQuery(
        data: MediaQueryData(disableAnimations: reduceMotion),
        child: Directionality(
          textDirection: TextDirection.ltr,
          child: Builder(
            builder: (BuildContext context) {
              captured = context;
              return const SizedBox.shrink();
            },
          ),
        ),
      ),
    );
    return captured;
  }

  group('with Reduce Motion off', () {
    testWidgets('durations and curves are the FND-1 tokens, unchanged', (
      WidgetTester tester,
    ) async {
      final BuildContext context = await pumpWith(tester, reduceMotion: false);

      expect(MotionPolicy.reduceMotionOf(context), isFalse);
      expect(
        MotionPolicy.durationFor(context, AppMotion.standard),
        AppMotion.standard,
      );
      expect(MotionPolicy.curveFor(context, AppMotion.enter), AppMotion.enter);
      expect(MotionPolicy.allowsTranslation(context), isTrue);
    });
  });

  group('with Reduce Motion on', () {
    testWidgets('decorative motion is removed outright', (
      WidgetTester tester,
    ) async {
      final BuildContext context = await pumpWith(tester, reduceMotion: true);

      expect(MotionPolicy.durationFor(context, AppMotion.slow), Duration.zero);
    });

    testWidgets('essential motion becomes a brief fade, not nothing', (
      WidgetTester tester,
    ) async {
      // The distinction SF-31 actually draws: "disabled **or replaced with fades**".
      // A destructive confirmation that appears with no transition at all reads as a
      // glitch, so essential motion keeps a duration.
      final BuildContext context = await pumpWith(tester, reduceMotion: true);

      final Duration essential = MotionPolicy.durationFor(
        context,
        AppMotion.slow,
        kind: MotionKind.essential,
      );
      expect(essential, isNot(Duration.zero));
      expect(essential, lessThan(AppMotion.slow));
    });

    testWidgets('translation is not allowed', (WidgetTester tester) async {
      final BuildContext context = await pumpWith(tester, reduceMotion: true);
      expect(MotionPolicy.allowsTranslation(context), isFalse);
    });

    testWidgets('curves collapse to linear', (WidgetTester tester) async {
      final BuildContext context = await pumpWith(tester, reduceMotion: true);
      expect(MotionPolicy.curveFor(context, AppMotion.enter), Curves.linear);
    });
  });

  group('QMotion', () {
    testWidgets('always cross-fades, and honours the setting', (
      WidgetTester tester,
    ) async {
      // SF-31 asks for fades as the *replacement* for motion, so the reduced and the
      // unreduced case differ only in duration — never in whether information appears.
      for (final bool reduceMotion in <bool>[false, true]) {
        await tester.pumpWidget(
          MediaQuery(
            data: MediaQueryData(disableAnimations: reduceMotion),
            child: const Directionality(
              textDirection: TextDirection.ltr,
              child: QMotion(
                duration: AppMotion.standard,
                child: Text('One', key: ValueKey<String>('one')),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byType(FadeTransition), findsWidgets);
        expect(find.text('One'), findsOneWidget);
        expect(tester.takeException(), isNull);
      }
    });
  });

  group('the app never carries information by motion alone', () {
    testWidgets('every FND-1 duration stays within the DES-29 range', (
      WidgetTester tester,
    ) async {
      // FND-1 owns the tokens; FND-3 owns whether they run. Re-asserted here because a
      // token quietly raised past 300 ms would make Reduce Motion the only reason the
      // app felt usable.
      for (final Duration duration in <Duration>[
        AppMotion.fast,
        AppMotion.standard,
        AppMotion.slow,
      ]) {
        expect(duration.inMilliseconds, inInclusiveRange(150, 300));
      }
    });
  });
}
