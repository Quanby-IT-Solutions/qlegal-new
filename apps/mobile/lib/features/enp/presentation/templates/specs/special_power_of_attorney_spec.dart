import 'package:mobile/features/enp/presentation/templates/template_model.dart';

const List<String> civilStatusOptions = <String>[
  'single',
  'married',
  'widowed',
  'legally separated',
  'annulled',
];

/// Special Power of Attorney, after web `special-power-of-attorney-editor.tsx`.
TemplateSpec specialPowerOfAttorneySpec() => TemplateSpec(
  id: 'special-power-of-attorney',
  whatYouNeed: const <String>[
    'Principal and agent',
    'Powers granted and property',
    'Signing',
    "Notary's details",
  ],
  defaults: () => <String, dynamic>{
    for (final String k in _keys) k: '',
    'principalMaritalStatus': 'single',
    'powersGranted':
        'to execute and perform every act necessary to render effective the power to sell the foregoing properties',
    'propertyDescription': 'property more particularly described as follows:',
  },
  steps: const <TStep>[
    TStep('Principal and agent', <TSection>[
      TSection('Principal', <TItem>[
        TField('principalName', 'Principal name', required: true),
        TField(
          'principalAge',
          'Age',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 3,
        ),
        TField(
          'principalMaritalStatus',
          'Marital status',
          type: TFieldType.select,
          options: civilStatusOptions,
          allowOther: true,
        ),
        TField('principalResidence', 'Residence', type: TFieldType.multiline),
        TField(
          'principalPostalAddress',
          'Postal address',
          type: TFieldType.multiline,
        ),
      ]),
      TSection('Agent', <TItem>[
        TField('agentName', 'Agent name', required: true),
        TField(
          'agentPostalAddress',
          'Agent postal address',
          type: TFieldType.multiline,
        ),
      ]),
    ]),
    TStep('Powers and property', <TSection>[
      TSection('Powers', <TItem>[
        TField(
          'powersGranted',
          'Powers granted',
          type: TFieldType.multiline,
          helper:
              'Completes "full power and authority to execute and perform every act necessary to render effective the power to …".',
        ),
        TField(
          'propertyDescription',
          'Property description',
          type: TFieldType.multiline,
          helper: 'Appears in act 1.',
        ),
      ]),
    ]),
    TStep('Signing', <TSection>[
      TSection('Execution', <TItem>[
        TField(
          'executionDay',
          'Execution day',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
        ),
        TField('executionMonth', 'Execution month'),
        TField(
          'executionYear',
          'Execution year (20__)',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
        ),
        TField('executionPlace', 'Execution place'),
        TField('cityProvince', 'City/Province'),
      ]),
    ]),
    TStep("Notary's details", <TSection>[
      TSection('Notary', <TItem>[
        TField('notaryName', 'Notary name'),
        TField('notaryCommissionNo', 'Commission number'),
        TField('notaryCommissionValidUntil', 'Commission valid until'),
        TField('rollOfAttorneysNo', 'Roll of Attorneys No.'),
      ]),
      TSection('Dues and compliance', <TItem>[
        TField('ibpNo', 'IBP No.'),
        TField('ibpDateChapter', 'IBP date/chapter'),
        TField('ptrNo', 'PTR No.'),
        TField('ptrDateLocation', 'PTR date/location'),
        TField('mcleNo', 'MCLE No.'),
        TField('mcleDate', 'MCLE date'),
      ]),
    ]),
  ],
  document: _document,
);

const List<String> _keys = <String>[
  'principalName',
  'principalAge',
  'principalResidence',
  'principalPostalAddress',
  'agentName',
  'agentPostalAddress',
  'executionDay',
  'executionMonth',
  'executionYear',
  'executionPlace',
  'cityProvince',
  'notaryName',
  'notaryCommissionNo',
  'notaryCommissionValidUntil',
  'rollOfAttorneysNo',
  'ibpNo',
  'ibpDateChapter',
  'ptrNo',
  'ptrDateLocation',
  'mcleNo',
  'mcleDate',
];

