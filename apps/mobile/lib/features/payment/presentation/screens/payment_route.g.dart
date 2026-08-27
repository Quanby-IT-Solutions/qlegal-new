// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'payment_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The payment endpoints. Refuses until the transport (`R-01`) and the merchant
/// configuration (INT-06) exist — two different gaps, and only one of them is ours.

@ProviderFor(paymentClient)
const paymentClientProvider = PaymentClientProvider._();

/// The payment endpoints. Refuses until the transport (`R-01`) and the merchant
/// configuration (INT-06) exist — two different gaps, and only one of them is ours.

final class PaymentClientProvider
    extends $FunctionalProvider<PaymentClient, PaymentClient, PaymentClient>
    with $Provider<PaymentClient> {
  /// The payment endpoints. Refuses until the transport (`R-01`) and the merchant
  /// configuration (INT-06) exist — two different gaps, and only one of them is ours.
  const PaymentClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'paymentClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$paymentClientHash();

  @$internal
  @override
  $ProviderElement<PaymentClient> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  PaymentClient create(Ref ref) {
    return paymentClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(PaymentClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<PaymentClient>(value),
    );
  }
}

String _$paymentClientHash() => r'215d5e76bf1bc13ccbe98386810412f2f31aad4f';

/// One guard per app run, so a payment that succeeded stays un-submittable even if the
/// user navigates back to the screen (FR-REQ-07).

@ProviderFor(paymentSubmissionGuard)
const paymentSubmissionGuardProvider = PaymentSubmissionGuardProvider._();

/// One guard per app run, so a payment that succeeded stays un-submittable even if the
/// user navigates back to the screen (FR-REQ-07).

final class PaymentSubmissionGuardProvider
    extends
        $FunctionalProvider<
          PaymentSubmissionGuard,
          PaymentSubmissionGuard,
          PaymentSubmissionGuard
        >
    with $Provider<PaymentSubmissionGuard> {
  /// One guard per app run, so a payment that succeeded stays un-submittable even if the
  /// user navigates back to the screen (FR-REQ-07).
  const PaymentSubmissionGuardProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'paymentSubmissionGuardProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$paymentSubmissionGuardHash();

  @$internal
  @override
  $ProviderElement<PaymentSubmissionGuard> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  PaymentSubmissionGuard create(Ref ref) {
    return paymentSubmissionGuard(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(PaymentSubmissionGuard value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<PaymentSubmissionGuard>(value),
    );
  }
}

String _$paymentSubmissionGuardHash() =>
    r'96ac1cfc78ff381661efa531c26fdeee602340b8';
