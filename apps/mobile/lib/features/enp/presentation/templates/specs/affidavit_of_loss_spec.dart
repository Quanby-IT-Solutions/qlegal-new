import 'package:mobile/features/enp/presentation/templates/template_amounts.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// Affidavit of Loss. Keys and wording follow web `affidavit-of-loss-editor.tsx` so a
/// document saved here opens there.
TemplateSpec affidavitOfLossSpec() => TemplateSpec(
  id: 'affidavit-of-loss',
  whatYouNeed: const <String>[
    'Affiant details',
    'Lost item and circumstances',
    'Signing and oath',
    'Government-issued IDs',
  ],
  defaults: () => <String, dynamic>{
    for (final String k in _keys) k: '',
    'affiantLabelLeft': 'Affiant',
    'affiantLabelRight': 'Affiant',
  },
  steps: const <TStep>[
    TStep('Affiant', <TSection>[
      TSection('Affiant', <TItem>[
        TField(
          'city',
          'City',
          hint: 'e.g. Manila',
          helper: 'Appears in the venue line.',
        ),
        TField(
          'affiantName',
          'Affiant full name',
          hint: 'Full legal name',
          required: true,
          helper: 'Appears in the opening paragraph.',
        ),
        TField(
          'legalAge',
          'Legal age',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 3,
          hint: 'e.g. 35',
        ),
        TField(
          'address',
          'Residential address',
          type: TFieldType.multiline,
          hint: 'Complete address',
        ),
      ]),
    ]),
    TStep('Lost item', <TSection>[
      TSection('Lost item', <TItem>[
        TField(
          'itemType',
          'Item type',
          hint: 'e.g. ID card, wallet',
          helper: 'Appears in paragraph 3.',
        ),
        TField(
          'itemDescription',
          'Item description',
          type: TFieldType.multiline,
          hint: "e.g. Driver's License, Passport",
          helper: 'Appears in paragraph 1.',
        ),
        TField(
          'dateOfLoss',
          'Date of loss',
          type: TFieldType.date,
          helper: 'Appears in paragraph 2. Optional — same as on the web.',
        ),
        TField(
          'lossCircumstances',
          'How it was lost',
          type: TFieldType.multiline,
          maxLength: 500,
          hint: 'e.g. my license must have slipped from my pocket…',
          helper: 'Appears in paragraph 2.',
        ),
      ]),
      TSection('Search and report', <TItem>[
        TField(
          'searchDescription',
          'Search made',
          type: TFieldType.multiline,
          hint: 'e.g. Retraced my route and asked the terminal office',
        ),
        TField(
          'reportingTo',
          'Reporting to',
          hint: 'e.g. Land Transportation Office',
        ),
      ]),
    ]),
    TStep('Signing', <TSection>[
      TSection('Signing details', <TItem>[
        TField(
          'affiantLabelLeft',
          'Left signature label',
          hint: 'e.g. Affiant',
        ),
        TField(
          'affiantLabelRight',
          'Right signature label',
          hint: 'e.g. Affiant',
        ),
        TField(
          'witnessDay',
          'Day of signing',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
          hint: 'e.g. 12',
        ),
        TField('witnessMonth', 'Month of signing', hint: 'e.g. June'),
        TField(
          'witnessYear',
          'Year of signing (20__)',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
          hint: 'e.g. 26',
        ),
        TField('witnessCity', 'City of signing', hint: 'e.g. Manila'),
      ]),
      TSection('Sworn before notary', <TItem>[
        TField(
          'swornDay',
          'Sworn day',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
          hint: 'e.g. 12',
        ),
        TField('swornMonth', 'Sworn month', hint: 'e.g. June'),
        TField(
          'swornYear',
          'Sworn year (20__)',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
          hint: 'e.g. 26',
        ),
      ]),
    ]),
    TStep('IDs', <TSection>[
      TSection('ID 1', <TItem>[
        TField('govId1Type', 'ID type', hint: "e.g. Driver's License"),
        TField('govId1Number', 'ID number', hint: 'e.g. N01-23-456789'),
        TField(
          'govId1ValidUntil',
          'Valid until',
          hint: 'e.g. 12/31/2027',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
      ]),
      TSection('ID 2 (optional)', <TItem>[
        TField('govId2Type', 'ID type'),
        TField('govId2Number', 'ID number'),
        TField(
          'govId2ValidUntil',
          'Valid until',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
      ]),
      TSection('ID 3 (optional)', <TItem>[
        TField('govId3Type', 'ID type'),
        TField('govId3Number', 'ID number'),
        TField(
          'govId3ValidUntil',
          'Valid until',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
      ]),
    ]),
  ],
  document: _document,
);

const List<String> _keys = <String>[
  'city',
  'affiantName',
  'legalAge',
  'address',
  'itemDescription',
  'dateOfLoss',
  'numberOfItems',
  'itemType',
  'lossCircumstances',
  'searchDescription',
  'reportingTo',
  'witnessDay',
  'witnessMonth',
  'witnessYear',
  'witnessCity',
  'swornDay',
  'swornMonth',
  'swornYear',
  'govId1Type',
  'govId1Number',
  'govId1ValidUntil',
  'govId2Type',
  'govId2Number',
  'govId2ValidUntil',
  'govId3Type',
  'govId3Number',
  'govId3ValidUntil',
  'docNo',
  'pageNo',
  'bookNo',
  'seriesOf',
];

List<DocBlock> _document(Values v) {
  final DateTime? loss = parseIsoDate(sv(v, 'dateOfLoss'));
  final String left = sv(v, 'affiantLabelLeft').trim().isEmpty
      ? 'Affiant'
      : sv(v, 'affiantLabelLeft');
  final String right = sv(v, 'affiantLabelRight').trim().isEmpty
      ? 'Affiant'
      : sv(v, 'affiantLabelRight');
  return <DocBlock>[
    small(<Seg>[tb('REPUBLIC OF THE PHILIPPINES')]),
    small(<Seg>[t('CITY OF '), f(v, 'city'), t('        ) S.S.')]),
    spacer,
    title('AFFIDAVIT OF LOSS'),
    para(<Seg>[
      t('I, '),
      f(v, 'affiantName'),
      t(', of legal age, '),
      f(v, 'legalAge', fallback: '__'),
      t(', and residing at '),
      f(v, 'address'),
      t(
        ' after having been duly sworn to according to law hereby depose and state:',
      ),
    ]),
    item(<Seg>[
      tb('1.  '),
      t('That I am the owner of a '),
      f(v, 'itemDescription'),
      t(';'),
    ]),
    item(<Seg>[
      tb('2.  '),
      t('That on the '),
      fv(
        'dateOfLoss',
        loss == null ? '' : formatLossDate(loss),
        fallback: '____ day of _____________, ______',
      ),
      t(', '),
      f(
        v,
        'lossCircumstances',
        fallback: '___________________________________________',
      ),
      t(';'),
    ]),
    item(<Seg>[
      tb('3.  '),
      t('That after diligent search '),
      f(v, 'searchDescription'),
      t(', my '),
      f(v, 'itemType', fallback: '______________'),
      t(' was nowhere to be found anymore;'),
    ]),
    item(<Seg>[
      tb('4.  '),
      t(
        'That I am executing this affidavit in order to attest to the truth of the '
        'foregoing circumstances and for the purpose of reporting the loss to the ',
      ),
      f(v, 'reportingTo'),
      t('.'),
    ]),
    spacer,
    para(<Seg>[
      ti('IN WITNESS WHEREOF, I have hereunto set my hand this '),
      f(v, 'witnessDay', fallback: '___'),
      ti(' day of '),
      f(v, 'witnessMonth', fallback: '_______'),
      ti(', 20'),
      f(v, 'witnessYear', fallback: '__'),
      ti(' at the City of '),
      f(v, 'witnessCity', fallback: '_______________'),
      ti('.'),
    ]),
    signature(<Seg>[t('______________________\n$left')]),
    signature(<Seg>[t('______________________\n$right')]),
    small(<Seg>[
      t('SUBSCRIBED AND SWORN to before me this '),
      f(v, 'swornDay', fallback: '__'),
      t(' day of '),
      f(v, 'swornMonth', fallback: '_____________'),
      t(' 20'),
      f(v, 'swornYear', fallback: '__'),
      t(', affiant exhibited a competent proof of their Identity:'),
    ]),
    docTable(<DocRow>[
      <DocCell>[
        cellText('Govt. Issued I.D.', bold: true),
        cellText('ID Number', bold: true),
        cellText('Valid Until', bold: true),
      ],
      for (final int n in <int>[1, 2, 3])
        <DocCell>[
          cell(<Seg>[f(v, 'govId${n}Type', fallback: '______________')]),
          cell(<Seg>[f(v, 'govId${n}Number', fallback: '____________')]),
          cell(<Seg>[f(v, 'govId${n}ValidUntil', fallback: '__________')]),
        ],
    ]),
  ];
}
