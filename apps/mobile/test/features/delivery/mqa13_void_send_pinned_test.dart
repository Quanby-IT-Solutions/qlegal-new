import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/presentation/screens/request_void_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// MQA-13 (iOS walk, 2026-11-09, `1109-09`): the void form's Send opened half under the
/// tab bar at 375x667. It is now pinned, whole and in view on arrival.
void main() {
  testWidgets('MQA13-void Send is pinned and whole on arrival', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = lookupAppL10n(AppLocale.english);
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: RequestVoidScreen(
            documentTitle: 'ien-test-20261103-124159.pdf',
            onSubmit: (_) {},
            onBack: () {},
          ),
          // Stands in for the tab bar the form opens above.
          bottomNavigationBar: const SizedBox(height: 80),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final Finder send = find.text(l10n.voidSubmitAction);
    expect(
      find.descendant(
        of: find.byKey(const Key('q-form-action-region')),
        matching: send,
      ),
      findsOneWidget,
    );
    expect(
      tester
          .getRect(
            find.ancestor(of: send, matching: find.byType(QButton)).first,
          )
          .bottom,
      lessThanOrEqualTo(kSmallestSupportedScreen.height - 80),
    );
  });
}
