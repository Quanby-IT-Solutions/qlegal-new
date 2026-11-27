import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/presentation/widgets/request_choice_steps.dart';

import '../../support/harness.dart';

/// MQA-13 Z (iOS walk, 2026-11-09, `1109-17`): on step 3 the Get help pill covered the
/// right half of Continue. Continue sat at the end of the scroll, so it passed under the
/// pill on its way there. Steps 1 and 3 now pin it, as the other steps do, above the
/// pill's gutter.
void main() {
  Future<void> mount(WidgetTester tester, Widget step) async {
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: MediaQuery(
          // The room SupportScope reserves for the pill outside the tabs.
          data: const MediaQueryData(
            size: kSmallestSupportedScreen,
            padding: EdgeInsets.only(bottom: SupportScope.reservedGutter),
          ),
          child: Scaffold(body: step),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  void expectPinnedClear(WidgetTester tester, Key key) {
    final Finder button = find.byKey(key);
    expect(
      find.descendant(
        of: find.byKey(const Key('q-form-action-region')),
        matching: button,
      ),
      findsOneWidget,
      reason: 'pinned, not at the end of the scroll',
    );
    expect(
      tester.getRect(button).bottom,
      lessThanOrEqualTo(
        kSmallestSupportedScreen.height - SupportScope.reservedGutter,
      ),
      reason: 'on arrival, clear of the pill',
    );
  }

  testWidgets('MQA13-Z step 3: Continue is pinned above the pill', (
    WidgetTester tester,
  ) async {
    await mount(
      tester,
      RequestModeStep(
        purpose: AppointmentPurpose.notarization,
        onChosen: (_) {},
        onContinue: () {},
        onRecordingChanged: (_) {},
      ),
    );
    expectPinnedClear(tester, const Key('request-mode-continue'));
  });

  testWidgets('step 1: Continue is pinned above the pill', (
    WidgetTester tester,
  ) async {
    await mount(tester, RequestActStep(onChosen: (_) {}, onContinue: () {}));
    expectPinnedClear(tester, const Key('request-act-continue'));
  });
}
