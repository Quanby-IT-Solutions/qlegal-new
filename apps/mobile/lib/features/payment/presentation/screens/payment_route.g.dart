// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'payment_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The payment endpoints (WIR-15). Reachable because of BEN-1.
///
/// **The merchant configuration is still the Client's** (INT-06). The transport is real
/// now, so a gateway that is not configured comes back as a server failure rather than as
/// a refusing seam — which the screen already draws as "not available", not as an error
/// the user can retry into.

@ProviderFor(paymentClient)
const paymentClientProvider = PaymentClientProvider._();

/// The payment endpoints (WIR-15). Reachable because of BEN-1.
///
/// **The merchant configuration is still the Client's** (INT-06). The transport is real
/// now, so a gateway that is not configured comes back as a server failure rather than as
/// a refusing seam — which the screen already draws as "not available", not as an error
/// the user can retry into.

final class PaymentClientProvider
    extends
        $FunctionalProvider<
          HttpPaymentClient,
          HttpPaymentClient,
          HttpPaymentClient
        >
    with $Provider<HttpPaymentClient> {
  /// The payment endpoints (WIR-15). Reachable because of BEN-1.
  ///
  /// **The merchant configuration is still the Client's** (INT-06). The transport is real
  /// now, so a gateway that is not configured comes back as a server failure rather than as
  /// a refusing seam — which the screen already draws as "not available", not as an error
  /// the user can retry into.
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
  $ProviderElement<HttpPaymentClient> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  HttpPaymentClient create(Ref ref) {
    return paymentClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(HttpPaymentClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<HttpPaymentClient>(value),
    );
  }
}

String _$paymentClientHash() => r'31676aba9a184f54f2c85799bce8cc37a1f3d74c';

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
