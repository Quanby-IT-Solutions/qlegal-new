import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// Affidavit of Discrepancy (one and the same person). Keys and wording follow web
/// `affidavit-of-discrepancy-editor.tsx`.
TemplateSpec affidavitOfDiscrepancySpec() => TemplateSpec(
  id: 'affidavit-of-discrepancy',
  pages: 2,
  whatYouNeed: const <String>[
    'Discrepancy Type',
    'Affiant Information',
    'Documents',
    'Signing Details',
    'Subscribed / Sworn',
    'Consulate / Notary',
  ],
  defaults: () => <String, dynamic>{
    for (final String k in _scalarKeys) k: '',
    'civilStatus': 'single',
    'documents': <Map<String, String>>[
      <String, String>{
        'type': '',
        'issuedOn': '',
        'issuedAt': '',
        'valueShown': '',
      },
      <String, String>{
        'type': '',
        'issuedOn': '',
        'issuedAt': '',
        'valueShown': '',
      },
    ],
  },
  steps: const <TStep>[
    TStep('Affiant', <TSection>[
      TSection('Discrepancy Type', <TItem>[
        TField(
          'discrepancyType',
          'Discrepancy Type',
          type: TFieldType.select,
          allowOther: true,
          hint: 'Or type custom e.g. maiden name…',
          options: <String>[
            'first name',
            'middle name',
            'last name / surname',
            'full name',
            'date of birth',
            'place of birth',
            'civil status',
          ],
        ),
      ]),
      TSection('Affiant Information', <TItem>[
        TField('affiantName', 'Affiant Full Name', hint: 'Full legal name'),
        TField(
          'civilStatus',
          'Civil Status',
          type: TFieldType.select,
          options: <String>['single', 'married'],
        ),
        TField(
          'spouseName',
          'Spouse Name',
          hint: "Spouse's full name",
          visible: _isMarried,
        ),
        TField(
          'address',
          'Address',
          type: TFieldType.multiline,
          hint: 'Complete address',
        ),
      ]),
    ]),
    TStep('Documents', <TSection>[
      TSection('Documents', <TItem>[
        TGroup('documents', 'Document', <TField>[
          TField('type', 'Document Type', hint: 'e.g. Birth Certificate'),
          TField('issuedOn', 'Issued On', hint: 'e.g. January 1, 2000'),
          TField('issuedAt', 'Issued At', hint: 'e.g. City of Manila'),
          TField(
            'valueShown',
            'Value as Shown',
            hint: 'e.g. Juan C. dela Cruz',
          ),
        ]),
      ]),
    ]),
    TStep('Signing', <TSection>[
      TSection('Signing Details', <TItem>[
        TField(
          'signatureDate',
          'Signature Date',
          hint: 'e.g. June 12, 2026',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField(
          'signatureCity',
          'Signed at City/Location',
          hint: 'e.g. City of Manila',
        ),
      ]),
      TSection('Subscribed / Sworn', <TItem>[
        TField(
          'swornDate',
          'Sworn Date',
          hint: 'e.g. June 12, 2026',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField('swornAt', 'Sworn At', hint: 'e.g. City of Manila'),
        TField('passportNo', 'Passport No.', hint: 'e.g. P1234567A'),
        TField(
          'passportIssuedIn',
          'Passport Issued In',
          hint: 'e.g. Philippines',
        ),
        TField(
          'passportIssuedOn',
          'Passport Issued On',
          hint: 'e.g. January 5, 2020',
        ),
        TField(
          'validUntil',
          'Valid Until',
          hint: 'e.g. January 4, 2030',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
      ]),
    ]),
    TStep('Consulate', <TSection>[
      TSection('Consulate / Notary', <TItem>[
        TField(
          'notaryDate',
          'Date',
          hint: 'e.g. June 12, 2026',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField('serviceNo', 'Service No.', hint: 'e.g. 001'),
        TField('orNo', 'O.R. No.', hint: 'e.g. 12345'),
        TField('feePaid', 'Fee Paid', hint: 'e.g. PHP 500.00'),
      ]),
    ]),
  ],
  document: _document,
);

bool _isMarried(Map<String, dynamic> s) => s['civilStatus'] == 'married';

const List<String> _scalarKeys = <String>[
  'affiantName',
  'spouseName',
  'address',
  'discrepancyType',
  'signatureDate',
  'signatureCity',
  'jurisdiction1',
  'jurisdiction2',
  'jurisdiction3',
  'swornDate',
  'swornAt',
  'passportNo',
  'passportIssuedIn',
  'passportIssuedOn',
  'validUntil',
  'notaryDate',
  'serviceNo',
  'orNo',
  'feePaid',
];

List<DocBlock> _document(Values v) {
  final List<Map<String, String>> docs = gv(v, 'documents');
  final int count = docs.isEmpty ? 1 : docs.length;
  Seg dtype() => f(v, 'discrepancyType', fallback: '[discrepancy type]');
  Seg g(int i, String k) =>
      fv('documents.$i.$k', docs.isEmpty ? '' : (docs[i][k] ?? ''));
  return <DocBlock>[
    title('AFFIDAVIT OF DISCREPANCY'),
    centered(<Seg>[tb('(ONE AND THE SAME PERSON)')]),
    spacer,
    para(<Seg>[
      t('I, '),
      f(v, 'affiantName'),
      t('. Filipino, '),
      if (sv(v, 'civilStatus') == 'married') ...<Seg>[
        t('single/married to '),
        f(v, 'spouseName'),
      ] else
        t('single'),
      t(' of legal age, with address at '),
      f(v, 'address'),
      t(
        ', after having been duly sworn to in accordance with law hereby depose and say:',
      ),
    ]),
    for (int i = 0; i < count; i++)
      item(<Seg>[
        tb('${i + 1})  '),
        t(i == 0 ? 'The ' : 'On the other hand, in the '),
        g(i, 'type'),
        t(' issued on '),
        g(i, 'issuedOn'),
        t(' at '),
        g(i, 'issuedAt'),
        if (i == 0) ...<Seg>[
          t(' indicates my '),
          dtype(),
          t(' as '),
          g(i, 'valueShown'),
          t('.'),
        ] else ...<Seg>[
          t(', my '),
          dtype(),
          t(' is indicated as '),
          g(i, 'valueShown'),
          t('.'),
        ],
      ]),
    item(<Seg>[
      tb('${count + 1})  '),
      t('Both names/documents pertain to one and the same person.'),
    ]),
    item(<Seg>[
      tb('${count + 2})  '),
      t(
        'I am executing this affidavit to attest to the truth and for whatever legal '
        'purposes it may serve.',
      ),
    ]),
    spacer,
    para(<Seg>[
      ti('IN WITNESS WHEREOF, I hereby affix my signature this '),
      f(v, 'signatureDate'),
      ti(' at the '),
      f(v, 'signatureCity'),
      ti('.'),
    ]),
    signature(<Seg>[
      t('______________________\nSignature of Affiant over Printed Name'),
    ]),
    small(<Seg>[t('______________ )')]),
    small(<Seg>[t('______________ ) S.S.')]),
    small(<Seg>[t('______________ )')]),
    small(<Seg>[
      t('SUBSCRIBED AND SWORN to before me this '),
      f(v, 'swornDate'),
      t(' at the '),
      f(v, 'swornAt'),
      t(', affiant having exhibited to me his/her '),
      f(v, 'passportIssuedIn'),
      t(' passport no. '),
      f(v, 'passportNo'),
      t(' issued on '),
      f(v, 'passportIssuedOn'),
      t(' and valid until '),
      f(v, 'validUntil'),
      t('.'),
    ]),
    small(<Seg>[t('Date: '), f(v, 'notaryDate', fallback: '___________')]),
    small(<Seg>[t('Service No.: '), f(v, 'serviceNo', fallback: '_______')]),
    small(<Seg>[t('O.R. No.: '), f(v, 'orNo', fallback: '_______')]),
    small(<Seg>[t('Fee Paid: '), f(v, 'feePaid', fallback: '_______')]),
    small(<Seg>[tb('Consul of the Republic of the Philippines')]),
  ];
}
