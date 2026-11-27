import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_group.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// MQA-9 F3 (iPhone, 2026-10-20): at 200% text the stacked Settings rows with a short
/// title ("Language", "Contact us") sat indented, and their tap area was only as wide as
/// that title.
void main() {
  testWidgets('a short stacked row is flush left and taps across its width', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(375, 667));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    int taps = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        builder: (BuildContext context, Widget? child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: const TextScaler.linear(2)),
          child: child!,
        ),
        home: Scaffold(
          body: ListView(
            children: <Widget>[
              SettingsNavigationRow(
                icon: QIcons.support,
                title: 'Terms and Privacy Notice',
                onTap: () {},
              ),
              SettingsNavigationRow(
                key: const Key('short'),
                icon: QIcons.support,
                title: 'Language',
                onTap: () => taps++,
              ),
            ],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(
      tester.getTopLeft(find.text('Language')).dx,
      tester.getTopLeft(find.text('Terms and Privacy Notice')).dx,
    );

    final Rect row = tester.getRect(find.byKey(const Key('short')));
    await tester.tapAt(Offset(row.right - 24, row.center.dy));
    expect(taps, 1);
  });
}
