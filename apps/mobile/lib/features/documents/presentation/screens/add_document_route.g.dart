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

/// **The limit is stated only when one is configured** — Annex E open item #8 owns the
/// client-facing size, and `UploadConstraints.undecided()` is what says so rather than
/// guessing. The type list is transcribed from the server's own bucket rules.

@ProviderFor(documentIntake)
const documentIntakeProvider = DocumentIntakeProvider._();

/// **The limit is stated only when one is configured** — Annex E open item #8 owns the
/// client-facing size, and `UploadConstraints.undecided()` is what says so rather than
/// guessing. The type list is transcribed from the server's own bucket rules.

final class DocumentIntakeProvider
    extends $FunctionalProvider<DocumentIntake, DocumentIntake, DocumentIntake>
    with $Provider<DocumentIntake> {
  /// **The limit is stated only when one is configured** — Annex E open item #8 owns the
  /// client-facing size, and `UploadConstraints.undecided()` is what says so rather than
  /// guessing. The type list is transcribed from the server's own bucket rules.
  const DocumentIntakeProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'documentIntakeProvider',
        isAutoDispose: false,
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

String _$documentIntakeHash() => r'cb798bee07a15915ea6f8b40b01fac2df1b4119e';
