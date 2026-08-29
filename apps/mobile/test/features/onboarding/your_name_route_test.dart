import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_name_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// FR-ON-RES-02 — "entered values persist", proven through the real store.
///
/// The screen's own test proves it *reports* every edit. This proves the reporting reaches
/// FND-6's `DraftStore` and comes back, which is the half that actually loses data when it
/// is wrong.
void main() {
  late InMemorySecureStore vault;

  setUp(() => vault = InMemorySecureStore());

  Widget app() {
    final GoRouter router = GoRouter(
      routes: <RouteBase>[
        GoRoute(
          path: '/',
          builder: (BuildContext context, GoRouterState state) =>
              const YourNameRoute(),
        ),
      ],
    );
    addTearDown(router.dispose);

    return ProviderScope(
      overrides: [draftSecureStorageProvider.overrideWithValue(vault)],
      child: MaterialApp.router(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        routerConfig: router,
      ),
    );
  }

  group('ONB4-T07 — a Keychain read is never an unexplained blank screen', () {
    testWidgets('the loading state carries words while the draft is read', (
      WidgetTester tester,
    ) async {
      vault = InMemorySecureStore(readDelay: const Duration(milliseconds: 50));
      await tester.pumpWidget(app());
      // Before the async read completes.
      await tester.pump();

      expect(find.byType(QLoadingView), findsOneWidget);
      expect(
        find.text('Just a moment'),
        findsOneWidget,
        reason: 'FR-GEN-09 applies to the moment a Keychain read takes, too',
      );

      await tester.pumpAndSettle();
      expect(find.byType(QLoadingView), findsNothing);
    });
  });

  group('ONB4-T08 — what was typed comes back (FR-ON-RES-02)', () {
    testWidgets('an edit reaches the store', (WidgetTester tester) async {
      await tester.pumpWidget(app());
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField).first, 'Juan');
      await tester.enterText(find.byType(TextField).at(2), 'Dela Cruz');
      await tester.pumpAndSettle();

      final Map<String, String> stored = await DraftStore(
        vault,
      ).read(YourNameRoute.draftId);
      expect(stored[YourNameRoute.firstNameKey], 'Juan');
      expect(stored[YourNameRoute.lastNameKey], 'Dela Cruz');
    });

    testWidgets('and comes back when the screen is entered again', (
      WidgetTester tester,
    ) async {
      await DraftStore(vault).save(YourNameRoute.draftId, <String, String>{
        YourNameRoute.firstNameKey: 'Maria',
        YourNameRoute.lastNameKey: 'Santos',
      });

      await tester.pumpWidget(app());
      await tester.pumpAndSettle();

      expect(find.text('Maria'), findsOneWidget);
      expect(find.text('Santos'), findsOneWidget);
    });

    testWidgets('an empty store opens empty fields, not an error', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app());
      await tester.pumpAndSettle();

      // Four since the Client asked for the optional middle name and suffix, to match
      // `apps/web` (`WN-100`).
      expect(find.byType(QTextField), findsNWidgets(4));
      for (final TextField field in tester.widgetList<TextField>(
        find.byType(TextField),
      )) {
        expect(field.controller?.text, isEmpty);
      }
    });

    testWidgets('the draft lands in FND-6\'s namespace, not AUTH-1\'s', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app());
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField).first, 'Juan');
      await tester.pumpAndSettle();

      expect(vault.values.keys.single, startsWith('draft_'));
    });
  });
}
