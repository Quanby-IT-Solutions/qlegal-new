// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'document_list_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The vault the cached list sits in. Its own provider so tests can substitute one and so
/// the namespace separation from AUTH-1's `auth_` keys stays visible (SEC-02).

@ProviderFor(documentCacheStorage)
const documentCacheStorageProvider = DocumentCacheStorageProvider._();

/// The vault the cached list sits in. Its own provider so tests can substitute one and so
/// the namespace separation from AUTH-1's `auth_` keys stays visible (SEC-02).

final class DocumentCacheStorageProvider
    extends
        $FunctionalProvider<
          SecureKeyValueStore,
          SecureKeyValueStore,
          SecureKeyValueStore
        >
    with $Provider<SecureKeyValueStore> {
  /// The vault the cached list sits in. Its own provider so tests can substitute one and so
  /// the namespace separation from AUTH-1's `auth_` keys stays visible (SEC-02).
  const DocumentCacheStorageProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'documentCacheStorageProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$documentCacheStorageHash();

  @$internal
  @override
  $ProviderElement<SecureKeyValueStore> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  SecureKeyValueStore create(Ref ref) {
    return documentCacheStorage(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SecureKeyValueStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SecureKeyValueStore>(value),
    );
  }
}

String _$documentCacheStorageHash() =>
    r'c643515edd9e89a012ca66d4d5c465c78627053e';

/// Where documents are read from (WIR-13). The union of appointments and quicksign
/// projects — neither route alone answers "what have I sent you?".

@ProviderFor(documentSource)
const documentSourceProvider = DocumentSourceProvider._();

/// Where documents are read from (WIR-13). The union of appointments and quicksign
/// projects — neither route alone answers "what have I sent you?".

final class DocumentSourceProvider
    extends $FunctionalProvider<DocumentSource, DocumentSource, DocumentSource>
    with $Provider<DocumentSource> {
  /// Where documents are read from (WIR-13). The union of appointments and quicksign
  /// projects — neither route alone answers "what have I sent you?".
  const DocumentSourceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'documentSourceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$documentSourceHash();

  @$internal
  @override
  $ProviderElement<DocumentSource> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  DocumentSource create(Ref ref) {
    return documentSource(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DocumentSource value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DocumentSource>(value),
    );
  }
}

String _$documentSourceHash() => r'd5ddd23c6540e3b533fefe5f7f3961f4df5ceda7';

/// Opening a pure in-person appointment, which has no meeting (NPR-3).
///
/// Composed from the two clients that already exist rather than a third transport: the
/// reader answers what the appointment is and which document it booked, and the signing
/// client resolves the signer's link for it.

@ProviderFor(ienSessionEntry)
const ienSessionEntryProvider = IenSessionEntryProvider._();

/// Opening a pure in-person appointment, which has no meeting (NPR-3).
///
/// Composed from the two clients that already exist rather than a third transport: the
/// reader answers what the appointment is and which document it booked, and the signing
/// client resolves the signer's link for it.

