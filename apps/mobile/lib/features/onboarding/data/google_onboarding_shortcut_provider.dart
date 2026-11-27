import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/data/google_onboarding_shortcut.dart';

part 'google_onboarding_shortcut_provider.g.dart';

/// The Google shortcut, assembled from AUTH-1's pieces (`WN-093`).
///
/// A provider rather than a construction in each route, so ONB-4 and ONB-5 cannot end up
/// holding differently-wired copies of the same flow — and so a test overrides one thing
/// rather than four.
@Riverpod(keepAlive: true)
GoogleOnboardingShortcut googleOnboardingShortcut(Ref ref) =>
    GoogleOnboardingShortcut(
      identity: ref.watch(googleIdentityProviderProvider),
      authClient: ref.watch(authClientProvider),
      session: ref.watch(sessionControllerProvider),
      drafts: ref.watch(draftStoreProvider),
    );
