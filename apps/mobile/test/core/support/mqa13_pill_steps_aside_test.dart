import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';

import '../../support/harness.dart';

/// MQA-13 S (iOS walk, 2026-11-06, `1106-85`): the Get help pill stayed above the
/// attachment sheet's scrim. `SupportScope` sits above the Navigator and cannot see a
/// sheet; the router's `OpenPopupsObserver` tells it, and the pill steps aside while a
/// sheet or dialog is open.
void main() {
  final Finder pill = find.byIcon(Icons.support_agent);

  Future<BuildContext> mount(WidgetTester tester) async {
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final ProviderContainer container = ProviderContainer();
    addTearDown(container.dispose);
    late BuildContext page;
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          navigatorObservers: <NavigatorObserver>[
            container.read(openPopupsObserverProvider),
          ],
          builder: (BuildContext context, Widget? child) =>
              SupportScope(child: child!),
          home: Scaffold(
            body: Builder(
              builder: (BuildContext context) {
                page = context;
                return const SizedBox.expand();
              },
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return page;
  }

  testWidgets(
    'MQA13-S a bottom sheet hides the pill; closing it brings it back',
    (WidgetTester tester) async {
      final BuildContext page = await mount(tester);
      expect(pill, findsNothing); // VD-29: pill removed

      showModalBottomSheet<void>(
        context: page,
        builder: (_) => const SizedBox(height: 200, child: Text('attach')),
      );
      await tester.pumpAndSettle();
      expect(find.text('attach'), findsOneWidget);
      expect(pill, findsNothing);

      Navigator.of(page).pop();
      await tester.pumpAndSettle();
      expect(pill, findsNothing); // VD-29: pill removed
    },
  );

  testWidgets('a dialog, and one opened over a sheet, the same', (
    WidgetTester tester,
  ) async {
    final BuildContext page = await mount(tester);
    showModalBottomSheet<void>(
      context: page,
      builder: (_) => const SizedBox(height: 200),
    );
    await tester.pumpAndSettle();
    showDialog<void>(
      context: page,
      builder: (_) => const AlertDialog(content: Text('sure?')),
    );
    await tester.pumpAndSettle();
    expect(pill, findsNothing);

    Navigator.of(page).pop(); // the dialog
    await tester.pumpAndSettle();
    expect(pill, findsNothing, reason: 'the sheet is still open');
    Navigator.of(page).pop(); // the sheet
    await tester.pumpAndSettle();
    expect(pill, findsNothing); // VD-29: pill removed
  });
}
