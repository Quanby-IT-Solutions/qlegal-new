// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'help_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The support-ticket transport (WIR-4). **A real one** — `POST /tickets` is anonymous and
/// its handler reads only the request body, verified by reading the handler rather than the
/// decorator (`WN-069`).

@ProviderFor(supportTickets)
const supportTicketsProvider = SupportTicketsProvider._();

/// The support-ticket transport (WIR-4). **A real one** — `POST /tickets` is anonymous and
/// its handler reads only the request body, verified by reading the handler rather than the
/// decorator (`WN-069`).

final class SupportTicketsProvider
    extends $FunctionalProvider<SupportTickets, SupportTickets, SupportTickets>
    with $Provider<SupportTickets> {
  /// The support-ticket transport (WIR-4). **A real one** — `POST /tickets` is anonymous and
  /// its handler reads only the request body, verified by reading the handler rather than the
  /// decorator (`WN-069`).
  const SupportTicketsProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'supportTicketsProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$supportTicketsHash();

  @$internal
  @override
  $ProviderElement<SupportTickets> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  SupportTickets create(Ref ref) {
    return supportTickets(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SupportTickets value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SupportTickets>(value),
    );
  }
}

String _$supportTicketsHash() => r'40601b9022d7410c8364e7ecaf5c47eef6bfbedf';