List<DocBlock> _document(Values v) => <DocBlock>[
  title('SPECIAL POWER OF ATTORNEY'),
  para(<Seg>[tb('KNOW ALL MEN BY THESE PRESENTS:')]),
  para(<Seg>[
    t('WE, '),
    f(v, 'principalName'),
    t(', '),
    f(v, 'principalMaritalStatus', fallback: ''),
    t(', of legal age, with residence and postal address at '),
    f(v, 'principalResidence'),
    t(', '),
    f(v, 'principalPostalAddress'),
    t(
      ', do hereby APPOINT our true and legal representative to act for and in our '
      'name and stead and to perform the following acts:',
    ),
  ]),
  para(<Seg>[
    t(
      '1. To ask for sale, and come to an agreement with the prospective buyer and '
      'therefor to receive payment from the sale of our property more particularly '
      'described as follows: ',
    ),
    f(v, 'propertyDescription'),
  ]),
  para(<Seg>[
    t(
      'HEREBY GRANTING unto our representative full power and authority to execute '
      'and perform every act necessary to render effective the power to ',
    ),
    f(v, 'powersGranted'),
    t(
      ', as though we ourselves, have so performed, and HEREBY APPROVING ALL that he '
      'may do by virtue hereof with full right of substitution of his person and '
      'revocation of this instrument.',
    ),
  ]),
  para(<Seg>[
    t('IN WITNESS WHEREOF, WE HAVE HEREUNTO SET OUR HANDS THIS '),
    f(v, 'executionDay'),
    t(' DAY OF '),
    f(v, 'executionMonth', upper: true),
    t(', 20'),
    f(v, 'executionYear'),
    t(' AT '),
    f(v, 'executionPlace', upper: true),
    t('.'),
  ]),
  signature(<Seg>[
    t('___________________________\n'),
    f(v, 'principalName'),
    t('\n(Name of Principal)'),
  ]),
  signature(<Seg>[
    t('___________________________\n'),
    f(v, 'agentName'),
    t('\n(Name of Agent/Attorney-in-Fact)'),
  ]),
  centered(<Seg>[tb('Republic of the Philippines')]),
  centered(<Seg>[f(v, 'cityProvince')]),
  para(<Seg>[t('BEFORE ME, personally appeared:')]),
  docTable(<DocRow>[
    <DocCell>[
      cellText('Name', bold: true),
      cellText('CTC Number', bold: true),
      cellText('Date/Place Issued', bold: true),
    ],
    <DocCell>[
      cellText('_____________'),
      cellText('_____________'),
      cellText('_____________'),
    ],
  ]),
  para(<Seg>[
    t(
      'Known to me and to me known to be the same persons who executed the foregoing '
      'instrument and acknowledged to me that the same is their free and voluntary '
      'act and deed.',
    ),
  ]),
  para(<Seg>[
    t('WITNESS MY HAND AND SEAL, on the date and place first above written.'),
  ]),
  small(<Seg>[f(v, 'notaryName')]),
  small(<Seg>[t('Notary Public for '), f(v, 'cityProvince')]),
  small(<Seg>[t('Notarial Commission No. '), f(v, 'notaryCommissionNo')]),
  small(<Seg>[t('Until '), f(v, 'notaryCommissionValidUntil')]),
  small(<Seg>[t('Roll of Attorneys No. '), f(v, 'rollOfAttorneysNo')]),
  small(<Seg>[t('IBP No. '), f(v, 'ibpNo'), t(' / '), f(v, 'ibpDateChapter')]),
  small(<Seg>[t('PTR No. '), f(v, 'ptrNo'), t(' / '), f(v, 'ptrDateLocation')]),
  small(<Seg>[
    t('MCLE Compliance No. '),
    f(v, 'mcleNo'),
    t(' / '),
    f(v, 'mcleDate'),
  ]),
];
