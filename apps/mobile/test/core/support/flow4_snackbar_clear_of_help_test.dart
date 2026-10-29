import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';

import '../../support/harness.dart';

/// FLOW-4 walk, 10/29 — the help pill sat on the snackbar.
///
/// On the extension receipt screen the server's refusal ("Please check the details you
/// entered") came up as a snackbar under the Get help pill, which covered its end (MQA-9
/// saw the same over the email-code snackbars). The pill is drawn above every route, so
/// the snackbar has to stand clear of it, the way pinned buttons already do (PAL-85).
void main() {
  Future<void> showAt(WidgetTester tester, {double textScale = 1}) async {
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    tester.platformDispatcher.textScaleFactorTestValue = textScale;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) =>
              SupportScope(child: child!),
          // Full-bleed, as the receipt screen and the room are: SafeArea(bottom: false).
          home: Scaffold(
            body: SafeArea(
              bottom: false,
              child: Builder(
                builder: (BuildContext context) => TextButton(
                  onPressed: () => ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text('Please check the details you entered.'),
                    ),
                  ),
                  child: const Text('show'),
                ),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('show'));
    await tester.pumpAndSettle();
  }

  Rect pill(WidgetTester tester) => tester.getRect(
    find
        .ancestor(
          of: find.byIcon(Icons.support_agent),
          matching: find.byType(Material),
        )
        .first,
  );

  for (final double scale in <double>[1, 2]) {
    testWidgets('FLOW4-S01 the snackbar stands above the pill at ${scale}x', (
      WidgetTester tester,
    ) async {
      await showAt(tester, textScale: scale);
      // The drawn bar, not the SnackBar's box, which includes its inset padding.
      final Rect bar = tester.getRect(
        find
            .descendant(
              of: find.byType(SnackBar),
              matching: find.byType(Material),
            )
            .first,
      );
      expect(
        bar.overlaps(pill(tester)),
        isFalse,
        reason: 'snackbar $bar, pill ${pill(tester)}',
      );
    });
  }
}