final class IenSessionEntryProvider
    extends
        $FunctionalProvider<IenSessionEntry, IenSessionEntry, IenSessionEntry>
    with $Provider<IenSessionEntry> {
  /// Opening a pure in-person appointment, which has no meeting (NPR-3).
  ///
  /// Composed from the two clients that already exist rather than a third transport: the
  /// reader answers what the appointment is and which document it booked, and the signing
  /// client resolves the signer's link for it.
  const IenSessionEntryProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'ienSessionEntryProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$ienSessionEntryHash();

  @$internal
  @override
  $ProviderElement<IenSessionEntry> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  IenSessionEntry create(Ref ref) {
    return ienSessionEntry(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(IenSessionEntry value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<IenSessionEntry>(value),
    );
  }
}

String _$ienSessionEntryHash() => r'34fd046c7f43f02cd2e756a6233f1f1057e773cf';

/// The upload transport (WIR-12, then BEN-5).
///
/// **Resumable now.** WIR-12 wired the single-shot route because that was the only one
/// there was, and DOC-1's manager passed an offset that was ignored (`WN-042`). BEN-5
/// added the chunked route set, so an interrupted upload continues from what the server
/// actually holds rather than starting again.

@ProviderFor(documentUploader)
const documentUploaderProvider = DocumentUploaderProvider._();

/// The upload transport (WIR-12, then BEN-5).
///
/// **Resumable now.** WIR-12 wired the single-shot route because that was the only one
/// there was, and DOC-1's manager passed an offset that was ignored (`WN-042`). BEN-5
/// added the chunked route set, so an interrupted upload continues from what the server
/// actually holds rather than starting again.

final class DocumentUploaderProvider
    extends
        $FunctionalProvider<
          DocumentUploader,
          DocumentUploader,
          DocumentUploader
        >
    with $Provider<DocumentUploader> {
  /// The upload transport (WIR-12, then BEN-5).
  ///
  /// **Resumable now.** WIR-12 wired the single-shot route because that was the only one
  /// there was, and DOC-1's manager passed an offset that was ignored (`WN-042`). BEN-5
  /// added the chunked route set, so an interrupted upload continues from what the server
  /// actually holds rather than starting again.
  const DocumentUploaderProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'documentUploaderProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$documentUploaderHash();

  @$internal
  @override
  $ProviderElement<DocumentUploader> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  DocumentUploader create(Ref ref) {
    return documentUploader(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DocumentUploader value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DocumentUploader>(value),
    );
  }
}

String _$documentUploaderHash() => r'617cd59a7f0821ba7a70583433e73f6bdbd96722';

/// DOC-1's upload manager, finally constructed.
///
/// It was built at DOC-1 and never wired, because the uploader it needs refused — the same
/// shape as WIR-1's notary directory: a screen whose other states had never rendered. One
/// manager app-wide, so a queued upload survives leaving the screen that started it.

@ProviderFor(uploadManager)
const uploadManagerProvider = UploadManagerProvider._();

/// DOC-1's upload manager, finally constructed.
///
/// It was built at DOC-1 and never wired, because the uploader it needs refused — the same
/// shape as WIR-1's notary directory: a screen whose other states had never rendered. One
/// manager app-wide, so a queued upload survives leaving the screen that started it.

final class UploadManagerProvider
    extends $FunctionalProvider<UploadManager, UploadManager, UploadManager>
    with $Provider<UploadManager> {
  /// DOC-1's upload manager, finally constructed.
  ///
  /// It was built at DOC-1 and never wired, because the uploader it needs refused — the same
  /// shape as WIR-1's notary directory: a screen whose other states had never rendered. One
  /// manager app-wide, so a queued upload survives leaving the screen that started it.
  const UploadManagerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'uploadManagerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$uploadManagerHash();

  @$internal
  @override
  $ProviderElement<UploadManager> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  UploadManager create(Ref ref) {
    return uploadManager(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(UploadManager value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<UploadManager>(value),
    );
  }
}

String _$uploadManagerHash() => r'157ab8a891b6a43deee4c40e782c59b388fb17ee';

@ProviderFor(documentListCache)
const documentListCacheProvider = DocumentListCacheProvider._();

final class DocumentListCacheProvider
    extends
        $FunctionalProvider<
          DocumentListCache,
          DocumentListCache,
          DocumentListCache
        >
    with $Provider<DocumentListCache> {
  const DocumentListCacheProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'documentListCacheProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$documentListCacheHash();

  @$internal
  @override
  $ProviderElement<DocumentListCache> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  DocumentListCache create(Ref ref) {
    return documentListCache(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DocumentListCache value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DocumentListCache>(value),
    );
  }
}

String _$documentListCacheHash() => r'b48f5b9cbe3b8643bfd16851a242198d9b6942f7';

/// Which documents are already on the phone, so they open offline (MQA-6 F1). The same
/// vault drawer as the list, under its own prefix.

@ProviderFor(savedDocumentStore)
const savedDocumentStoreProvider = SavedDocumentStoreProvider._();

/// Which documents are already on the phone, so they open offline (MQA-6 F1). The same
/// vault drawer as the list, under its own prefix.

final class SavedDocumentStoreProvider
    extends
        $FunctionalProvider<
          SavedDocumentStore,
          SavedDocumentStore,
          SavedDocumentStore
        >
    with $Provider<SavedDocumentStore> {
  /// Which documents are already on the phone, so they open offline (MQA-6 F1). The same
  /// vault drawer as the list, under its own prefix.
  const SavedDocumentStoreProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'savedDocumentStoreProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$savedDocumentStoreHash();

  @$internal
  @override
  $ProviderElement<SavedDocumentStore> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  SavedDocumentStore create(Ref ref) {
    return savedDocumentStore(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SavedDocumentStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SavedDocumentStore>(value),
    );
  }
}

String _$savedDocumentStoreHash() =>
    r'cccebae8785b8128329487eb27ca43d9e05766a7';

/// The list, from the server when it can be reached and from the cache otherwise
/// (FR-DOC-09, NFR-OFF-04).
///
/// **The cache is read first, always.** Waiting for a network round trip before showing
/// anything means a spinner on every launch, and on a slow connection that spinner *is*
/// the offline experience. The cached rows appear immediately, marked stale; the server's
/// answer replaces them when it arrives.

@ProviderFor(DocumentListController)
const documentListControllerProvider = DocumentListControllerProvider._();

/// The list, from the server when it can be reached and from the cache otherwise
/// (FR-DOC-09, NFR-OFF-04).
///
/// **The cache is read first, always.** Waiting for a network round trip before showing
/// anything means a spinner on every launch, and on a slow connection that spinner *is*
/// the offline experience. The cached rows appear immediately, marked stale; the server's
/// answer replaces them when it arrives.
final class DocumentListControllerProvider
    extends $AsyncNotifierProvider<DocumentListController, DocumentList> {
  /// The list, from the server when it can be reached and from the cache otherwise
  /// (FR-DOC-09, NFR-OFF-04).
  ///
  /// **The cache is read first, always.** Waiting for a network round trip before showing
  /// anything means a spinner on every launch, and on a slow connection that spinner *is*
  /// the offline experience. The cached rows appear immediately, marked stale; the server's
  /// answer replaces them when it arrives.
  const DocumentListControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'documentListControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$documentListControllerHash();

  @$internal
  @override
  DocumentListController create() => DocumentListController();
}

String _$documentListControllerHash() =>
    r'a9f0b7e81eec69dcb4a584353d1ba0a2a7aaa2c1';

/// The list, from the server when it can be reached and from the cache otherwise
/// (FR-DOC-09, NFR-OFF-04).
///
/// **The cache is read first, always.** Waiting for a network round trip before showing
/// anything means a spinner on every launch, and on a slow connection that spinner *is*
/// the offline experience. The cached rows appear immediately, marked stale; the server's
/// answer replaces them when it arrives.

abstract class _$DocumentListController extends $AsyncNotifier<DocumentList> {
  FutureOr<DocumentList> build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<AsyncValue<DocumentList>, DocumentList>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<DocumentList>, DocumentList>,
              AsyncValue<DocumentList>,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}
