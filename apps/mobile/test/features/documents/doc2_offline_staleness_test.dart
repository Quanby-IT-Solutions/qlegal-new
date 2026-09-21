import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/documents/data/http_document_source.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// QA-DOC-2 F2 — a connection lost while the list is on screen.
///
/// The cold path was never the problem: `DocumentListCache.read` hard-sets `isStale`, so a
/// relaunch offline draws the notice. This is the other half, which had no test at all —
/// `DocumentListController.refresh` was uncovered in both directions.
class _Flippable implements DocumentSource {
  bool reachable = true;

  /// What the server answers when it can be reached.
  static final DocumentList _live = DocumentList(
    documents: const <DocumentSummary>[
      DocumentSummary(
        id: 'a',
        title: 'Deed of Sale',
        status: PlainStatus.waitingForNotary,
      ),
    ],
    retrievedAt: DateTime.utc(2026, 9, 16, 6, 55),
  );

  /// What `HttpDocumentSource` returns when all three of its routes failed: empty, and
  /// stale. `wir13_test.dart` pins that behaviour; this depends on it.
  static const DocumentList _dead = DocumentList(
    documents: <DocumentSummary>[],
    isStale: true,
  );

  @override
  Future<DocumentList> fetch() async => reachable ? _live : _dead;
}

/// A reachable server that genuinely has nothing — a different answer from a failed fetch,
/// and the one this fix must not mistake for it.
class _EmptyButAlive implements DocumentSource {
  @override
  Future<DocumentList> fetch() async => DocumentList(
    documents: const <DocumentSummary>[],
    retrievedAt: DateTime.now(),
  );
}

ProviderContainer _containerWith(DocumentSource source) {
  final ProviderContainer container = ProviderContainer(
    overrides: [
      documentCacheStorageProvider.overrideWithValue(InMemorySecureStore()),
      documentSourceProvider.overrideWithValue(source),
    ],
  );
  addTearDown(container.dispose);
  return container;
}

void main() {
  group('DOC2-T08 — the list stops claiming to be current when the fetch fails', () {
    test(
      'a drop with the list on screen marks it stale and keeps the rows',
      () async {
        final _Flippable source = _Flippable();
        final ProviderContainer container = _containerWith(source);

        await container.read(documentListControllerProvider.future);
        await container.read(documentListControllerProvider.notifier).refresh();

        final DocumentList online = container
            .read(documentListControllerProvider)
            .value!;
        expect(online.isStale, isFalse, reason: 'the server answered');
        expect(online.documents, hasLength(1));

        // Airplane mode, then a pull.
        source.reachable = false;
        await container.read(documentListControllerProvider.notifier).refresh();

        final DocumentList offline = container
            .read(documentListControllerProvider)
            .value!;
        expect(
          offline.documents,
          hasLength(1),
          reason:
              'the rows are still the best answer we have — never discard them',
        );
        expect(
          offline.isStale,
          isTrue,
          reason:
              'this is what draws QStaleNotice, and Home reads the same flag',
        );
        expect(
          offline.retrievedAt,
          DateTime.utc(2026, 9, 16, 6, 55),
          reason:
              'the notice says how old the rows are, so the old stamp must survive',
        );
      },
    );

    test(
      'a reachable server with nothing to send does not fake staleness',
      () async {
        final ProviderContainer container = _containerWith(_EmptyButAlive());

        // Seed a list, the way a previous successful fetch would have.
        await container.read(documentListControllerProvider.future);
        await container
            .read(documentListControllerProvider.notifier)
            .accept(const <DocumentSummary>[
              DocumentSummary(
                id: 'a',
                title: 'Deed of Sale',
                status: PlainStatus.waitingForNotary,
              ),
            ]);

        await container.read(documentListControllerProvider.notifier).refresh();

        final DocumentList after = container
            .read(documentListControllerProvider)
            .value!;
        expect(
          after.documents,
          hasLength(1),
          reason: 'the guard still protects the rows',
        );
        expect(
          after.isStale,
          isFalse,
          reason:
              'an empty answer from a server that answered is not a stale list',
        );
      },
    );
  });
}
