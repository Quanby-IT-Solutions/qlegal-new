import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/documents/data/document_list_cache.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';

part 'document_list_route.g.dart';

/// The vault the cached list sits in. Its own provider so tests can substitute one and so
/// the namespace separation from AUTH-1's `auth_` keys stays visible (SEC-02).
@Riverpod(keepAlive: true)
SecureKeyValueStore documentCacheStorage(Ref ref) =>
    const FlutterSecureKeyValueStore(FlutterSecureStorage());

@Riverpod(keepAlive: true)
DocumentListCache documentListCache(Ref ref) =>
    DocumentListCache(ref.watch(documentCacheStorageProvider));

/// The list, from the server when it can be reached and from the cache otherwise
/// (FR-DOC-09, NFR-OFF-04).
///
/// **The cache is read first, always.** Waiting for a network round trip before showing
/// anything means a spinner on every launch, and on a slow connection that spinner *is*
/// the offline experience. The cached rows appear immediately, marked stale; the server's
/// answer replaces them when it arrives.
@Riverpod(keepAlive: true)
class DocumentListController extends _$DocumentListController {
  @override
  Future<DocumentList> build() async {
    final DocumentList? cached = await ref
        .read(documentListCacheProvider)
        .read();

    // No cache and no transport: an empty list is *not* the answer. "No documents yet"
    // shown to someone who has simply never been online is a confident lie, so the list
    // is empty-and-stale, which renders the offline notice rather than the empty state.
    return cached ??
        const DocumentList(documents: <DocumentSummary>[], isStale: true);
  }

  /// Records what the server said, and caches it for the next launch.
  Future<void> accept(List<DocumentSummary> documents) async {
    final DocumentList list = DocumentList(
      documents: documents,
      retrievedAt: DateTime.now(),
    );
    await ref.read(documentListCacheProvider).save(list);
    state = AsyncData(list);
  }
}

/// The Documents tab (NAV-1's second destination).
class DocumentListRoute extends ConsumerWidget {
  const DocumentListRoute({super.key, required this.onGetHelp});

  final VoidCallback onGetHelp;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<DocumentList> list = ref.watch(
      documentListControllerProvider,
    );

    return list.when(
      // FR-GEN-09 — never an unexplained blank, even for the moment a vault read takes.
      loading: () => QLoadingView.standard(context),
      error: (Object _, StackTrace _) => const DocumentListScreen(
        // A failed cache read is not a failed list: the user has no documents *that we
        // know of*, which is the stale-empty state rather than an error surface.
        list: DocumentList(documents: <DocumentSummary>[], isStale: true),
        onOpen: _ignore,
        onGetHelp: _ignore,
      ),
      data: (DocumentList value) => DocumentListScreen(
        list: value,
        // DOC-3 owns preview; until it registers a route, opening is inert rather than
        // faked. The row still says what it is and what is happening to it.
        onOpen: (DocumentSummary _) {},
        onGetHelp: (DocumentSummary _) => onGetHelp(),
      ),
    );
  }

  static void _ignore(DocumentSummary _) {}
}
