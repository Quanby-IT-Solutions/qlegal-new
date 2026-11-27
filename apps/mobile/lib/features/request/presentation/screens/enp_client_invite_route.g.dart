// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'enp_client_invite_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The invite transport. **A real one** — the contract declares `resolve` with `security:
/// []` and the controller carries `@AllowAnonymous()`, so a stranger with a camera gets a
/// real answer, which is the only way a QR a notary hands out can work.

@ProviderFor(enpClientInviteClient)
const enpClientInviteClientProvider = EnpClientInviteClientProvider._();

/// The invite transport. **A real one** — the contract declares `resolve` with `security:
/// []` and the controller carries `@AllowAnonymous()`, so a stranger with a camera gets a
/// real answer, which is the only way a QR a notary hands out can work.

final class EnpClientInviteClientProvider
    extends
        $FunctionalProvider<
          EnpClientInviteClient,
          EnpClientInviteClient,
          EnpClientInviteClient
        >
    with $Provider<EnpClientInviteClient> {
  /// The invite transport. **A real one** — the contract declares `resolve` with `security:
  /// []` and the controller carries `@AllowAnonymous()`, so a stranger with a camera gets a
  /// real answer, which is the only way a QR a notary hands out can work.
  const EnpClientInviteClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'enpClientInviteClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$enpClientInviteClientHash();

  @$internal
  @override
  $ProviderElement<EnpClientInviteClient> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  EnpClientInviteClient create(Ref ref) {
    return enpClientInviteClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(EnpClientInviteClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<EnpClientInviteClient>(value),
    );
  }
}

String _$enpClientInviteClientHash() =>
    r'73dcc35a71d51c70e4dc8d03b91dc3021d0cc30a';

/// Resolves one token. Keyed on the token so a second QR never shows the first's notary.

@ProviderFor(resolvedEnpClientInvite)
const resolvedEnpClientInviteProvider = ResolvedEnpClientInviteFamily._();

/// Resolves one token. Keyed on the token so a second QR never shows the first's notary.

final class ResolvedEnpClientInviteProvider
    extends
        $FunctionalProvider<
          AsyncValue<ResolvedEnpClientInvite>,
          ResolvedEnpClientInvite,
          FutureOr<ResolvedEnpClientInvite>
        >
    with
        $FutureModifier<ResolvedEnpClientInvite>,
        $FutureProvider<ResolvedEnpClientInvite> {
  /// Resolves one token. Keyed on the token so a second QR never shows the first's notary.
  const ResolvedEnpClientInviteProvider._({
    required ResolvedEnpClientInviteFamily super.from,
    required String? super.argument,
  }) : super(
         retry: null,
         name: r'resolvedEnpClientInviteProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$resolvedEnpClientInviteHash();

  @override
  String toString() {
    return r'resolvedEnpClientInviteProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<ResolvedEnpClientInvite> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<ResolvedEnpClientInvite> create(Ref ref) {
    final argument = this.argument as String?;
    return resolvedEnpClientInvite(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is ResolvedEnpClientInviteProvider &&
        other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$resolvedEnpClientInviteHash() =>
    r'e1bb0d7ab448733c85eb6fa6ee6b8f54ad76cd19';

/// Resolves one token. Keyed on the token so a second QR never shows the first's notary.

final class ResolvedEnpClientInviteFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<ResolvedEnpClientInvite>, String?> {
  const ResolvedEnpClientInviteFamily._()
    : super(
        retry: null,
        name: r'resolvedEnpClientInviteProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// Resolves one token. Keyed on the token so a second QR never shows the first's notary.

  ResolvedEnpClientInviteProvider call(String? token) =>
      ResolvedEnpClientInviteProvider._(argument: token, from: this);

  @override
  String toString() => r'resolvedEnpClientInviteProvider';
}
