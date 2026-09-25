import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/launch/launch_orbit.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/q_brand_orbit.dart';

/// `NPH-OB-8` — the launch orbit.
///
/// What the ticket asks of it: it starts as the native launch image (the mark alone), it
/// is over within [LaunchOrbitGate.duration], it never delays or disturbs the screen built
/// underneath, it holds still under reduce-motion, and a screen reader hears the app's
/// name once.
void main() {
  Widget app({required Widget child, bool reduceMotion = false}) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    builder: (BuildContext context, Widget? routed) => MediaQuery(
      data: MediaQuery.of(context).copyWith(disableAnimations: reduceMotion),
      child: LaunchOrbitGate(child: routed!),
    ),
    home: child,
  );

  Finder layer() => find.byKey(const Key('launch-orbit'));

  // The animation's clock starts on the frame after `pumpWidget`, so one empty frame
  // lines the test's clock up with the layer's.
  Future<void> start(WidgetTester tester, Widget widget) async {
    await tester.pumpWidget(widget);
    await tester.pump();
  }

  QBrandOrbit orbit(WidgetTester tester) =>
      tester.widget<QBrandOrbit>(find.byType(QBrandOrbit));

  testWidgets(
    'its first frame is the mark alone, over a screen already built',
    (WidgetTester tester) async {
      await start(
        tester,
        app(child: const Scaffold(body: Text('first screen'))),
      );

      expect(layer(), findsOneWidget);
      expect(
        orbit(tester).reveal,
        0,
        reason: 'the native launch image is the mark',
      );
      expect(orbit(tester).turn, 0);
      expect(
        find.text('first screen'),
        findsOneWidget,
        reason: 'the route builds underneath from the first frame, never after',
      );

      await tester.pumpAndSettle();
    },
  );

  testWidgets('the rings come in and the chips turn, then it is gone', (
    WidgetTester tester,
  ) async {
    await start(tester, app(child: const Scaffold(body: Text('first screen'))));

    await tester.pump(LaunchOrbitGate.duration * 0.5);
    expect(orbit(tester).reveal, 1);
    expect(orbit(tester).turn, greaterThan(0));

    // Flutter completes an animation once time is strictly past its duration.
    await tester.pump(
      LaunchOrbitGate.duration * 0.5 + const Duration(milliseconds: 1),
    );
    await tester.pump();
    expect(layer(), findsNothing, reason: 'gone as soon as its duration ends');
    expect(find.text('first screen').hitTestable(), findsOneWidget);
  });

  testWidgets('taps during the moment do not reach the screen below', (
    WidgetTester tester,
  ) async {
    int taps = 0;
    await start(
      tester,
      app(
        child: Scaffold(
          body: Center(
            child: TextButton(
              onPressed: () => taps++,
              child: const Text('below'),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('below'), warnIfMissed: false);
    expect(taps, 0);

    await tester.pumpAndSettle();
    await tester.tap(find.text('below'));
    expect(taps, 1);
  });

  testWidgets('what it wraps keeps its state when the moment ends', (
    WidgetTester tester,
  ) async {
    // In the app the layer wraps AppShell, SupportScope and OperationalGate. Unlike the
    // router's Navigator they carry no GlobalKey, so if dropping the layer changed their
    // parent they would be rebuilt from scratch. A keyless stateful child stands in.
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: const LaunchOrbitGate(child: _Keyless()),
      ),
    );
    await tester.pump();
    await tester.pump(LaunchOrbitGate.duration * 0.9);
    final State before = tester.state(find.byType(_Keyless));

    await tester.pumpAndSettle();
    expect(layer(), findsNothing);
    expect(
      tester.state(find.byType(_Keyless)),
      same(before),
      reason: 'dropping the layer must not rebuild what it wraps',
    );
  });

  testWidgets('with reduce-motion on, the chips never travel', (
    WidgetTester tester,
  ) async {
    await start(
      tester,
      app(child: const Scaffold(body: SizedBox()), reduceMotion: true),
    );

    for (int step = 1; step <= 4; step++) {
      await tester.pump(LaunchOrbitGate.duration * 0.2);
      expect(orbit(tester).turn, 0, reason: 'step $step');
    }
    await tester.pumpAndSettle();
  });

  testWidgets('a screen reader hears the app name once, not the chips', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle semantics = tester.ensureSemantics();
    await start(tester, app(child: const Scaffold(body: Text('first screen'))));
    await tester.pump(LaunchOrbitGate.duration * 0.5);

    expect(find.bySemanticsLabel('NotarioPH'), findsOneWidget);
    expect(find.bySemanticsLabel('Compliant'), findsNothing);
    expect(find.bySemanticsLabel('first screen'), findsNothing);

    await tester.pumpAndSettle();
    expect(find.bySemanticsLabel('first screen'), findsOneWidget);
    semantics.dispose();
  });

  testWidgets('turn moves the chips round the ring without tipping them', (
    WidgetTester tester,
  ) async {
    Future<(Offset, Size)> chip(double turn) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: Center(child: QBrandOrbit(diameter: 260, turn: turn)),
          ),
        ),
      );
      final Finder label = find.text('Compliant');
      return (tester.getCenter(label), tester.getSize(label));
    }

    final (Offset atRest, Size restSize) = await chip(0);
    final (Offset turned, Size turnedSize) = await chip(LaunchOrbitGate.sweep);

    expect(turned, isNot(atRest), reason: 'the chip moved along the ring');
    expect(turnedSize, restSize, reason: 'moved, not rotated or scaled');
  });
}

class _Keyless extends StatefulWidget {
  const _Keyless();

  @override
  State<_Keyless> createState() => _KeylessState();
}

class _KeylessState extends State<_Keyless> {
  @override
  Widget build(BuildContext context) => const SizedBox.expand();
}
