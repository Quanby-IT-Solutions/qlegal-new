import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/support/support_controller.dart';
import 'package:mobile/core/theme/app_theme.dart';

/// MQA-13 U (iOS walk, 2026-11-06, `1106-91`): after two refused sign-ins the "Having
/// trouble? Let us help." banner covered the second half of "That didn't match" at
/// 375x667. The screen reserved room for the small pill only; the banner is three times
/// taller. While the banner is up, the screens below it are told it is there, so their
/// content can scroll clear of it.
void main() {
  testWidgets('MQA13-U the screen keeps clear of the proactive help banner', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(375, 667));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    double? reserved;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [shouldOfferProactiveHelpProvider.overrideWithValue(true)],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) =>
              SupportScope(child: child!),
          home: Builder(
            builder: (BuildContext context) {
              reserved = MediaQuery.paddingOf(context).bottom;
              return const Scaffold(body: SizedBox.expand());
            },
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final Rect banner = tester.getRect(
      find
          .ancestor(
            of: find.text(l10n.supportProactiveTitle),
            matching: find.byType(Semantics),
          )
          .first,
    );
    // Content ends where the bottom padding starts; it must start at or above the banner.
    expect(reserved, isNotNull);
    expect(
      667 - reserved!,
      lessThanOrEqualTo(banner.top + 0.5),
      reason: 'reserved $reserved, banner top ${banner.top}',
    );
  });
}
