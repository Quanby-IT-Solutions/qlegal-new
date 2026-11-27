// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'help_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Messaging a person at QLegal (WIR-19). Reachable because of BEN-1.

@ProviderFor(qChat)
const qChatProvider = QChatProvider._();

/// Messaging a person at QLegal (WIR-19). Reachable because of BEN-1.

final class QChatProvider extends $FunctionalProvider<QChat, QChat, QChat>
    with $Provider<QChat> {
  /// Messaging a person at QLegal (WIR-19). Reachable because of BEN-1.
  const QChatProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'qChatProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$qChatHash();

  @$internal
  @override
  $ProviderElement<QChat> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  QChat create(Ref ref) {
    return qChat(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(QChat value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<QChat>(value),
    );
  }
}

String _$qChatHash() => r'948861f0e1a0064ef64fadd98ddb4ed27f34bea8';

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
          AsyncValue<List<DmPeer>>,
          List<DmPeer>,
          FutureOr<List<DmPeer>>
        >
    with $FutureModifier<List<DmPeer>>, $FutureProvider<List<DmPeer>> {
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
  $FutureProviderElement<List<DmPeer>> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<List<DmPeer>> create(Ref ref) {
    return supportPeers(ref);
  }
}

String _$supportPeersHash() => r'2b3c61ee02eccc7e61ee4e6a98b0820adc29e7ab';
