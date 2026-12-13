import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/domain/ien_sign_presigned_party.dart';

/// The cases of web's `ien-sign-presigned-party.test.ts`.
void main() {
  DocumentSigner row(String status, {bool viewer = false}) =>
      DocumentSigner.fromJson(<String, Object?>{
        'status': status,
        'isViewer': viewer,
      });

  bool party({
    String role = 'principal',
    String mode = 'pre_signed',
    DocumentSigner? assigned,
    bool uploader = false,
  }) => ienSignViewerIsPreSignedParty(
    role: role,
    signingMode: mode,
    assigned: assigned,
    isUnassignedPreSignedUploader: uploader,
  );

  test('a roster viewer, and the unassigned uploader, only attest', () {
    expect(party(assigned: row('waiting', viewer: true)), isTrue);
    expect(party(uploader: true), isTrue);
  });

  test('a principal already marked signed only attests', () {
    expect(party(assigned: row('signed')), isTrue);
  });

  test('an unsigned principal or witness still signs', () {
    expect(party(assigned: row('current')), isFalse);
    expect(party(role: 'witness', assigned: row('waiting')), isFalse);
    expect(party(), isFalse);
  });

  test('a witness who finished signing live is not a pre-signed party', () {
    expect(party(role: 'witness', assigned: row('signed')), isFalse);
  });

  test('never on a live document, never the ENP', () {
    expect(party(mode: 'live', assigned: row('signed')), isFalse);
    expect(party(role: 'enp', assigned: row('signed', viewer: true)), isFalse);
  });
}
