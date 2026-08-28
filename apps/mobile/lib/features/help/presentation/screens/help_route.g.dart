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

/// Messaging a person at QLegal (WIR-19). Reachable because of BEN-1.

@ProviderFor(supportMessages)
const supportMessagesProvider = SupportMessagesProvider._();

/// Messaging a person at QLegal (WIR-19). Reachable because of BEN-1.

final class SupportMessagesProvider
    extends
        $FunctionalProvider<SupportMessages, SupportMessages, SupportMessages>
    with $Provider<SupportMessages> {
  /// Messaging a person at QLegal (WIR-19). Reachable because of BEN-1.
  const SupportMessagesProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'supportMessagesProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$supportMessagesHash();

  @$internal
  @override
  $ProviderElement<SupportMessages> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  SupportMessages create(Ref ref) {
    return supportMessages(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SupportMessages value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SupportMessages>(value),
    );
  }
}

String _$supportMessagesHash() => r'71949b92ae439bb137b6195dfe343f27c82e67e6';

/// Who is available to message right now.
///
/// **Asked, never assumed.** FR-SUP-01's criterion is that the chat control is never drawn
/// as available when it is not, and an empty support roster is a real state — a Sunday
/// evening, a team offline. Failing to ask is treated the same as nobody being there: the
/// hotline still works and is on the same screen.

@ProviderFor(supportPeers)
const supportPeersProvider = SupportPeersProvider._();

/// Who is available to message right now.
///
/// **Asked, never assumed.** FR-SUP-01's criterion is that the chat control is never drawn
/// as available when it is not, and an empty support roster is a real state — a Sunday
/// evening, a team offline. Failing to ask is treated the same as nobody being there: the
/// hotline still works and is on the same screen.

final class SupportPeersProvider
    extends
        $FunctionalProvider<
          AsyncValue<List<SupportPeer>>,
          List<SupportPeer>,
          FutureOr<List<SupportPeer>>
        >
    with
        $FutureModifier<List<SupportPeer>>,
        $FutureProvider<List<SupportPeer>> {
  /// Who is available to message right now.
  ///
  /// **Asked, never assumed.** FR-SUP-01's criterion is that the chat control is never drawn
  /// as available when it is not, and an empty support roster is a real state — a Sunday
  /// evening, a team offline. Failing to ask is treated the same as nobody being there: the
  /// hotline still works and is on the same screen.
  const SupportPeersProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'supportPeersProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$supportPeersHash();

  @$internal
  @override
  $FutureProviderElement<List<SupportPeer>> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<List<SupportPeer>> create(Ref ref) {
    return supportPeers(ref);
  }
}

String _$supportPeersHash() => r'f05259df458718d4217b4ee08e70a025141537b9';
