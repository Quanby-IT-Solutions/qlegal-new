import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/q_timeout_warning.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// MQA-2 F3 — the help pill sat on the dialog's own buttons at large text.
///
/// Walked on the Android emulator at 375x667 dp and font scale 2.0, 2026-10-27: "Sign out"
/// on the identity review screen opened "Sign out of NotarioPH?", which grew to the bottom
/// of the screen, and the Get help pill covered the red Sign out button. The pill's room is
/// reserved as bottom padding (`SupportScope`), and `showGeneralDialog` — unlike
/// `showDialog` — puts no `SafeArea` round the dialog, so `AlertDialog` never read it.
void main() {
  Future<void> openAtLargeText(
    WidgetTester tester,
    Future<void> Function(BuildContext context) open,
  ) async {
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    tester.platformDispatcher.textScaleFactorTestValue = 2;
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
          home: Scaffold(
            body: Builder(
              builder: (BuildContext context) => TextButton(
                onPressed: () => open(context),
                child: const Text('open'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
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

  testWidgets('the sign-out confirmation keeps its buttons clear of the pill', (
    WidgetTester tester,
  ) async {
    await openAtLargeText(
      tester,
      (BuildContext context) => QConfirmationDialog.show(
        context,
        title: context.l10n.setSignOutConfirmTitle,
        consequence: context.l10n.setSignOutConfirmBody,
        confirmLabel: context.l10n.setSignOut,
        cancelLabel: context.l10n.commonCancel,
      ),
    );
    expect(tester.takeException(), isNull);

    final Rect help = pill(tester);
    for (final Element button in find.byType(QButton).evaluate()) {
      final Rect r = tester.getRect(
        find.byElementPredicate((e) => e == button),
      );
      expect(r.overlaps(help), isFalse, reason: 'button $r, pill $help');
    }
    expect(find.byType(QButton), findsNWidgets(2));
  });

  testWidgets('the timeout warning keeps its action clear of the pill', (
    WidgetTester tester,
  ) async {
    await openAtLargeText(
      tester,
      (BuildContext context) => QTimeoutWarning.show(context, onExtend: () {}),
    );
    expect(tester.takeException(), isNull);

    final Rect help = pill(tester);
    final Finder buttons = find.byType(QButton);
    expect(buttons, findsWidgets);
    for (final Element button in buttons.evaluate()) {
      final Rect r = tester.getRect(
        find.byElementPredicate((e) => e == button),
      );
      expect(r.overlaps(help), isFalse, reason: 'button $r, pill $help');
    }
  });
}
