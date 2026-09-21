// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'add_document_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The platform pickers (DOC-1).

@ProviderFor(documentPicker)
const documentPickerProvider = DocumentPickerProvider._();

/// The platform pickers (DOC-1).

final class DocumentPickerProvider
    extends $FunctionalProvider<DocumentPicker, DocumentPicker, DocumentPicker>
    with $Provider<DocumentPicker> {
  /// The platform pickers (DOC-1).
  const DocumentPickerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'documentPickerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$documentPickerHash();

  @$internal
  @override
  $ProviderElement<DocumentPicker> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  DocumentPicker create(Ref ref) {
    return documentPicker(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DocumentPicker value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DocumentPicker>(value),
    );
  }
}

String _$documentPickerHash() => r'b3e3a66c27c4c16a37f5866207edaf3b137a3894';

/// The aggregate upload cap and its paid upgrades (NPR-1).

@ProviderFor(uploadLimitClient)
const uploadLimitClientProvider = UploadLimitClientProvider._();

/// The aggregate upload cap and its paid upgrades (NPR-1).

final class UploadLimitClientProvider
    extends
        $FunctionalProvider<
          UploadLimitClient,
          UploadLimitClient,
          UploadLimitClient
        >
    with $Provider<UploadLimitClient> {
  /// The aggregate upload cap and its paid upgrades (NPR-1).
  const UploadLimitClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'uploadLimitClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$uploadLimitClientHash();

  @$internal
  @override
  $ProviderElement<UploadLimitClient> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  UploadLimitClient create(Ref ref) {
    return uploadLimitClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(UploadLimitClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<UploadLimitClient>(value),
    );
  }
}

String _$uploadLimitClientHash() => r'1466e464b03249955ae64e67d9524888df9c136e';

/// What the server says this client's aggregate cap is (NPR-1).
///
/// **Refuses nothing when it cannot be read.** A status that fails to load leaves
/// `aggregateMaxBytes` null, so the client uploads and the server enforces its own cap —
/// which is the same outcome as before this existed. Guessing a cap here would refuse
/// uploads the server would have taken.

@ProviderFor(uploadLimitStatus)
const uploadLimitStatusProvider = UploadLimitStatusProvider._();

/// What the server says this client's aggregate cap is (NPR-1).
///
/// **Refuses nothing when it cannot be read.** A status that fails to load leaves
/// `aggregateMaxBytes` null, so the client uploads and the server enforces its own cap —
/// which is the same outcome as before this existed. Guessing a cap here would refuse
/// uploads the server would have taken.

final class UploadLimitStatusProvider
    extends
        $FunctionalProvider<
          AsyncValue<UploadLimitStatus>,
          UploadLimitStatus,
          FutureOr<UploadLimitStatus>
        >
    with
        $FutureModifier<UploadLimitStatus>,
        $FutureProvider<UploadLimitStatus> {
  /// What the server says this client's aggregate cap is (NPR-1).
  ///
  /// **Refuses nothing when it cannot be read.** A status that fails to load leaves
  /// `aggregateMaxBytes` null, so the client uploads and the server enforces its own cap —
  /// which is the same outcome as before this existed. Guessing a cap here would refuse
  /// uploads the server would have taken.
  const UploadLimitStatusProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'uploadLimitStatusProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$uploadLimitStatusHash();

  @$internal
  @override
  $FutureProviderElement<UploadLimitStatus> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<UploadLimitStatus> create(Ref ref) {
    return uploadLimitStatus(ref);
  }
}

String _$uploadLimitStatusHash() => r'ee2a39dab9d0d78a69dd86511c089f5c65832bfa';

/// **The per-file limit is stated only when one is configured** — Annex E open item #8 owns
/// the client-facing size, and `UploadConstraints.undecided()` is what says so rather than
/// guessing. The type list is transcribed from the server's own bucket rules.
///
/// **The aggregate cap is the server's and is applied** (NPR-1). That one the contract does
/// decide, the create route enforces it, and the client may pay to raise it — so refusing
/// before the upload spends the user's data is the honest thing to do.

@ProviderFor(documentIntake)
const documentIntakeProvider = DocumentIntakeProvider._();

/// **The per-file limit is stated only when one is configured** — Annex E open item #8 owns
/// the client-facing size, and `UploadConstraints.undecided()` is what says so rather than
/// guessing. The type list is transcribed from the server's own bucket rules.
///
/// **The aggregate cap is the server's and is applied** (NPR-1). That one the contract does
/// decide, the create route enforces it, and the client may pay to raise it — so refusing
/// before the upload spends the user's data is the honest thing to do.

final class DocumentIntakeProvider
    extends $FunctionalProvider<DocumentIntake, DocumentIntake, DocumentIntake>
    with $Provider<DocumentIntake> {
  /// **The per-file limit is stated only when one is configured** — Annex E open item #8 owns
  /// the client-facing size, and `UploadConstraints.undecided()` is what says so rather than
  /// guessing. The type list is transcribed from the server's own bucket rules.
  ///
  /// **The aggregate cap is the server's and is applied** (NPR-1). That one the contract does
  /// decide, the create route enforces it, and the client may pay to raise it — so refusing
  /// before the upload spends the user's data is the honest thing to do.
  const DocumentIntakeProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'documentIntakeProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$documentIntakeHash();

  @$internal
  @override
  $ProviderElement<DocumentIntake> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  DocumentIntake create(Ref ref) {
    return documentIntake(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DocumentIntake value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DocumentIntake>(value),
    );
  }
}

String _$documentIntakeHash() => r'cdd1d06ddcbd7b784fcdb593dc4870b72945da14';
