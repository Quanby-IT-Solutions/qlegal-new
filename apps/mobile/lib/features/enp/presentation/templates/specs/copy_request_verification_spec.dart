import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// Copy Request letter to the Electronic Notary Administrator, after web
/// `copy-request-verification-form-dialog.tsx` and the shared
/// `buildCopyRequestLetterModel` (`ctc-copy-request-letter.ts`). The e-signature
/// (`signature`) is captured outside this form and is kept untouched in the values.
TemplateSpec copyRequestVerificationSpec() => TemplateSpec(
  id: 'copy-request-verification',
  whatYouNeed: const <String>['Request details', 'Signatory', 'E-signature'],
  defaults: () => <String, dynamic>{for (final String k in _keys) k: ''},
  steps: const <TStep>[
    TStep('Request details', <TSection>[
      TSection('Request details', <TItem>[
        TField(
          'dateOfRequest',
          'Date of Request',
          hint: 'November 11, 2026',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField('requestingPartyName', 'Name of Requesting Party'),
        TField('enpName', 'Electronic Notary Public (ENP)'),
        TField(
          'dateOfNotarization',
          'Date of Notarization',
          hint: 'November 11, 2026',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField(
          'commissionNo',
          'Electronic Notarial Commission No.',
          hint: 'e.g. NPN-2026-00013',
        ),
        TField(
          'documentType',
          'Document Type',
          type: TFieldType.select,
          options: _documentTypes,
          allowOther: true,
          helper: 'The name as it should appear on the Copy Request letter.',
        ),
        TField('principals', 'Principal/s', type: TFieldType.multiline),
        TField('enfName', 'Electronic Notarization Facility (ENF)'),
        TField(
          'enbDocEntryNo',
          'ENB Doc Entry No.',
          hint: 'e.g. 62 - 23 - 11 - 2026',
        ),
      ]),
    ]),
    TStep('Purpose and attachments', <TSection>[
      TSection('Purpose and attachments', <TItem>[
        TField(
          'purpose',
          'Purpose of request',
          type: TFieldType.multiline,
          hint: 'verification, due diligence, legal proceeding…',
        ),
        TField(
          'attachments',
          'Attachments described',
          type: TFieldType.multiline,
          hint:
              'document sought to be verified / valid ID / proof of authority…',
        ),
      ]),
    ]),
    TStep('Signatory', <TSection>[
      TSection('Signatory', <TItem>[
        TField('address', 'Address', type: TFieldType.multiline),
        TField('email', 'Email Address'),
        TField('contactNumber', 'Contact Number'),
      ]),
    ]),
  ],
  document: _document,
);

/// The web `SHARED_DOCUMENT_TYPES` catalogue the picker offers.
const List<String> _documentTypes = <String>[
  'Powers of Attorney (POAs)',
  'Sworn Statements',
  'Real Estate Deeds',
  'Contract Affecting Land',
  'Mortgage Documents',
  'Bid Security',
  'Lien Releases',
  'Business Contracts',
  'Agreements & Waivers',
  'Life & Annuity Claims',
  'Consent Forms',
  'Affidavits',
  'Lease Agreements',
  'Loan Documents',
  'Medical Documents',
];

const List<String> _keys = <String>[
  'dateOfRequest',
  'requestingPartyName',
  'enpName',
  'dateOfNotarization',
  'commissionNo',
  'documentType',
  'principals',
  'enfName',
  'enbDocEntryNo',
  'purpose',
  'attachments',
  'address',
  'email',
  'contactNumber',
];

List<DocBlock> _document(Values v) {
  final String party = sv(v, 'requestingPartyName').trim();
  final String enp = sv(v, 'enpName').trim();
  return <DocBlock>[
    para(<Seg>[
      t('Date of Request: '),
      f(v, 'dateOfRequest', fallback: '_________________________'),
    ]),
    centered(<Seg>[
      tb('OFFICE OF THE ELECTRONIC NOTARY ADMINISTRATOR\n'),
      t(
        'Supreme Court of the Philippines\nens.enfaccreditation@judiciary.gov.ph',
      ),
    ]),
    centered(<Seg>[
      tb('QUANBY LEGAL - QUANBY SOLUTIONS INC.\n'),
      t('www.quanbylegal.com'),
    ]),
    centered(<Seg>[
      tb(
        'Subject: Copy Request for Verification of Electronic Notarial Commission '
        'and/or Electronic Notarization',
      ),
    ]),
    para(<Seg>[t('Ladies and Gentlemen:')]),
    para(<Seg>[
      t('I/We, '),
      f(v, 'requestingPartyName', fallback: '[Name of Requesting Party]'),
      t(
        ', respectfully request verification and confirmation of the electronic '
        'notarization described below pursuant to A.M. No. 24-10-14-SC, or the Rules on '
        'Electronic Notarization:',
      ),
    ]),
    para(<Seg>[
      t('Electronic Notary Public (ENP): '),
      f(v, 'enpName', fallback: '____________________________'),
    ]),
    para(<Seg>[
      t('Date of Notarization: '),
      f(v, 'dateOfNotarization', fallback: '_______________'),
    ]),
    para(<Seg>[
      t('Electronic Notarial Commission No.: '),
      f(v, 'commissionNo', fallback: '________________________'),
    ]),
    para(<Seg>[
      t('Document Type: '),
      f(v, 'documentType', fallback: '___________________'),
    ]),
    para(<Seg>[
      t('Principal/s: '),
      f(v, 'principals', fallback: '______________________________'),
    ]),
    para(<Seg>[
      t('Electronic Notarization Facility (ENF): '),
      f(v, 'enfName', fallback: '_______________________'),
    ]),
    para(<Seg>[
      t('ENB Doc Entry No.: '),
      f(v, 'enbDocEntryNo', fallback: '_______________'),
    ]),
    para(<Seg>[
      t(
        'In particular, I/we respectfully request confirmation of the following:',
      ),
    ]),
    item(<Seg>[
      tb('1.  '),
      t('Whether '),
      fv('enpName', enp, fallback: '[Name of ENP]'),
      t(
        ' held a valid and subsisting electronic notarial commission on the date of the '
        'above notarization, including the validity period of such commission; and/or',
      ),
    ]),
    item(<Seg>[
      tb('2.  '),
      t(
        'Whether the above-described document and electronic notarization are reflected '
        'in the official electronic notarial records maintained by or submitted to the '
        'proper authority.',
      ),
    ]),
    para(<Seg>[
      t(
        "I/We likewise respectfully request a copy of the relevant electronic notarial "
        "record, electronically notarized document, and/or appropriate certification or "
        "record confirming the ENP's commission, as may be available and subject to "
        "applicable rules and procedures.",
      ),
    ]),
    para(<Seg>[
      t('This request is being made for '),
      f(
        v,
        'purpose',
        fallback:
            '[briefly state purpose, e.g., verification, due diligence, legal proceeding, '
            'transaction, records purposes]',
      ),
      t(
        '. The requested information is necessary for, and will be used solely in '
        'connection with, such purpose, pursuant to an applicable lawful basis under the '
        'Data Privacy Act, except as otherwise required by law.',
      ),
    ]),
    para(<Seg>[
      t('Attached are copies of '),
      f(
        v,
        'attachments',
        fallback:
            '[the document sought to be verified / valid identification / proof of '
            'authority / other supporting documents]',
      ),
      t(' for reference.'),
    ]),
    para(<Seg>[
      t(
        'Should additional information or documentation be required to process this '
        'request, please advise me/us accordingly. Thank you.',
      ),
    ]),
    para(<Seg>[t('Very truly yours,')]),
    spacer,
    signature(<Seg>[
      fv(
        'requestingPartyName',
        party.toUpperCase(),
        fallback: '[NAME OF REQUESTING PARTY]',
        bold: true,
      ),
    ]),
    signature(<Seg>[f(v, 'address', fallback: '[Address]')]),
    signature(<Seg>[f(v, 'email', fallback: '[Email Address]')]),
    signature(<Seg>[f(v, 'contactNumber', fallback: '[Contact Number]')]),
  ];
}
