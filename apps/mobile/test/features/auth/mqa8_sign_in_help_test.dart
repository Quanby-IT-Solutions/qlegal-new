import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';

class _Offline implements AuthClient {
  @override
  Future<Session> issue({
    required String email,
    required String password,
  }) async => throw FailureMapper.of(FailureKind.offline);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// MQA-8 (PAL-183, 2026-10-22): sign-in reports its failures to SF-29, and an offline
/// failure's card no longer restates the connectivity banner.
///
/// Seen on the emulator: three offline sign-in failures and no help banner, because no
/// screen ever called `recordFailure`; and every offline failure read twice, banner and
/// card saying the same thing.
void main() {
  late ProviderContainer container;

  Future<void> pump(WidgetTester tester) async {
    // Tall enough that the failure card does not push Sign in off the surface.
    await tester.binding.setSurfaceSize(const Size(402, 1400));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    container = ProviderContainer(
      overrides: [authClientProvider.overrideWithValue(_Offline())],
    );
    addTearDown(container.dispose);
    // Watched, as `SupportScope` watches it in the app; unwatched, the auto-dispose
    // controller would forget each failure between reads.
    container.listen(shouldOfferProactiveHelpProvider, (_, _) {});
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: const LoginScreen(),
        ),
      ),
    );
    await tester.pump();
    await tester.enterText(find.byType(TextField).first, 'juan@example.ph');
    await tester.enterText(find.byType(TextField).last, 'NotARealPass1');
  }

  Future<void> signIn(WidgetTester tester) async {
    await tester.ensureVisible(find.byKey(const Key('login-primary')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('login-primary')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
  }

  testWidgets('MQA8-S01: help is offered after the second failed sign-in, not '
      'the first', (WidgetTester tester) async {
    await pump(tester);

    await signIn(tester);
    expect(container.read(shouldOfferProactiveHelpProvider), isFalse);

    await signIn(tester);
    expect(container.read(shouldOfferProactiveHelpProvider), isTrue);
    expect(
      container.read(supportContextControllerProvider).failedStepId,
      'sign_in',
    );
  });

  testWidgets(
    'MQA8-S02: the offline card names what to do, not the condition',
    (WidgetTester tester) async {
      await pump(tester);
      await signIn(tester);

      expect(find.text('This needs a connection'), findsOneWidget);
      expect(
        find.textContaining("Try again once you're back online."),
        findsOneWidget,
      );
      expect(find.textContaining("We can't reach our service"), findsNothing);
      expect(
        find.textContaining('Nothing you entered has been lost'),
        findsNothing,
      );
    },
  );
}
