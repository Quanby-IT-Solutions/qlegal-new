// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'google_onboarding_shortcut_provider.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The Google shortcut, assembled from AUTH-1's pieces (`WN-093`).
///
/// A provider rather than a construction in each route, so ONB-4 and ONB-5 cannot end up
/// holding differently-wired copies of the same flow — and so a test overrides one thing
/// rather than four.

@ProviderFor(googleOnboardingShortcut)
const googleOnboardingShortcutProvider = GoogleOnboardingShortcutProvider._();

/// The Google shortcut, assembled from AUTH-1's pieces (`WN-093`).
///
/// A provider rather than a construction in each route, so ONB-4 and ONB-5 cannot end up
/// holding differently-wired copies of the same flow — and so a test overrides one thing
/// rather than four.

final class GoogleOnboardingShortcutProvider
    extends
        $FunctionalProvider<
          GoogleOnboardingShortcut,
          GoogleOnboardingShortcut,
          GoogleOnboardingShortcut
        >
    with $Provider<GoogleOnboardingShortcut> {
  /// The Google shortcut, assembled from AUTH-1's pieces (`WN-093`).
  ///
  /// A provider rather than a construction in each route, so ONB-4 and ONB-5 cannot end up
  /// holding differently-wired copies of the same flow — and so a test overrides one thing
  /// rather than four.
  const GoogleOnboardingShortcutProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'googleOnboardingShortcutProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$googleOnboardingShortcutHash();

  @$internal
  @override
  $ProviderElement<GoogleOnboardingShortcut> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  GoogleOnboardingShortcut create(Ref ref) {
    return googleOnboardingShortcut(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(GoogleOnboardingShortcut value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<GoogleOnboardingShortcut>(value),
    );
  }
}

String _$googleOnboardingShortcutHash() =>
    r'da629d4484e1db75745e86a6146d35c5bd5a19b8';
