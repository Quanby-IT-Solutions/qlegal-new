import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// Sworn Statement of Assets, Liabilities and Net Worth, after web
/// `sworn-statement-assets-liabilities-net-worth-editor.tsx`.
TemplateSpec swornStatementAssetsLiabilitiesNetWorthSpec() => TemplateSpec(
  id: 'sworn-statement-assets-liabilities-net-worth',
  whatYouNeed: const <String>[
    'Declarant',
    'Spouse',
    'Unmarried children',
    'Real and personal properties',
    'Liabilities',
    'Business interests',
    'Relatives in government service',
    'Signing and oath',
  ],
  pages: 3,
  defaults: () => <String, dynamic>{
    for (final String k in _scalarKeys) k: '',
    'filingType': 'not-applicable',
    'householdChildren': _rows(4, _childKeys),
    'realProperties': _rows(2, _realKeys),
    'personalProperties': _rows(4, _personalKeys),
    'liabilities': _rows(4, _liabilityKeys),
    'businessInterests': _rows(4, _businessKeys),
    'relativesInGovernmentService': _rows(4, _relativeKeys),
  },
  steps: const <TStep>[
    TStep('Declarant', <TSection>[
      TSection('Statement', <TItem>[
        TField(
          'asOfDate',
          'As Of Date',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField(
          'filingType',
          'Filing Type',
          type: TFieldType.select,
          options: _filingTypes,
          helper: 'joint = Joint Filing, separate = Separate Filing.',
        ),
      ]),
      TSection('Declarant', <TItem>[
        TField('declarantFamilyName', 'Family Name'),
        TField('declarantFirstName', 'First Name'),
        TField('declarantMiddleInitial', 'M.I.', maxLength: 3),
        TField('declarantPosition', 'Position'),
        TField('declarantAgencyOffice', 'Agency/Office'),
        TField('declarantOfficeAddress', 'Office Address'),
      ]),
    ]),
    TStep('Spouse and children', <TSection>[
      TSection('Spouse', <TItem>[
        TField('spouseFamilyName', 'Family Name'),
        TField('spouseFirstName', 'First Name'),
        TField('spouseMiddleInitial', 'M.I.', maxLength: 3),
        TField('spousePosition', 'Position'),
        TField('spouseAgencyOffice', 'Agency/Office'),
        TField('spouseOfficeAddress', 'Office Address'),
      ]),
      TSection('Unmarried Children', <TItem>[
        TGroup('householdChildren', 'Child', <TField>[
          TField('name', 'Name'),
          TField(
            'dateOfBirth',
            'Date of Birth',
            type: TFieldType.date,
            dateFormat: TDateFormat.long,
          ),
          TField('age', 'Age'),
        ], max: 20),
      ]),
    ]),
    TStep('Assets', <TSection>[
      TSection('Real Properties', <TItem>[
        TGroup('realProperties', 'Property', <TField>[
          TField('description', 'Description'),
          TField('kind', 'Kind'),
          TField('exactLocation', 'Exact Location'),
          TField('assessedValue', 'Assessed Value'),
          TField('currentFairMarketValue', 'Current Fair Market Value'),
          TField('acquisitionYear', 'Year'),
          TField('acquisitionMode', 'Mode'),
          TField('acquisitionCost', 'Acquisition Cost'),
        ], max: 20),
      ]),
      TSection('Personal Properties', <TItem>[
        TGroup('personalProperties', 'Property', <TField>[
          TField('description', 'Description'),
          TField('yearAcquired', 'Year Acquired'),
          TField('acquisitionCostAmount', 'Acquisition Cost/Amount'),
        ], max: 20),
        TField('totalAssets', 'Subtotal (Assets)'),
      ]),
    ]),
    TStep('Liabilities', <TSection>[
      TSection('Liabilities', <TItem>[
        TGroup('liabilities', 'Liability', <TField>[
          TField('nature', 'Nature'),
          TField('creditor', 'Name of Creditors'),
          TField('outstandingBalance', 'Outstanding Balance'),
        ], max: 20),
        TField('totalLiabilities', 'Total Liabilities'),
        TField('netWorth', 'Net Worth'),
      ]),
    ]),
    TStep('Interests and relatives', <TSection>[
      TSection('Business Interests', <TItem>[
        TGroup('businessInterests', 'Interest', <TField>[
          TField('nameOfEntity', 'Name of Entity/Business Enterprise'),
          TField('businessAddress', 'Business Address'),
          TField(
            'natureOfBusinessInterest',
            'Nature of Business Interest/Financial Connection',
          ),
          TField(
            'dateOfAcquisition',
            'Date of Acquisition',
            type: TFieldType.date,
            dateFormat: TDateFormat.long,
          ),
        ], max: 20),
      ]),
      TSection('Relatives in Government Service', <TItem>[
        TGroup('relativesInGovernmentService', 'Relative', <TField>[
          TField('name', 'Name of Relative'),
          TField('relationship', 'Relationship'),
          TField('position', 'Position'),
          TField('agencyOfficeAddress', 'Name of Agency/Office and Address'),
        ], max: 20),
      ]),
    ]),
    TStep('Signing and oath', <TSection>[
      TSection('Statement and IDs', <TItem>[
        TField(
          'statementDate',
          'Statement Date',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField('declarantGovIdType', 'Declarant ID Type'),
        TField('declarantGovIdNo', 'Declarant ID No.'),
        TField(
          'declarantGovIdDateIssued',
          'Declarant ID Date Issued',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField('spouseGovIdType', 'Spouse ID Type'),
        TField('spouseGovIdNo', 'Spouse ID No.'),
        TField(
          'spouseGovIdDateIssued',
          'Spouse ID Date Issued',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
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
        TField(
          'subscribedLocation',
          'Subscribed Location',
          hint: 'City / Municipality',
        ),
        TField('oathAdministeringName', 'Person Administering Oath'),
      ]),
    ]),
  ],
  document: _document,
);

const List<String> _filingTypes = <String>[
  'joint',
  'separate',
  'not-applicable',
];

const List<String> _scalarKeys = <String>[
  'asOfDate',
  'declarantFamilyName',
  'declarantFirstName',
  'declarantMiddleInitial',
  'declarantPosition',
  'declarantAgencyOffice',
  'declarantOfficeAddress',
  'spouseFamilyName',
  'spouseFirstName',
  'spouseMiddleInitial',
  'spousePosition',
  'spouseAgencyOffice',
  'spouseOfficeAddress',
  'totalAssets',
  'totalLiabilities',
  'netWorth',
  'statementDate',
  'declarantGovIdType',
  'declarantGovIdNo',
  'declarantGovIdDateIssued',
  'spouseGovIdType',
  'spouseGovIdNo',
  'spouseGovIdDateIssued',
  'subscribedDay',
  'subscribedMonth',
  'subscribedYear',
  'subscribedLocation',
  'oathAdministeringName',
];

const List<String> _childKeys = <String>['name', 'dateOfBirth', 'age'];
const List<String> _realKeys = <String>[
  'description',
  'kind',
  'exactLocation',
  'assessedValue',
  'currentFairMarketValue',
  'acquisitionYear',
  'acquisitionMode',
  'acquisitionCost',
];
const List<String> _personalKeys = <String>[
  'description',
  'yearAcquired',
  'acquisitionCostAmount',
];
const List<String> _liabilityKeys = <String>[
  'nature',
  'creditor',
  'outstandingBalance',
];
const List<String> _businessKeys = <String>[
  'nameOfEntity',
  'businessAddress',
  'natureOfBusinessInterest',
  'dateOfAcquisition',
];
const List<String> _relativeKeys = <String>[
  'name',
  'relationship',
  'position',
  'agencyOfficeAddress',
];

List<Map<String, String>> _rows(int n, List<String> keys) =>
    <Map<String, String>>[
      for (int i = 0; i < n; i++)
        <String, String>{for (final String k in keys) k: ''},
    ];

String _filingLabel(String value) => switch (value) {
  'joint' => 'Joint Filing',
  'separate' => 'Separate Filing',
  _ => 'Not Applicable',
};

DocRow _dataRow(Values v, String group, int i, List<String> keys) {
  final Map<String, String> row = gv(v, group)[i];
  return <DocCell>[
    for (final String k in keys)
      cell(<Seg>[
        fv('$group.$i.$k', row[k] ?? '', fallback: '______'),
      ]),
  ];
}

DocBlock _tableOf(
  Values v,
  String group,
  List<String> headers,
  List<String> keys,
) => docTable(<DocRow>[
  <DocCell>[for (final String h in headers) cellText(h, bold: true)],
  for (int i = 0; i < gv(v, group).length; i++) _dataRow(v, group, i, keys),
]);

List<DocBlock> _document(Values v) {
  return <DocBlock>[
    small(<Seg>[
      t(
        'Revised as of January 2015\nPer CSC Resolution No. 1500888\nPromulgated on January 23, 2015',
      ),
    ]),
    title('SWORN STATEMENT OF ASSETS, LIABILITIES AND NET WORTH'),
    centered(<Seg>[t('As of '), f(v, 'asOfDate')]),
    small(<Seg>[t('(Required by R.A. 6713)')]),
    small(<Seg>[
      ti(
        'Note: Husband and wife who are both public officials and employees may file the '
        'required statements jointly or separately.',
      ),
    ]),
    small(<Seg>[
      t('[ ] Joint Filing    [ ] Separate Filing    [ ] Not Applicable\n'),
      tb(_filingLabel(sv(v, 'filingType'))),
    ]),
    spacer,
    para(<Seg>[tb('DECLARANT')]),
    para(<Seg>[
      f(v, 'declarantFamilyName'),
      t(', '),
      f(v, 'declarantFirstName'),
      t(' '),
      f(v, 'declarantMiddleInitial'),
      t(' (Family Name, First Name, M.I.)'),
    ]),
    para(<Seg>[
      tb('Address: '),
      f(v, 'declarantAgencyOffice'),
      t(', '),
      f(v, 'declarantOfficeAddress'),
    ]),
    para(<Seg>[tb('Position: '), f(v, 'declarantPosition')]),
    para(<Seg>[tb('Agency/Office: '), f(v, 'declarantAgencyOffice')]),
    para(<Seg>[tb('Office Address: '), f(v, 'declarantOfficeAddress')]),
    spacer,
    para(<Seg>[tb('SPOUSE')]),
    para(<Seg>[
      f(v, 'spouseFamilyName'),
      t(', '),
      f(v, 'spouseFirstName'),
      t(' '),
      f(v, 'spouseMiddleInitial'),
      t(' (Family Name, First Name, M.I.)'),
    ]),
    para(<Seg>[tb('Position: '), f(v, 'spousePosition')]),
    para(<Seg>[tb('Agency/Office: '), f(v, 'spouseAgencyOffice')]),
    para(<Seg>[tb('Office Address: '), f(v, 'spouseOfficeAddress')]),
    spacer,
    heading(
      "UNMARRIED CHILDREN BELOW EIGHTEEN (18) YEARS OF AGE LIVING IN DECLARANT'S HOUSEHOLD",
    ),
    _tableOf(v, 'householdChildren', <String>[
      'Name',
      'Date of Birth',
      'Age',
    ], _childKeys),
    spacer,
    heading('ASSETS, LIABILITIES AND NET WORTH'),
    para(<Seg>[tb('1. Assets')]),
    para(<Seg>[ti('a. Real Properties')]),
    _tableOf(v, 'realProperties', <String>[
      'Description',
      'Kind',
      'Exact Location',
      'Assessed Value',
      'Current Fair Market Value',
      'Year',
      'Mode',
      'Acquisition Cost',
    ], _realKeys),
    para(<Seg>[t('Subtotal: '), f(v, 'totalAssets', fallback: '__________')]),
    para(<Seg>[ti('b. Personal Properties')]),
    _tableOf(v, 'personalProperties', <String>[
      'Description',
      'Year Acquired',
      'Acquisition Cost/Amount',
    ], _personalKeys),
    para(<Seg>[t('Subtotal: '), f(v, 'totalAssets', fallback: '__________')]),
    para(<Seg>[tb('2. Liabilities')]),
    _tableOf(v, 'liabilities', <String>[
      'Nature',
      'Name of Creditors',
      'Outstanding Balance',
    ], _liabilityKeys),
    para(<Seg>[
      t('Total Liabilities: '),
      f(v, 'totalLiabilities', fallback: '__________'),
    ]),
    para(<Seg>[
      tb('Net Worth: '),
      f(v, 'netWorth', fallback: '__________', bold: true),
    ]),
    spacer,
    heading('BUSINESS INTERESTS AND FINANCIAL CONNECTIONS'),
    _tableOf(v, 'businessInterests', <String>[
      'Name of Entity/Business Enterprise',
      'Business Address',
      'Nature of Business Interest/Financial Connection',
      'Date of Acquisition',
    ], _businessKeys),
    spacer,
    heading('RELATIVES IN THE GOVERNMENT SERVICE'),
    _tableOf(v, 'relativesInGovernmentService', <String>[
      'Name of Relative',
      'Relationship',
      'Position',
      'Name of Agency/Office and Address',
    ], _relativeKeys),
    spacer,
    para(<Seg>[
      t(
        'I hereby certify that these are true and correct statements of my assets, '
        'liabilities, net worth, business interests and financial connections, including '
        'those of my spouse and unmarried children below eighteen (18) years of age living '
        'in my household, and that to the best of my knowledge, the above-enumerated are '
        'names of my relatives in the government within the fourth civil degree of '
        'consanguinity or affinity.',
      ),
    ]),
    para(<Seg>[
      t(
        'I hereby authorize the Ombudsman or his/her duly authorized representative to '
        'obtain and secure from all appropriate government agencies, including the Bureau '
        'of Internal Revenue such documents that may show my assets, liabilities, net '
        'worth, business interests and financial connections, to include those of my '
        'spouse and unmarried children below 18 years of age living with me in my '
        'household covering previous years to include the year I first assumed office in '
        'government.',
      ),
    ]),
    para(<Seg>[t('Date: '), f(v, 'statementDate')]),
    signature(<Seg>[t('______________________\n(Signature of Declarant)')]),
    small(<Seg>[t('Government Issued ID: '), f(v, 'declarantGovIdType')]),
    small(<Seg>[t('ID No.: '), f(v, 'declarantGovIdNo')]),
    small(<Seg>[t('Date Issued: '), f(v, 'declarantGovIdDateIssued')]),
    signature(<Seg>[
      t('______________________\n(Signature of Co-Declarant/Spouse)'),
    ]),
    small(<Seg>[t('Government Issued ID: '), f(v, 'spouseGovIdType')]),
    small(<Seg>[t('ID No.: '), f(v, 'spouseGovIdNo')]),
    small(<Seg>[t('Date Issued: '), f(v, 'spouseGovIdDateIssued')]),
    spacer,
    para(<Seg>[
      tb('SUBSCRIBED AND SWORN to before me this '),
      f(v, 'subscribedDay', fallback: '__', bold: true),
      tb(' day of '),
      f(v, 'subscribedMonth', fallback: '__', bold: true),
      tb(', '),
      f(v, 'subscribedYear', fallback: '____', bold: true),
      tb(' at '),
      f(v, 'subscribedLocation', bold: true),
      tb(
        ', affiant exhibiting to me the above-stated government issued identification card.',
      ),
    ]),
    signature(<Seg>[t('______________________\n(Person Administering Oath)')]),
  ];
}
