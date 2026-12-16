import 'package:mobile/features/enp/presentation/templates/template_model.dart';

const List<String> _blankKeys = <String>[
  'city',
  'lessorName',
  'lessorAge',
  'lessorAddress',
  'lesseeName',
  'lesseeAge',
  'lesseeAddress',
  'contractDay',
  'contractYear',
  'propertyAddress',
  'leaseStartDate',
  'leaseEndDate',
  'monthlyRent',
  'rentDueDay',
  'depositAmount',
  'witnessDay',
  'witnessMonth',
  'witnessYear',
  'witnessCity',
  'witness1Name',
  'witness2Name',
  'notaryCity',
  'ackDay',
  'ackMonth',
  'ackYear',
  'idType',
  'idNumber',
  'idValidUntil',
];

/// Contract of Lease, after web `contract-of-lease-editor.tsx`.
TemplateSpec contractOfLeaseSpec() => TemplateSpec(
  id: 'contract-of-lease',
  pages: 3,
  whatYouNeed: const <String>[
    'Parties',
    'Lease Terms',
    'Signatures and Witnesses',
    'Acknowledgement',
  ],
  defaults: () => <String, dynamic>{
    for (final String k in _blankKeys) k: '',
    'lessorCivilStatus': 'married',
    'lesseeCivilStatus': 'married',
    'contractMonth': 'August',
    'contractCity': 'Makati',
    'lesseeSignatureName': 'Signature of Lessee',
    'lessorSignatureName': 'Signature of Lessor',
    'idPresentedBy': 'LESSOR/LESSEE',
  },
  steps: const <TStep>[
    TStep('Parties', <TSection>[
      TSection('Parties', <TItem>[
        TField('city', 'City (header)'),
        TField('lessorName', 'Lessor Name'),
        TField(
          'lessorAge',
          'Lessor Age',
          type: TFieldType.number,
          digitsOnly: true,
        ),
        TField('lessorCivilStatus', 'Lessor Civil Status'),
        TField('lessorAddress', 'Lessor Address'),
        TField('lesseeName', 'Lessee Name'),
        TField(
          'lesseeAge',
          'Lessee Age',
          type: TFieldType.number,
          digitsOnly: true,
        ),
        TField('lesseeCivilStatus', 'Lessee Civil Status'),
        TField('lesseeAddress', 'Lessee Address'),
      ]),
    ]),
    TStep('Lease Terms', <TSection>[
      TSection('Lease Terms', <TItem>[
        TField(
          'contractDay',
          'Contract Day',
          type: TFieldType.number,
          digitsOnly: true,
        ),
        TField('contractMonth', 'Contract Month'),
        TField(
          'contractYear',
          'Contract Year',
          type: TFieldType.number,
          digitsOnly: true,
        ),
        TField('contractCity', 'Contract City'),
        TField('propertyAddress', 'Property Address'),
        TField(
          'leaseStartDate',
          'Lease Start Date',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField(
          'leaseEndDate',
          'Lease End Date',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField('monthlyRent', 'Monthly Rent'),
        TField(
          'rentDueDay',
          'Rent Due Day',
          type: TFieldType.number,
          digitsOnly: true,
        ),
        TField('depositAmount', 'Deposit Amount'),
      ]),
    ]),
    TStep('Signatures and Witnesses', <TSection>[
      TSection('Signatures and Witnesses', <TItem>[
        TField(
          'witnessDay',
          'Witness Day',
          type: TFieldType.number,
          digitsOnly: true,
        ),
        TField('witnessMonth', 'Witness Month'),
        TField(
          'witnessYear',
          'Witness Year',
          type: TFieldType.number,
          digitsOnly: true,
        ),
        TField('witnessCity', 'Witness City'),
        TField('lesseeSignatureName', 'Lessee Signature Label'),
        TField('lessorSignatureName', 'Lessor Signature Label'),
        TField('witness1Name', 'Witness 1 Name'),
        TField('witness2Name', 'Witness 2 Name'),
      ]),
    ]),
    TStep('Acknowledgement', <TSection>[
      TSection('Acknowledgement', <TItem>[
        TField('notaryCity', 'Notary City'),
        TField('ackDay', 'Ack Day', type: TFieldType.number, digitsOnly: true),
        TField('ackMonth', 'Ack Month'),
        TField(
          'ackYear',
          'Ack Year (2 digits)',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
        ),
        TField('idPresentedBy', 'ID Presented By'),
        TField('idType', 'ID Type'),
        TField('idNumber', 'ID Number'),
        TField('idValidUntil', 'ID Valid Until'),
      ]),
    ]),
  ],
  document: _document,
);

List<DocBlock> _document(Values v) => <DocBlock>[
  small(<Seg>[t('s.s.')]),
  title('CONTRACT OF LEASE'),
  centered(<Seg>[t('KNOW ALL MEN BY THESE PRESENTS:')]),
  para(<Seg>[
    t('This CONTRACT OF LEASE, made and entered into this '),
    f(v, 'contractDay', fallback: '___'),
    t(' day of '),
    f(v, 'contractMonth'),
    t(', '),
    f(v, 'contractYear'),
    t(' at the City of '),
    f(v, 'contractCity'),
    t(', by and between: '),
    f(v, 'lessorName'),
    t(', of legal age, '),
    f(v, 'lessorCivilStatus'),
    t(', and residing at '),
    f(v, 'lessorAddress'),
    t(', and hereinafter referred to as the LESSOR,'),
  ]),
  centered(<Seg>[t('-and-')]),
  para(<Seg>[
    f(v, 'lesseeName'),
    t(', also of legal age, '),
    f(v, 'lesseeCivilStatus'),
    t(' and residing at '),
    f(v, 'lesseeAddress'),
    t(', and hereinafter referred to as the LESSEE,'),
  ]),
  centered(<Seg>[t('WITNESSETH: That')]),
  para(<Seg>[
    t(
      'WHEREAS, the LESSOR is the registered and absolute owner of a house and lot situated at ',
    ),
    f(v, 'propertyAddress'),
    t(';'),
  ]),
  para(<Seg>[
    t(
      'WHEREAS, the LESSEE is willing to lease said property from the LESSOR under the '
      'following terms and conditions:',
    ),
  ]),
  item(<Seg>[
    t('1. That the lease shall be for a period of one year from '),
    f(v, 'leaseStartDate'),
    t(' up to '),
    f(v, 'leaseEndDate'),
    t(';'),
  ]),
  item(<Seg>[
    t('2. That the LESSEE shall pay a monthly rental of '),
    f(v, 'monthlyRent'),
    t(', Philippine Currency, payable every '),
    f(v, 'rentDueDay'),
    t(' day of the month;'),
  ]),
  item(<Seg>[
    t('3. That the LESSEE upon signing pays '),
    f(v, 'depositAmount'),
    t(' pesos, representing two (2) months deposit and one (1) month advance.'),
  ]),
  item(<Seg>[
    t(
      '4. That electric and water bills shall be for the account of the LESSEE.',
    ),
  ]),
  item(<Seg>[
    t(
      '5. That the leased premises shall be devoted exclusively for residential purposes only.',
    ),
  ]),
  item(<Seg>[
    t(
      '6. That all improvements introduced on the premises shall require prior consent of the LESSOR.',
    ),
  ]),
  item(<Seg>[
    t(
      '7. That any expenses for repair arising from damage caused by the LESSEE shall be '
      'shouldered by the LESSEE.',
    ),
  ]),
  item(<Seg>[
    t(
      '8. That the leased premises shall not be subleased to any other person or entity '
      'without written consent and approval of the LESSOR.',
    ),
  ]),
  item(<Seg>[
    t(
      '9. That if said premises is not surrendered to the LESSOR at the expiration of the '
      'lease contract, the LESSEE shall be responsible to the LESSOR for all damages.',
    ),
  ]),
  item(<Seg>[
    t(
      '10. That the LESSEE shall return the leased premises at expiration in as good '
      'condition as reasonable wear and tear will permit.',
    ),
  ]),
  item(<Seg>[
    t(
      '11. That in case the LESSEE has arrears in rental payments and is unable to pay said '
      'arrears before vacating, the LESSOR may take possession of tenant property to offset '
      'arrears.',
    ),
  ]),
  item(<Seg>[
    t(
      '12. That in case the leased premises is abandoned, vacated or deserted for one (1) '
      'week, the LESSOR may enter and repossess the premises without prejudice to legal '
      'action.',
    ),
  ]),
  item(<Seg>[
    t(
      '13. That the LESSOR reserves the right to increase the rental rate by ten percent '
      '(10%) per year after one (1) year and the contract is renewed by mutual agreement.',
    ),
  ]),
  item(<Seg>[
    t(
      '14. That the LESSEE is obliged to observe cleanliness and maintain peaceful condition '
      'inside and outside the premises.',
    ),
  ]),
  item(<Seg>[
    t(
      '15. That the LESSEE warrants that all provisions of this contract were read and understood.',
    ),
  ]),
  para(<Seg>[
    t('IN WITNESS WHEREOF, the parties have hereunto set their hands this '),
    f(v, 'witnessDay', fallback: '___'),
    t(' day of '),
    f(v, 'witnessMonth'),
    t(', '),
    f(v, 'witnessYear'),
    t(' at the City of '),
    f(v, 'witnessCity'),
    t(', Philippines.'),
  ]),
  signature(<Seg>[
    f(v, 'lesseeSignatureName', fallback: 'Signature of Lessee'),
  ]),
  signature(<Seg>[
    f(v, 'lessorSignatureName', fallback: 'Signature of Lessor'),
  ]),
  centered(<Seg>[t('SIGNED IN THE PRESENCE OF:')]),
  signature(<Seg>[f(v, 'witness1Name')]),
  signature(<Seg>[f(v, 'witness2Name')]),
  para(<Seg>[t('REPUBLIC OF THE PHILIPPINES)')]),
  para(<Seg>[f(v, 'notaryCity'), t(' ) S.S.')]),
  centered(<Seg>[tb('ACKNOWLEDGEMENT')]),
  para(<Seg>[
    t('BEFORE ME, a Notary Public for and in '),
    f(v, 'notaryCity'),
    t(', this '),
    f(v, 'ackDay', fallback: '___'),
    t(' day of '),
    f(v, 'ackMonth'),
    t(', 20'),
    f(v, 'ackYear', fallback: '__'),
    t(', personally came and appeared '),
    f(v, 'idPresentedBy'),
    t(' showing a competent proof of identification: '),
    f(v, 'idType'),
    t(' '),
    f(v, 'idNumber'),
    t(' valid until '),
    f(v, 'idValidUntil'),
    t(
      ', known to me and to me known to be the same person who executed the foregoing '
      'instrument and acknowledged that the same is his free and voluntary act and deed.',
    ),
  ]),
  para(<Seg>[t('WITNESS MY HAND AND SEAL....................')]),
];
