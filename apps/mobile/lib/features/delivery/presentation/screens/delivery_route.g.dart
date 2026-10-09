// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'delivery_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The vault the delivery drawer sits in (SEC-05).

@ProviderFor(deliveryStorage)
const deliveryStorageProvider = DeliveryStorageProvider._();

/// The vault the delivery drawer sits in (SEC-05).

final class DeliveryStorageProvider
    extends
        $FunctionalProvider<
          SecureKeyValueStore,
          SecureKeyValueStore,
          SecureKeyValueStore
        >
    with $Provider<SecureKeyValueStore> {
  /// The vault the delivery drawer sits in (SEC-05).
  const DeliveryStorageProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'deliveryStorageProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$deliveryStorageHash();

  @$internal
  @override
  $ProviderElement<SecureKeyValueStore> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  SecureKeyValueStore create(Ref ref) {
    return deliveryStorage(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SecureKeyValueStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SecureKeyValueStore>(value),
    );
  }
}

String _$deliveryStorageHash() => r'f48d669e25c3123800eb446b88d2951dc4233547';

@ProviderFor(deliveryStore)
const deliveryStoreProvider = DeliveryStoreProvider._();

final class DeliveryStoreProvider
    extends $FunctionalProvider<DeliveryStore, DeliveryStore, DeliveryStore>
    with $Provider<DeliveryStore> {
  const DeliveryStoreProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'deliveryStoreProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$deliveryStoreHash();

  @$internal
  @override
  $ProviderElement<DeliveryStore> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  DeliveryStore create(Ref ref) {
    return deliveryStore(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DeliveryStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DeliveryStore>(value),
    );
  }
}

String _$deliveryStoreHash() => r'a8e86aa82f2df27f207cb9bcaee26acf13ece67c';

/// The registry check (FR-DEL-04). **A real client** — `POST /verify/document` is
/// anonymous, so `R-01` does not reach it.

@ProviderFor(documentVerifier)
const documentVerifierProvider = DocumentVerifierProvider._();

/// The registry check (FR-DEL-04). **A real client** — `POST /verify/document` is
/// anonymous, so `R-01` does not reach it.

final class DocumentVerifierProvider
    extends
        $FunctionalProvider<
          DocumentVerifier,
          DocumentVerifier,
          DocumentVerifier
        >
    with $Provider<DocumentVerifier> {
  /// The registry check (FR-DEL-04). **A real client** — `POST /verify/document` is
  /// anonymous, so `R-01` does not reach it.
  const DocumentVerifierProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'documentVerifierProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$documentVerifierHash();

  @$internal
  @override
  $ProviderElement<DocumentVerifier> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  DocumentVerifier create(Ref ref) {
    return documentVerifier(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DocumentVerifier value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DocumentVerifier>(value),
    );
  }
}

String _$documentVerifierHash() => r'88bd684c2d64a4154342f771efa27fec486792a0';

/// The commission check behind the seal's own QR. Anonymous for the same reason the
/// document check is: the person holding a printed instrument is not signed in.

@ProviderFor(enpCommissionVerifier)
const enpCommissionVerifierProvider = EnpCommissionVerifierProvider._();

/// The commission check behind the seal's own QR. Anonymous for the same reason the
/// document check is: the person holding a printed instrument is not signed in.

