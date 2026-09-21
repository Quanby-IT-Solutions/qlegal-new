
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/core/shell/shell_provider.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';

/// QA-REQ-1 AC4 — pressing Send twice must create one request, not two.
///
/// **The guard under test is the controller's, not the button's.** `_ReviewStep` disables
/// Send on `isSubmitting`, which is `submission.isLoading` — a value that only becomes true
/// after `RequestSubmissionController.submit` has awaited the draft write. Everything that
/// happens inside that await is a window in which the button is still enabled and the
/// re-entry guard still reads a state that is not loading.
///
/// The existing `WIR14-T02` group proves the *client* reconciles a resubmitted draft, which
/// is the recovery path for a submission that timed out. It says nothing about two
/// submissions in flight at once, because a reconciliation lookup issued before the first
/// POST has landed finds nothing to reconcile with.
void main() {
  RequestDraft completeDraft() => const RequestDraft(
    documentId: 'doc-1',
    documentTitle: 'Deed of Sale',
    documentType: 'Deed of Sale',
    act: NotarialAct.acknowledgment,
    mode: SessionMode.remote,
    bookingDocumentIds: <String>['file-1'],
  );

  test('two taps inside the draft-write window create one request', () async {
    final _CountingClient client = _CountingClient();
    final ProviderContainer container = ProviderContainer(
      overrides: [
        requestClientProvider.overrideWithValue(client),
        // A vault that takes a moment to answer, which is what a Keychain write is. The
        // window this opens is the defect's whole habitat, so a store that resolves
        // instantly would hide it.
        draftSecureStorageProvider.overrideWithValue(_SlowVault()),
      ],
    );
    addTearDown(container.dispose);

    await container.read(requestDraftControllerProvider.future);
    await container
        .read(requestDraftControllerProvider.notifier)
        .record(completeDraft());

    // The controller's own `build()` must have resolved first: until it does the state is
    // AsyncLoading with no value, and the re-entry guard turns every call away — which
    // looks exactly like a working guard while proving nothing.
    await container.read(requestSubmissionControllerProvider.future);

    final RequestSubmissionController controller = container.read(
      requestSubmissionControllerProvider.notifier,
    );

    // Both taps before either completes. No pump, no await between them: this is one
    // impatient user, not two.
    final Future<void> first = controller.submit();
    final Future<void> second = controller.submit();
    await Future.wait(<Future<void>>[first, second]);

    expect(
      client.submissions,
      1,
      reason:
          'Send was pressed twice while the first submission was still writing the '
          'draft, so the button had not yet been disabled and the re-entry guard still '
          'saw a state that was not loading. The server has no idempotency support '
          '(WN-075), so a second POST is a second request.',
    );
  });
}

class _CountingClient implements RequestClient {
  int submissions = 0;

  @override
  Future<SubmittedRequest> submit(RequestDraft draft) async {
    submissions++;
    // Slower than the draft write, so the second call is genuinely concurrent with the
    // first rather than following it.
    await Future<void>.delayed(const Duration(milliseconds: 40));
    return const SubmittedRequest(id: 'a1', reference: 'a1');
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// A vault whose writes take long enough to be observable, like the real one.
class _SlowVault implements SecureKeyValueStore {
  final Map<String, String> _values = <String, String>{};

  @override
  Future<String?> read(String key) async => _values[key];

  @override
  Future<Map<String, String>> readAll() async => Map<String, String>.of(_values);

  @override
  Future<void> write(String key, String value) async {
    await Future<void>.delayed(const Duration(milliseconds: 20));
    _values[key] = value;
  }

  @override
  Future<void> delete(String key) async {
    _values.remove(key);
  }
}
