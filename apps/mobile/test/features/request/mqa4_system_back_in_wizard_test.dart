import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// MQA-4 (PAL-179), 2026-10-29: Android's Back inside the request wizard closed the app.
///
/// Walked on the emulator: Home, Get started, Notarization, Continue, a photo added on
/// step 2, then the system Back. The launcher came up (the draft survived). The steps are
/// state inside one route, and Home opens the wizard with `go`, so there was nothing to
/// pop; only the on-screen arrow stepped back.
void main() {
  const UserProfile verified = UserProfile(
    id: 'u1',
    name: 'Maria Santos',
    email: 'maria@example.ph',
    identityStatus: IdentityStatus.verified,
    // FLOW-1: the wizard asks for a number first when the profile has none.
    phone: '+639171234567',
  );

  Future<ProviderContainer> pumpWizard(
    WidgetTester tester, {
    RequestDraft? seeded,
  }) async {
    final InMemorySecureStore vault = InMemorySecureStore();
    if (seeded != null) {
      vault.values[DraftStore.keyFor(RequestDraftController.draftId)] =
          jsonEncode(seeded.toDraftValues());
    }

    final ProviderContainer container = ProviderContainer(
      overrides: [
        draftSecureStorageProvider.overrideWithValue(vault),
        currentProfileProvider.overrideWith((Ref ref) async => verified),
      ],
    );
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: const RequestWizardRoute(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return container;
  }

  Future<void> tapAction(WidgetTester tester, Key key) async {
    final Finder action = find.byKey(key);
    await tester.ensureVisible(action);
    await tester.pumpAndSettle();
    await tester.tap(action);
    await tester.pumpAndSettle();
  }

  testWidgets('the system Back on step 2 returns to step 1', (
    WidgetTester tester,
  ) async {
    await pumpWizard(tester);
    await tapAction(tester, const Key('request-purpose-option-notarization'));
    await tapAction(tester, const Key('request-purpose-continue'));
    expect(
      find.byKey(const Key('request-purpose-option-notarization')),
      findsNothing,
    );

    final bool handled = await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();

    expect(handled, isTrue, reason: 'not handled means the app closes');
    expect(
      find.byKey(const Key('request-purpose-option-notarization')),
      findsOneWidget,
    );
  });
}
