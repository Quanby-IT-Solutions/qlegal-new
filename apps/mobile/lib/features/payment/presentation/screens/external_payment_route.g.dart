// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'external_payment_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The proof upload and submission. Reachable because of BEN-1.

@ProviderFor(externalPaymentClient)
const externalPaymentClientProvider = ExternalPaymentClientProvider._();

/// The proof upload and submission. Reachable because of BEN-1.

final class ExternalPaymentClientProvider
    extends
        $FunctionalProvider<
          ExternalPaymentClient,
          ExternalPaymentClient,
          ExternalPaymentClient
        >
    with $Provider<ExternalPaymentClient> {
  /// The proof upload and submission. Reachable because of BEN-1.
  const ExternalPaymentClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'externalPaymentClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$externalPaymentClientHash();

  @$internal
  @override
  $ProviderElement<ExternalPaymentClient> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  ExternalPaymentClient create(Ref ref) {
    return externalPaymentClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ExternalPaymentClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ExternalPaymentClient>(value),
    );
  }
}

String _$externalPaymentClientHash() =>
    r'4f6b12a7c053b8bfe894ac9a9343c6fce5078de0';

/// The picker for the receipt. The documents feature's own implementation, so HEIC photos
/// are re-encoded the same way; a separate provider so a test can stand in for it without
/// touching the documents screens.

@ProviderFor(externalProofPicker)
const externalProofPickerProvider = ExternalProofPickerProvider._();

/// The picker for the receipt. The documents feature's own implementation, so HEIC photos
/// are re-encoded the same way; a separate provider so a test can stand in for it without
/// touching the documents screens.

final class ExternalProofPickerProvider
    extends $FunctionalProvider<DocumentPicker, DocumentPicker, DocumentPicker>
    with $Provider<DocumentPicker> {
  /// The picker for the receipt. The documents feature's own implementation, so HEIC photos
  /// are re-encoded the same way; a separate provider so a test can stand in for it without
  /// touching the documents screens.
  const ExternalProofPickerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'externalProofPickerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$externalProofPickerHash();

  @$internal
  @override
  $ProviderElement<DocumentPicker> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  DocumentPicker create(Ref ref) {
    return externalProofPicker(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DocumentPicker value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DocumentPicker>(value),
    );
  }
}

String _$externalProofPickerHash() =>
    r'83b5cc810f610ca5bf04afef493b72f465820608';

/// The photo-library pick for the receipt, offered first because a GCash, Maya or bank
/// app receipt is nearly always a screenshot. Its own provider for the same reason as
/// [externalProofPicker].

@ProviderFor(externalProofLibraryPicker)
const externalProofLibraryPickerProvider =
    ExternalProofLibraryPickerProvider._();

/// The photo-library pick for the receipt, offered first because a GCash, Maya or bank
/// app receipt is nearly always a screenshot. Its own provider for the same reason as
/// [externalProofPicker].

final class ExternalProofLibraryPickerProvider
    extends
        $FunctionalProvider<
          Future<DocumentChoice> Function(),
          Future<DocumentChoice> Function(),
          Future<DocumentChoice> Function()
        >
    with $Provider<Future<DocumentChoice> Function()> {
  /// The photo-library pick for the receipt, offered first because a GCash, Maya or bank
  /// app receipt is nearly always a screenshot. Its own provider for the same reason as
  /// [externalProofPicker].
  const ExternalProofLibraryPickerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'externalProofLibraryPickerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$externalProofLibraryPickerHash();

  @$internal
  @override
  $ProviderElement<Future<DocumentChoice> Function()> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  Future<DocumentChoice> Function() create(Ref ref) {
    return externalProofLibraryPicker(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(Future<DocumentChoice> Function() value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<Future<DocumentChoice> Function()>(
        value,
      ),
    );
  }
}

String _$externalProofLibraryPickerHash() =>
    r'fea2ad1f81f895f1fae02617db94162024b34ca3';
