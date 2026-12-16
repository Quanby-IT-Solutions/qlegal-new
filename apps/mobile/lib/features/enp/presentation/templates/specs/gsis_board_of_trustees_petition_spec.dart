import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// GSIS Board of Trustees Petition, after web `gsis-board-of-trustees-petition-editor.tsx`.
TemplateSpec gsisBoardOfTrusteesPetitionSpec() => TemplateSpec(
  id: 'gsis-board-of-trustees-petition',
  whatYouNeed: const <String>[
    'Case details',
    'Statement of facts and arguments',
    'Prayer and signatory',
    'Verification',
    'Copy furnished',
  ],
  pages: 2,
  defaults: () => <String, dynamic>{
    for (final String k in _keys) k: '',
    'verificationStatement4': _statement4,
    'subscribedYear': '2016',
    'copyFurnishedLabel': 'Copy furnished:',
    'copyFurnishedTitle': 'COMMITTEE ON CLAIMS',
    'copyFurnishedOffice': 'Government Service Insurance System',
    'copyFurnishedAddress': 'Pasay City, Metro Manila',
  },
  steps: <TStep>[
    const TStep('Case details', <TSection>[
      TSection('Case', <TItem>[
        TField('caseTitle', 'Case Title'),
        TField(
          'committeeDecisionDate',
          'Committee Decision Date',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField('petitionerName', 'Petitioner Name'),
        TField('gsisCaseNo', 'GSIS Case No.'),
        TField('committeeCaseNo', 'Committee Case No.'),
        TField(
          'timelinessText',
          'Timeliness of Petition',
          type: TFieldType.multiline,
        ),
      ]),
    ]),
    TStep('Facts and arguments', <TSection>[
      TSection('Statement of Facts', <TItem>[
        for (int i = 1; i <= 5; i++)
          TField('statementOfFacts$i', 'Statement of Facts $i'),
      ]),
      TSection('Arguments and Discussion', <TItem>[
        for (int i = 1; i <= 4; i++)
          TField('argumentsLine$i', 'Arguments Line $i'),
      ]),
    ]),
    const TStep('Prayer and signatory', <TSection>[
      TSection('Prayer', <TItem>[
        TField('prayerText', 'Prayer', type: TFieldType.multiline),
      ]),
      TSection('Signatory', <TItem>[
        TField('datePlace', 'Date, Place'),
        TField('signatoryName', 'Signatory Name'),
        TField('signatoryTitle', 'Signatory Title / Second Line'),
      ]),
    ]),
    const TStep('Verification', <TSection>[
      TSection('Verification / Certification', <TItem>[
        TField('verificationPetitionerName', 'Verification Petitioner Name'),
        TField('verificationResidence', 'Verification Residence'),
        TField(
          'verificationLegalAge',
          'Verification Legal Age',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 3,
        ),
        TField(
          'verificationStatement4',
          'Verification Paragraph 4',
          type: TFieldType.multiline,
        ),
      ]),
      TSection('Subscribed and sworn', <TItem>[
        TField(
          'subscribedDay',
          'Subscribed Day',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
        ),
        TField('subscribedMonth', 'Subscribed Month'),
        TField(
          'subscribedYear',
          'Subscribed Year',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 4,
        ),
        TField('idDescription', 'ID Description'),
        TField('idNumber', 'ID Number'),
      ]),
    ]),
    const TStep('Copy furnished', <TSection>[
      TSection('Copy furnished', <TItem>[
        TField(
          'copyFurnishedLabel',
          'Copy Furnished Label',
          hint: 'Copy furnished:',
        ),
        TField(
          'copyFurnishedTitle',
          'Copy Furnished Title',
          hint: 'COMMITTEE ON CLAIMS',
        ),
        TField(
          'copyFurnishedOffice',
          'Copy Furnished Office',
          hint: 'Government Service Insurance System',
        ),
        TField(
          'copyFurnishedAddress',
          'Copy Furnished Address',
          hint: 'Pasay City, Metro Manila',
        ),
      ]),
    ]),
  ],
  document: _document,
);

const String _statement4 =
    'That no similar action has been filed or is pending before the Supreme Court, the '
    'Court of Appeals, or any other court, tribunal, or agency and that should there be '
    'any, I undertake to promptly inform such fact to this Honorable Board within five '
    '(5) days from knowledge.';

const List<String> _keys = <String>[
  'caseTitle',
  'committeeDecisionDate',
  'petitionerName',
  'gsisCaseNo',
  'committeeCaseNo',
  'timelinessText',
  'statementOfFacts1',
  'statementOfFacts2',
  'statementOfFacts3',
  'statementOfFacts4',
  'statementOfFacts5',
  'argumentsLine1',
  'argumentsLine2',
  'argumentsLine3',
  'argumentsLine4',
  'prayerText',
  'datePlace',
  'signatoryName',
  'signatoryTitle',
  'verificationPetitionerName',
  'verificationResidence',
  'verificationLegalAge',
  'verificationStatement4',
  'subscribedDay',
  'subscribedMonth',
  'subscribedYear',
  'idDescription',
  'idNumber',
  'copyFurnishedLabel',
  'copyFurnishedTitle',
  'copyFurnishedOffice',
  'copyFurnishedAddress',
];

List<DocBlock> _document(Values v) {
  final bool hasCopyFurnished = <String>[
    'copyFurnishedLabel',
    'copyFurnishedTitle',
    'copyFurnishedOffice',
    'copyFurnishedAddress',
  ].any((String k) => sv(v, k).trim().isNotEmpty);
  const String underline = '________________';
  return <DocBlock>[
    small(<Seg>[t('Republic of the Philippines')]),
    small(<Seg>[tb('GOVERNMENT SERVICE INSURANCE SYSTEM')]),
    small(<Seg>[t('Metro Manila')]),
    spacer,
    centered(<Seg>[tb('BOARD OF TRUSTEES')]),
    spacer,
    para(<Seg>[
      tb('IN THE MATTER OF '),
      f(v, 'caseTitle', fallback: '___________', bold: true, upper: true),
    ]),
    small(<Seg>[
      t('(Case Title from the Decision of the Committee on Claims)'),
    ]),
    small(<Seg>[
      t('dated '),
      f(v, 'committeeDecisionDate', fallback: '____________'),
    ]),
    centered(<Seg>[
      f(v, 'petitionerName', fallback: '(Name of Petitioner)'),
      t(','),
    ]),
    small(<Seg>[t('(copy from COC Decision)')]),
    centered(<Seg>[ti('Petitioner.')]),
    para(<Seg>[t('GSIS Case No. '), f(v, 'gsisCaseNo', fallback: '____')]),
    small(<Seg>[
      t('[Case No. '),
      f(v, 'committeeCaseNo', fallback: '____'),
      t(']'),
    ]),
    centered(<Seg>[
      t('x - - - - - - - - - - - - - - - - - - - - - - - - - - - - - x'),
    ]),
    centered(<Seg>[t('P E T I T I O N')]),
    heading('I. Timeliness of the Petition'),
    para(<Seg>[f(v, 'timelinessText', fallback: '$underline\n$underline')]),
    heading('II. Statement of Facts'),
    for (int i = 1; i <= 5; i++)
      item(<Seg>[tb('$i.  '), f(v, 'statementOfFacts$i', fallback: underline)]),
    heading('III. Arguments and Discussion'),
    for (int i = 1; i <= 4; i++)
      para(<Seg>[f(v, 'argumentsLine$i', fallback: underline)]),
    spacer,
    heading('IV. Prayer'),
    para(<Seg>[f(v, 'prayerText', fallback: '$underline\n$underline')]),
    spacer,
    para(<Seg>[f(v, 'datePlace', fallback: '(Date, Place)')]),
    signature(<Seg>[
      f(v, 'signatoryName', fallback: underline),
      t('\n(Name of Petitioner or counsel)'),
    ]),
    signature(<Seg>[f(v, 'signatoryTitle', fallback: underline)]),
    spacer,
    para(<Seg>[tb('VERIFICATION / CERTIFICATION')]),
    para(<Seg>[
      t('I, '),
      f(v, 'verificationPetitionerName', fallback: '(Name of Petitioner)'),
      t(', resident of '),
      f(v, 'verificationResidence', fallback: underline),
      t(
        ', of legal age, and after having been duly sworn to in accordance with law, '
        'hereby depose and state:',
      ),
    ]),
    indent(<Seg>[
      tb('1.  '),
      t('That I am the petitioner in the above-titled case;'),
    ]),
    indent(<Seg>[
      tb('2.  '),
      t('That I caused the preparation and filing of the foregoing Petition;'),
    ]),
    indent(<Seg>[
      tb('3.  '),
      t(
        'That I have read and fully understood the contents thereof and that the same '
        'are true and correct based on my personal knowledge and/or based on authentic '
        'records; and',
      ),
    ]),
    indent(<Seg>[
      tb('4.  '),
      f(v, 'verificationStatement4', fallback: underline),
    ]),
    spacer,
    para(<Seg>[
      t('SUBSCRIBED AND SWORN TO BEFORE ME this '),
      f(v, 'subscribedDay', fallback: '____'),
      t(' day of '),
      f(v, 'subscribedMonth', fallback: '________'),
      t(', '),
      f(v, 'subscribedYear', fallback: '2016'),
      t(', affiant exhibiting to me his '),
      f(v, 'idDescription', fallback: underline),
      t(' with No. '),
      f(v, 'idNumber', fallback: underline),
      t('.'),
    ]),
    if (hasCopyFurnished) ...<DocBlock>[
      spacer,
      para(<Seg>[f(v, 'copyFurnishedLabel', fallback: 'Copy furnished:')]),
      para(<Seg>[
        f(
          v,
          'copyFurnishedTitle',
          fallback: 'COMMITTEE ON CLAIMS',
          bold: true,
          upper: true,
        ),
      ]),
      para(<Seg>[
        f(
          v,
          'copyFurnishedOffice',
          fallback: 'Government Service Insurance System',
        ),
      ]),
      para(<Seg>[
        f(v, 'copyFurnishedAddress', fallback: 'Pasay City, Metro Manila'),
      ]),
    ],
  ];
}