final class EnpCommissionVerifierProvider
    extends
        $FunctionalProvider<
          EnpCommissionVerifier,
          EnpCommissionVerifier,
          EnpCommissionVerifier
        >
    with $Provider<EnpCommissionVerifier> {
  /// The commission check behind the seal's own QR. Anonymous for the same reason the
  /// document check is: the person holding a printed instrument is not signed in.
  const EnpCommissionVerifierProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'enpCommissionVerifierProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$enpCommissionVerifierHash();

  @$internal
  @override
  $ProviderElement<EnpCommissionVerifier> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  EnpCommissionVerifier create(Ref ref) {
    return enpCommissionVerifier(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(EnpCommissionVerifier value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<EnpCommissionVerifier>(value),
    );
  }
}

String _$enpCommissionVerifierHash() =>
    r'4fb3c422f2851ce383cca9168f6fb79c87f865bb';

/// Saving the sealed PDF (WIR-20). Reachable because of BEN-1.
///
/// Writes into the **application support** directory rather than documents: on iOS the
/// documents directory is exposed to the Files app and included in iCloud backups, and a
/// notarised instrument belongs in neither (SEC-05).

@ProviderFor(notarizedDocumentDownloader)
const notarizedDocumentDownloaderProvider =
    NotarizedDocumentDownloaderProvider._();

/// Saving the sealed PDF (WIR-20). Reachable because of BEN-1.
///
/// Writes into the **application support** directory rather than documents: on iOS the
/// documents directory is exposed to the Files app and included in iCloud backups, and a
/// notarised instrument belongs in neither (SEC-05).

final class NotarizedDocumentDownloaderProvider
    extends
        $FunctionalProvider<
          NotarizedDocumentDownloader,
          NotarizedDocumentDownloader,
          NotarizedDocumentDownloader
        >
    with $Provider<NotarizedDocumentDownloader> {
  /// Saving the sealed PDF (WIR-20). Reachable because of BEN-1.
  ///
  /// Writes into the **application support** directory rather than documents: on iOS the
  /// documents directory is exposed to the Files app and included in iCloud backups, and a
  /// notarised instrument belongs in neither (SEC-05).
  const NotarizedDocumentDownloaderProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'notarizedDocumentDownloaderProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$notarizedDocumentDownloaderHash();

  @$internal
  @override
  $ProviderElement<NotarizedDocumentDownloader> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  NotarizedDocumentDownloader create(Ref ref) {
    return notarizedDocumentDownloader(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(NotarizedDocumentDownloader value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<NotarizedDocumentDownloader>(value),
    );
  }
}

String _$notarizedDocumentDownloaderHash() =>
    r'7c7cb108929bc81338820c5f1c51673cb6ffdfbe';

/// The OS share sheet (WIR-20).

@ProviderFor(shareSheet)
const shareSheetProvider = ShareSheetProvider._();

/// The OS share sheet (WIR-20).

final class ShareSheetProvider
    extends $FunctionalProvider<ShareSheet, ShareSheet, ShareSheet>
    with $Provider<ShareSheet> {
  /// The OS share sheet (WIR-20).
  const ShareSheetProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'shareSheetProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$shareSheetHash();

  @$internal
  @override
  $ProviderElement<ShareSheet> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  ShareSheet create(Ref ref) {
    return shareSheet(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ShareSheet value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ShareSheet>(value),
    );
  }
}

String _$shareSheetHash() => r'28c0f0aa327708f416dd75cf8448cc8becd1dc6d';

/// The system clipboard (FR-DEL-04).
///
/// Unlike the other seams this one is genuinely available: `Clipboard` is in the Flutter
/// SDK and needs no plugin, no configuration and no session. Copying the verification code
/// therefore works today, which matters — with download and share unreachable, the code is
/// the only thing a user can actually pass to someone else.

@ProviderFor(clipboardWriter)
const clipboardWriterProvider = ClipboardWriterProvider._();

/// The system clipboard (FR-DEL-04).
///
/// Unlike the other seams this one is genuinely available: `Clipboard` is in the Flutter
/// SDK and needs no plugin, no configuration and no session. Copying the verification code
/// therefore works today, which matters — with download and share unreachable, the code is
/// the only thing a user can actually pass to someone else.

final class ClipboardWriterProvider
    extends
        $FunctionalProvider<ClipboardWriter, ClipboardWriter, ClipboardWriter>
    with $Provider<ClipboardWriter> {
  /// The system clipboard (FR-DEL-04).
  ///
  /// Unlike the other seams this one is genuinely available: `Clipboard` is in the Flutter
  /// SDK and needs no plugin, no configuration and no session. Copying the verification code
  /// therefore works today, which matters — with download and share unreachable, the code is
  /// the only thing a user can actually pass to someone else.
  const ClipboardWriterProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'clipboardWriterProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$clipboardWriterHash();

  @$internal
  @override
  $ProviderElement<ClipboardWriter> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  ClipboardWriter create(Ref ref) {
    return clipboardWriter(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ClipboardWriter value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ClipboardWriter>(value),
    );
  }
}

String _$clipboardWriterHash() => r'99964d388a84f4b884014ba8da24e68e0939d0d1';

/// The delivered documents, readable offline (FR-DEL-05, NFR-OFF-04).

@ProviderFor(DeliveredDocuments)
const deliveredDocumentsProvider = DeliveredDocumentsProvider._();

/// The delivered documents, readable offline (FR-DEL-05, NFR-OFF-04).
final class DeliveredDocumentsProvider
    extends
        $AsyncNotifierProvider<DeliveredDocuments, List<NotarizedDocument>> {
  /// The delivered documents, readable offline (FR-DEL-05, NFR-OFF-04).
  const DeliveredDocumentsProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'deliveredDocumentsProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$deliveredDocumentsHash();

  @$internal
  @override
  DeliveredDocuments create() => DeliveredDocuments();
}

String _$deliveredDocumentsHash() =>
    r'9ec7db613acff522536fbc4cc5d048e73a622cd7';

/// The delivered documents, readable offline (FR-DEL-05, NFR-OFF-04).

abstract class _$DeliveredDocuments
    extends $AsyncNotifier<List<NotarizedDocument>> {
  FutureOr<List<NotarizedDocument>> build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref =
        this.ref
            as $Ref<
              AsyncValue<List<NotarizedDocument>>,
              List<NotarizedDocument>
            >;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<
                AsyncValue<List<NotarizedDocument>>,
                List<NotarizedDocument>
              >,
              AsyncValue<List<NotarizedDocument>>,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// One document's verification state (FR-DEL-04).

@ProviderFor(DocumentVerification)
const documentVerificationProvider = DocumentVerificationFamily._();

/// One document's verification state (FR-DEL-04).
final class DocumentVerificationProvider
    extends $NotifierProvider<DocumentVerification, VerificationResult?> {
  /// One document's verification state (FR-DEL-04).
  const DocumentVerificationProvider._({
    required DocumentVerificationFamily super.from,
    required String super.argument,
  }) : super(
         retry: null,
         name: r'documentVerificationProvider',
         isAutoDispose: false,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$documentVerificationHash();

  @override
  String toString() {
    return r'documentVerificationProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  DocumentVerification create() => DocumentVerification();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(VerificationResult? value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<VerificationResult?>(value),
    );
  }

  @override
  bool operator ==(Object other) {
    return other is DocumentVerificationProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$documentVerificationHash() =>
    r'fd76e64261e0ec24d69fec159d28b0c76cc87578';

/// One document's verification state (FR-DEL-04).

final class DocumentVerificationFamily extends $Family
    with
        $ClassFamilyOverride<
          DocumentVerification,
          VerificationResult?,
          VerificationResult?,
          VerificationResult?,
          String
        > {
  const DocumentVerificationFamily._()
    : super(
        retry: null,
        name: r'documentVerificationProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: false,
      );

  /// One document's verification state (FR-DEL-04).

  DocumentVerificationProvider call(String code) =>
      DocumentVerificationProvider._(argument: code, from: this);

  @override
  String toString() => r'documentVerificationProvider';
}

/// One document's verification state (FR-DEL-04).

abstract class _$DocumentVerification extends $Notifier<VerificationResult?> {
  late final _$args = ref.$arg as String;
  String get code => _$args;

  VerificationResult? build(String code);
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build(_$args);
    final ref = this.ref as $Ref<VerificationResult?, VerificationResult?>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<VerificationResult?, VerificationResult?>,
              VerificationResult?,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}
