import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/liveness/presentation/widgets/daily_liveness_card.dart';

/// MQA-9 F2 (iPhone, 2026-10-20): at 200% text the Settings liveness card broke its
/// title mid-word ("Today / 's live / ness") because "Complete" kept its width beside it.
void main() {
  Future<AppL10n> pump(WidgetTester tester, double scale) async {
    await tester.binding.setSurfaceSize(const Size(375, 667));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        builder: (BuildContext context, Widget? child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.linear(scale)),
          child: child!,
        ),
        home: Scaffold(
          body: SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: DailyLivenessCard(
              liveness: const DailyLiveness(
                isRequired: true,
                isComplete: true,
                validForDate: '2026-10-20',
              ),
              isStarting: false,
              onStart: () {},
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return AppL10n.of(tester.element(find.byType(DailyLivenessCard)));
  }

  testWidgets(
    'at 200% the status sits under the title, which keeps its width',
    (WidgetTester tester) async {
      final AppL10n l10n = await pump(tester, 2);
      final Rect title = tester.getRect(find.text(l10n.livenessDailyTitle));
      final Rect status = tester.getRect(
        find.text(l10n.livenessDailyBadgeComplete),
      );

      expect(status.top, greaterThanOrEqualTo(title.bottom - 0.5));
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('at 100% the status stays beside the title', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await pump(tester, 1);
    final Rect title = tester.getRect(find.text(l10n.livenessDailyTitle));
    final Rect status = tester.getRect(
      find.text(l10n.livenessDailyBadgeComplete),
    );

    expect(status.left, greaterThan(title.right));
    expect(status.top, lessThan(title.bottom));
  });
}
