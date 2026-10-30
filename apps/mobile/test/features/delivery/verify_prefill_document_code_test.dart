import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/delivery/domain/certified_copy.dart';

/// MQA-3 / MQA-6 (2026-10-30): the signed-documents row carries the DocOnChain code, so
/// Verify opened from a document's page starts on that document.
void main() {
  Map<String, Object?> row({Object? code}) => <String, Object?>{
    'id': 'apt-1:file-1',
    'appointmentId': 'apt-1',
    'documentFileId': 'file-1',
    'documentTitle': 'Affidavit',
    'enpName': 'Atty. Test',
    'registryActId': 'act-1',
    'completedAt': '2026-10-27T00:02:00.000Z',
    'doconchainDocumentCode': ?code,
  };

  test('reads the code the server sends', () {
    final SignedDocumentRecord? record = SignedDocumentRecord.fromJson(
      row(code: 'DC-ABC123'),
    );
    expect(record?.documentCode, 'DC-ABC123');
  });

  test('an older server without the field leaves it null', () {
    expect(SignedDocumentRecord.fromJson(row())?.documentCode, isNull);
  });

  test('a newer certified-copy state keeps the code', () {
    final SignedDocumentRecord record = SignedDocumentRecord.fromJson(
      row(code: 'DC-ABC123'),
    )!;
    expect(record.withCtc(null).documentCode, 'DC-ABC123');
  });
}
