import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/shell_provider.dart';
import 'package:mobile/features/documents/data/http_document_source.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// QA-DOC-2 F1 — a document you just sent must be in the list you open next.
///
/// **The tab cannot get there on its own.** `WN-161` keeps the four tabs alive, so
/// switching to Documents no longer rebuilds and no longer refetches, and `WN-183` made a
/// pull the deliberate replacement for that accident. A document created while the app is
/// open falls between the two: watched on a real phone, a request sent at 14:35:49 and the
/// Documents tab three seconds later saying "No documents yet".
///
/// The source here counts its calls rather than asserting on rows alone, because a list
/// that happens to be right is not the same as a list that was told.
class _CountingSource implements DocumentSource {
  int fetches = 0;

  /// What the server holds. Grows when the request is submitted, the way the real one does.
  List<DocumentSummary> rows = const <DocumentSummary>[];

  @override
  Future<DocumentList> fetch() async {
    fetches++;
    return DocumentList(documents: rows, retrievedAt: DateTime.now());
  }
}

class _SubmittingClient implements RequestClient {
  _SubmittingClient(this._source);

  final _CountingSource _source;

  @override
  Future<SubmittedRequest> submit(RequestDraft draft) async {
    // The server now has it, which is the state the list is wrong about.
    _source.rows = const <DocumentSummary>[
      DocumentSummary(
        id: 'r1',
        title: 'Deed of Sale',
        status: PlainStatus.waitingForNotary,
      ),
    ];
    return const SubmittedRequest(id: 'r1', reference: 'r1');
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  test('DOC2-T09 — submitting a request puts it in the document list', () async {
    final _CountingSource source = _CountingSource();
    final ProviderContainer container = ProviderContainer(
      overrides: [
        documentCacheStorageProvider.overrideWithValue(InMemorySecureStore()),
        documentSourceProvider.overrideWithValue(source),
        requestClientProvider.overrideWithValue(_SubmittingClient(source)),
        // The draft lives in the Keychain, which is a platform channel with no binding in
        // a plain `test`. Same substitution `req1_double_submit_test.dart` makes.
        draftSecureStorageProvider.overrideWithValue(InMemorySecureStore()),
      ],
    );
    addTearDown(container.dispose);

    // The list is alive and has already answered — empty, correctly, because at this point
    // the user genuinely has nothing.
    await container.read(documentListControllerProvider.future);
    await container.read(documentListControllerProvider.notifier).refresh();
    expect(
      container.read(documentListControllerProvider).value!.documents,
      isEmpty,
    );

    final int beforeSubmit = source.fetches;

    await container.read(requestDraftControllerProvider.future);
    await container
        .read(requestDraftControllerProvider.notifier)
        .record(
          const RequestDraft(
            documentId: 'doc-1',
            documentTitle: 'Deed of Sale',
            documentType: 'Deed of Sale',
            mode: SessionMode.remote,
            bookingDocumentIds: <String>['file-1'],
          ),
        );
    await container.read(requestSubmissionControllerProvider.future);
    await container.read(requestSubmissionControllerProvider.notifier).submit();

    expect(
      source.fetches,
      greaterThan(beforeSubmit),
      reason: 'the submission has to tell the list; nothing else will',
    );
    expect(
      container
          .read(documentListControllerProvider)
          .value!
          .documents
          .single
          .title,
      'Deed of Sale',
      reason:
          'opening the Documents tab straight after sending must show the document, not '
          'the empty state (the sentence WN-176 was written to kill)',
    );
  });
}
