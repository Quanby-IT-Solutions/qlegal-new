// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'invitation_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Resolves invitation tokens. Proposed rather than transcribed — no such endpoint exists
/// (INT-07, `WN-048`).

@ProviderFor(invitationClient)
const invitationClientProvider = InvitationClientProvider._();

/// Resolves invitation tokens. Proposed rather than transcribed — no such endpoint exists
/// (INT-07, `WN-048`).

final class InvitationClientProvider
    extends
        $FunctionalProvider<
          InvitationClient,
          InvitationClient,
          InvitationClient
        >
    with $Provider<InvitationClient> {
  /// Resolves invitation tokens. Proposed rather than transcribed — no such endpoint exists
  /// (INT-07, `WN-048`).
  const InvitationClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'invitationClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$invitationClientHash();

  @$internal
  @override
  $ProviderElement<InvitationClient> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  InvitationClient create(Ref ref) {
    return invitationClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(InvitationClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<InvitationClient>(value),
    );
  }
}

String _$invitationClientHash() => r'e336ac68e67561872809d1d898b22d810cbd0ed0';
