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
    r'e585e92d90ab4a0f0a9f91a1284324c65120b625';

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
    r'2648b2639073087a1b67b1f471de48df2ddd879a';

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
