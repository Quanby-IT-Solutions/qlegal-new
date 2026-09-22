import 'package:flutter_test/flutter_test.dart';

import 'dart:io';

/// `WN-243` — a row reading "Notarized" opened the document as uploaded.
///
/// The list's open path always fetched `/files/{id}` — the file that went *in* — so the
/// user was shown an instrument with no seal, no stamp and no signatures under a status
/// saying the act was done. A source contract, in the backend's style: the decision has to
/// survive refactoring, and the two halves that matter are which endpoint answers when,
/// and that no fallback quietly swaps the unsealed file in under a refusal.
void main() {
  final String source = File(
    'lib/features/documents/presentation/screens/document_list_route.dart',
  ).readAsStringSync();

  final String open = source.substring(
    source.indexOf('static Future<String?> _openDocumentFile'),
    source.indexOf('static void _ignore'),
  );

  test('the roster decides which document is fetched', () {
    // `notarizedPdfReady` is the server's own answer for whether the sealed copy exists —
    // the same field the session screen trusts (`WN-240`).
    expect(open, contains('roster.notarizedPdfReady'));
    expect(
      open,
      contains('.notarizedPdf(meetingId: document.id, documentId: fileId)'),
    );
  });

  test('the unsealed file is still what an in-flight act shows', () {
    expect(
      open,
      contains('DocumentFileReader(ref.read(dioProvider)).bytes(fileId)'),
    );
  });

  test(
    'a refusal of the sealed copy is never papered over with the unsealed one',
    () {
      // The sealed fetch is CTC-gated (`WN-232`). Swapping in the original under a refusal
      // would tell the user they are looking at the notarized document when they are not.
      expect(open, isNot(contains('catch')));
    },
  );

  test('the two copies never share a cached filename', () {
    expect(open, contains("sealed ? '-notarized' : ''"));
  });
}
