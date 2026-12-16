import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/presentation/create/enp_upload_for_client_api.dart';
import 'package:mobile/features/enp/presentation/create/upload_document_draft.dart';

/// ENP phase 4: the draft the Upload for client flow turns into the
/// `upload-with-quote` body (spec §4.14; web `upload-document-draft.ts`).
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);
  const UploadedClientFile file = UploadedClientFile(
    fileObjectId: 'file-1',
    displayName: 'Deed.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 10,
  );

  UploadDocumentDraft filled() => UploadDocumentDraft(file)
    ..phType = 'deed'
    ..act = 'acknowledgment'
    ..purpose = 'Sale of lot';

  Map<String, String> validate(UploadDocumentDraft d) => d.validate(
    typeMessage: 'type',
    typeOtherMessage: 'typeOther',
    actMessage: 'act',
    purposeMessage: 'purpose',
    signersMessage: 'signers',
  );

  test('a blank draft names every missing field', () {
    expect(validate(UploadDocumentDraft(file)).keys.toSet(), <String>{
      'type',
      'act',
      'purpose',
    });
  });

  test('"other" needs the free-text name', () {
    final UploadDocumentDraft d = filled()..phType = 'other';
    expect(validate(d).keys, <String>['typeOther']);
    d.typeOther = 'Barangay clearance';
    expect(validate(d), isEmpty);
    expect(d.typeLabel, 'Barangay clearance');
  });

  test('signer count stays within 1..20', () {
    final UploadDocumentDraft d = filled()..signerCount = 21;
    expect(validate(d).keys, <String>['signers']);
    d.signerCount = 0;
    expect(validate(d).keys, <String>['signers']);
    d.signerCount = 20;
    expect(validate(d), isEmpty);
  });

  test('client who signs: one signer is an individual, no pending signers', () {
    final Map<String, dynamic> details = filled().signingDetails(
      clientName: 'Juan Dela Cruz',
      sessionMode: 'remote',
      appearance: 'in_person',
    );
    expect(details['partyStructure'], 'individual');
    expect(details['clientPartyCount'], 1);
    expect(details.containsKey('signersPendingNotary'), isFalse);
    final Map<String, dynamic> party0 =
        (details['parties'] as List<Object?>).first! as Map<String, dynamic>;
    expect(party0['partyIndex'], 0);
    expect(party0['firstName'], 'Juan');
    expect(party0['lastName'], 'Dela Cruz');
    expect(party0['signingStatus'], 'to_sign');
    expect(party0['appearanceMode'], isNull);
    expect(party0.containsKey('requesterOnly'), isFalse);
  });

  test(
    'several signers or a requester-only client leave signers to the quote',
    () {
      final Map<String, dynamic> many = (filled()..signerCount = 3)
          .signingDetails(
            clientName: 'Juan Dela Cruz',
            sessionMode: 'hybrid',
            appearance: 'remote',
          );
      expect(many['partyStructure'], 'multiple');
      expect(many['signersPendingNotary'], true);
      expect(many['clientPartyCount'], 3);
      expect(
        ((many['parties'] as List<Object?>).first! as Map)['appearanceMode'],
        'remote',
      );

      final Map<String, dynamic> requester = (filled()..clientSigns = false)
          .signingDetails(
            clientName: 'Juan Dela Cruz',
            sessionMode: 'remote',
            appearance: 'in_person',
          );
      final Map<dynamic, dynamic> party0 =
          (requester['parties'] as List<Object?>).first! as Map;
      expect(party0['requesterOnly'], true);
      expect(party0['signingStatus'], isNull);
      expect(requester['signersPendingNotary'], true);
    },
  );

  test('payload carries the type, act, purpose and the signing details', () {
    final Map<String, dynamic> p = filled().toPayload(
      clientName: 'Juan Dela Cruz',
      sessionMode: 'remote',
      appearance: 'in_person',
    );
    expect(p['fileObjectId'], 'file-1');
    expect(p['displayName'], 'Deed.pdf');
    expect(p['phDocumentType'], 'deed');
    expect(p['notarizationType'], 'acknowledgment');
    expect(p['purposeOfNotarization'], 'Sale of lot');
    expect(p.containsKey('documentTypeOther'), isFalse);
    expect(p['signingDetails'], isA<Map<String, dynamic>>());
  });

  test('title defaults from the file name, or the file count', () {
    final UploadDocumentDraft a = filled();
    expect(resolvedUploadTitle('', <UploadDocumentDraft>[a], l10n), 'Deed.pdf');
    expect(
      resolvedUploadTitle('  My deed ', <UploadDocumentDraft>[a], l10n),
      'My deed',
    );
    expect(
      resolvedUploadTitle('', <UploadDocumentDraft>[a, filled()], l10n),
      'Document upload (2 files)',
    );
  });

  test('the draft review feeds the quote sheet one line per document', () {
    final Map<String, dynamic> review = buildDraftReview(
      enpUserId: 'enp-1',
      enpName: 'Maria Santos',
      client: const EnpClientOption(
        id: 'c-1',
        name: 'Juan Dela Cruz',
        email: 'juan@example.ph',
      ),
      title: 'Deed.pdf',
      note: '',
      sessionMode: 'remote',
      appearance: 'in_person',
      drafts: <UploadDocumentDraft>[filled()..signerCount = 2],
    );
    expect(review['id'], 'draft');
    expect(review['clientId'], 'c-1');
    expect(review['status'], 'pending');
    final List<Object?> files = review['files']! as List<Object?>;
    expect(files, hasLength(1));
    final Map<dynamic, dynamic> line = files.first! as Map;
    expect(line['fileObjectId'], 'file-1');
    expect(line['expectedSessionSignerCount'], 3);
    expect(line['sessionSignerRoles'], <String>[
      'enp',
      'principal',
      'principal',
    ]);
    expect(line['signingMode'], 'live');
  });

  test(
    'the upload-with-quote body is the quote plus client, mode and documents',
    () {
      final Map<String, dynamic> body = buildUploadWithQuoteBody(
        quote: <String, dynamic>{
          'lineItems': <Object?>[
            <String, dynamic>{'fileObjectId': 'file-1', 'feePhp': 500},
          ],
        },
        client: const EnpClientOption(
          id: 'c-1',
          name: 'Juan Dela Cruz',
          email: 'juan@example.ph',
        ),
        title: 'Deed.pdf',
        note: 'Please sign',
        sessionMode: 'hybrid',
        appearance: 'remote',
        drafts: <UploadDocumentDraft>[filled()],
      );
      expect(body['lineItems'], isA<List<Object?>>());
      expect(body['clientUserId'], 'c-1');
      expect(body['clientEmail'], 'juan@example.ph');
      expect(body['title'], 'Deed.pdf');
      expect(body['note'], 'Please sign');
      expect(body['sessionMode'], 'hybrid');
      expect(body['clientAppearanceMode'], 'remote');
      expect((body['documents']! as List<Object?>), hasLength(1));

      final Map<String, dynamic> plain = buildUploadWithQuoteBody(
        quote: const <String, dynamic>{},
        client: const EnpClientOption(id: 'c-1', name: 'J', email: ''),
        title: 't',
        note: '',
        sessionMode: 'remote',
        appearance: 'in_person',
        drafts: <UploadDocumentDraft>[filled()],
      );
      expect(plain.containsKey('note'), isFalse);
      expect(plain.containsKey('clientEmail'), isFalse);
      expect(plain.containsKey('clientAppearanceMode'), isFalse);
    },
  );
}
