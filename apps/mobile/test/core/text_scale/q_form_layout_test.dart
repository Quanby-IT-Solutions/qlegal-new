import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// SF-13 — the primary action stays reachable with the keyboard open.
///
/// **ONB-4 owns the SF-13 RTM row.** FND-2 supplies the layout that makes the rule
/// satisfiable at 200% and the checks that prove it, so no screen has to solve it again.
void main() {
  const double keyboardHeight = 336;

  Widget form(BuildContext context) => QFormLayout(
    primaryAction: QButton.primary(label: 'Continue', onPressed: _noop),
    children: <Widget>[
      Text(
        'What is your email address?',
        style: Theme.of(context).textTheme.headlineSmall,
      ),
      const SizedBox(height: AppSpacing.md),
      const Text(
        'We will use your email to secure your account and send important updates.',
      ),
      const SizedBox(height: AppSpacing.lg),
      QTextField(
        label: 'Email address',
        controller: TextEditingController(),
        hintText: 'Enter your email address',
      ),
    ],
  );

  Future<void> pumpForm(
    WidgetTester tester, {
    required double textScale,
    required bool keyboardOpen,
  }) async {
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await pumpComponentRaw(
      tester,
      MediaQuery(
        data: MediaQueryData(
          size: kSmallestSupportedScreen,
          textScaler: TextScaler.linear(textScale),
          viewInsets: EdgeInsets.only(
            bottom: keyboardOpen ? keyboardHeight : 0,
          ),
        ),
        child: Builder(builder: form),
      ),
    );
  }

  group('the primary action stays on screen', () {
    for (final double scale in SnapshotHarness.contractualScales) {
      final String percent = '${(scale * 100).round()}';

      testWidgets('at $percent% with the keyboard closed', (
        WidgetTester tester,
      ) async {
        await pumpForm(tester, textScale: scale, keyboardOpen: false);

        final Rect action = tester.getRect(find.byType(FilledButton));
        expect(
          action.bottom,
          lessThanOrEqualTo(kSmallestSupportedScreen.height),
        );
        expect(action.top, greaterThanOrEqualTo(0));
      });

      testWidgets('at $percent% with the keyboard open', (
        WidgetTester tester,
      ) async {
        // The SF-13 case. At 200% the heading, the body, the label and the field fill
        // the viewport on their own; the keyboard then takes half of what is left.
        await pumpForm(tester, textScale: scale, keyboardOpen: true);

        final Rect action = tester.getRect(find.byType(FilledButton));
        expect(
          action.bottom,
          lessThanOrEqualTo(kSmallestSupportedScreen.height - keyboardHeight),
          reason:
              'the primary action is behind the keyboard at $percent% font scale',
        );
      });
    }
  });

  group('the negative branch', () {
    testWidgets(
      'the same content in an ordinary column puts the action behind the keyboard',
      (WidgetTester tester) async {
        // What QFormLayout exists to prevent, demonstrated: the action placed at the end
        // of a scroll view is reachable only if the user knows to scroll for a control
        // they cannot see.
        await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
        addTearDown(() => tester.binding.setSurfaceSize(null));

        await pumpComponentRaw(
          tester,
          MediaQuery(
            data: const MediaQueryData(
              size: kSmallestSupportedScreen,
              textScaler: TextScaler.linear(2.0),
              viewInsets: EdgeInsets.only(bottom: keyboardHeight),
            ),
            child: SingleChildScrollView(
              child: Column(
                children: <Widget>[
                  const SizedBox(height: 600),
                  QButton.primary(label: 'Continue', onPressed: _noop),
                ],
              ),
            ),
          ),
        );

        expect(
          tester.getRect(find.byType(FilledButton)).bottom,
          greaterThan(kSmallestSupportedScreen.height - keyboardHeight),
        );
      },
    );
  });

  group('content still scrolls', () {
    testWidgets('the field is reachable at 200% with the keyboard open', (
      WidgetTester tester,
    ) async {
      await pumpForm(tester, textScale: 2.0, keyboardOpen: true);

      // SF-03's permitted behaviour: content reflows and scrolls. The field may start
      // below the fold, but it must be scrollable to.
      await tester.ensureVisible(find.byType(TextField));
      await tester.pump();

      expect(find.byType(TextField), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('the final item clears the footer at exactly 390 by 844', (
      WidgetTester tester,
    ) async {
      const Size referenceViewport = Size(390, 844);
      await tester.binding.setSurfaceSize(referenceViewport);
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await pumpComponentRaw(
        tester,
        MediaQuery(
          data: const MediaQueryData(size: referenceViewport),
          child: QFormLayout(
            primaryAction: QButton.primary(label: 'Continue', onPressed: _noop),
            children: const <Widget>[
              SizedBox(height: 1000),
              Text('Final reference item', key: Key('reference-final-item')),
            ],
          ),
        ),
      );

      await tester.ensureVisible(find.byKey(const Key('reference-final-item')));
      await tester.pump();

      expect(
        tester.getRect(find.byKey(const Key('reference-final-item'))).bottom,
        lessThanOrEqualTo(
          tester.getRect(find.byKey(const Key('q-form-action-region'))).top,
        ),
      );
      expect(tester.takeException(), isNull);
    });

    testWidgets('the final item scrolls fully above a measured action region', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await pumpComponentRaw(
        tester,
        QFormLayout(
          primaryAction: const SizedBox(
            height: 112,
            child: ColoredBox(color: Colors.blue),
          ),
          children: const <Widget>[
            SizedBox(height: 900),
            Text('Final legal instruction', key: Key('final-item')),
          ],
        ),
      );

      await tester.ensureVisible(find.byKey(const Key('final-item')));
      await tester.pump();

      final Rect finalItem = tester.getRect(
        find.byKey(const Key('final-item')),
      );
      final Rect actionRegion = tester.getRect(
        find.byKey(const Key('q-form-action-region')),
      );
      final SingleChildScrollView contentScroll = tester
          .widget<SingleChildScrollView>(
            find.byKey(const Key('q-form-content-scroll')),
          );
      final EdgeInsets contentPadding = contentScroll.padding! as EdgeInsets;
      // The scroll area ends where the action begins, so it needs no reserved padding
      // of its own; nothing scrolls under the button.
      expect(contentPadding.bottom, AppLayout.pagePadding.bottom);
      expect(
        tester.getRect(find.byKey(const Key('q-form-content-scroll'))).bottom,
        lessThanOrEqualTo(actionRegion.top),
      );
      expect(finalItem.bottom, lessThanOrEqualTo(actionRegion.top));
    });
  });

  testWidgets('OTP decoration never covers its six visual boxes', (
    WidgetTester tester,
  ) async {
    final TextEditingController controller = TextEditingController();
    addTearDown(controller.dispose);

    await pumpComponent(
      tester,
      QOtpField(controller: controller, label: 'Verification code'),
    );

    for (int index = 0; index < 6; index++) {
      expect(find.byKey(Key('otp-box-$index')), findsOneWidget);
    }
    expect(
      tester.getSize(find.byKey(const Key('otp-box-0'))).height,
      QOtpField.boxHeight,
    );

    final TextField hiddenField = tester.widget<TextField>(
      find.byType(TextField),
    );
    expect(hiddenField.decoration?.filled, isFalse);
    expect(hiddenField.decoration?.fillColor, Colors.transparent);
    expect(hiddenField.autofillHints, const <String>[
      AutofillHints.oneTimeCode,
    ]);
  });
}

void _noop() {}
