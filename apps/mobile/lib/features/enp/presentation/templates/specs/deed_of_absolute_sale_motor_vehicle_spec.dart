import 'package:mobile/features/enp/presentation/templates/specs/deed_of_absolute_sale_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/special_power_of_attorney_spec.dart';
import 'package:mobile/features/enp/presentation/templates/template_amounts.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// The notarization type choice shared by the deeds (web `NotarizationTypeField`).
const TField deedNotarizationTypeField = TField(
  'notarizationType',
  'Notarization Type',
  type: TFieldType.select,
  options: <String>['ren', 'ien'],
  helper:
      'REN: remote, signed at the Electronic Notarial Facility. IEN: in person at a stated place.',
);

Map<String, String> _emptyParty() => <String, String>{
  'name': '',
  'civilStatus': 'single',
  'citizenship': 'Filipino',
  'address': '',
};

List<TField> _partyFields() => const <TField>[
  TField('name', 'Full Name'),
  TField(
    'civilStatus',
    'Civil Status',
    type: TFieldType.select,
    options: civilStatusOptions,
    initial: 'single',
  ),
  TField(
    'citizenship',
    'Citizenship',
    type: TFieldType.select,
    options: citizenshipOptions,
    allowOther: true,
    initial: 'Filipino',
  ),
  TField('address', 'Residence and Postal Address'),
];

/// Deed of Absolute Sale of Motor Vehicle, after web
/// `deed-of-absolute-sale-motor-vehicle-editor.tsx`.
TemplateSpec deedOfAbsoluteSaleMotorVehicleSpec() => TemplateSpec(
  id: 'deed-of-absolute-sale-motor-vehicle',
  pages: 2,
  whatYouNeed: const <String>[
    'Seller',
    'Buyer',
    'Consideration',
    'Motor Vehicle',
    'Execution',
    'Witnesses',
  ],
  defaults: () => <String, dynamic>{
    'sellers': <Map<String, String>>[_emptyParty()],
    'buyers': <Map<String, String>>[_emptyParty()],
    'buyerPronoun': 'his',
    'priceInWords': '',
    'priceInFigures': '',
    'vehicleMake': '',
    'vehicleModel': '',
    'vehicleYearModel': '',
    'vehicleBodyType': '',
    'vehicleColor': '',
    'vehicleChassisNo': '',
    'vehicleEngineNo': '',
    'vehiclePlateNo': '',
    'vehicleMvFileNo': '',
    'vehicleCrNo': '',
    'executionDate': '',
    'notarizationType': 'ren',
    'executionPlace': '',
    'witnesses': <String>['', ''],
  },
  steps: <TStep>[
    TStep('Parties', <TSection>[
      TSection('Seller', <TItem>[TGroup('sellers', 'Seller', _partyFields())]),
      TSection('Buyer', <TItem>[
        TGroup('buyers', 'Buyer', _partyFields()),
        TField(
          'buyerPronoun',
          'Buyer Pronoun',
          type: TFieldType.select,
          options: const <String>['his', 'her'],
          visible: (Values v) => gv(v, 'buyers').length == 1,
        ),
      ]),
    ]),
    const TStep('Consideration and vehicle', <TSection>[
      TSection('Consideration', <TItem>[
        TField(
          'priceInFigures',
          'Price in Figures (PHP)',
          type: TFieldType.peso,
          wordsKey: 'priceInWords',
          hint: '650,000.00',
        ),
        TField(
          'priceInWords',
          'Price in Words (auto-synced with figures)',
          hint: 'SIX HUNDRED FIFTY THOUSAND PESOS',
        ),
      ]),
      TSection('Motor Vehicle', <TItem>[
        TField('vehicleMake', 'Make', hint: 'Toyota'),
        TField('vehicleModel', 'Model/Series', hint: 'Vios 1.3 XLE CVT'),
        TField('vehicleYearModel', 'Year Model', hint: '2021'),
        TField('vehicleBodyType', 'Body Type', hint: 'Sedan'),
        TField('vehicleColor', 'Color', hint: 'Silver Metallic'),
        TField('vehicleChassisNo', 'Chassis/Serial No.'),
        TField('vehicleEngineNo', 'Engine/Motor No.'),
        TField('vehiclePlateNo', 'Plate No.'),
        TField('vehicleMvFileNo', 'MV File No.'),
        TField('vehicleCrNo', 'CR No.'),
      ]),
    ]),
    TStep('Execution', <TSection>[
      TSection('Execution', <TItem>[
        deedNotarizationTypeField,
        const TField(
          'executionDate',
          'Date Signed',
          type: TFieldType.date,
          dateFormat: TDateFormat.deed,
          hint: '18th day of August, 2026',
        ),
        TField(
          'executionPlace',
          'Place Signed',
          hint: 'Mandaue City, Cebu',
          visible: (Values v) => v['notarizationType'] == 'ien',
        ),
      ]),
    ]),
    const TStep('Witnesses', <TSection>[
      TSection('Witnesses', <TItem>[
        TGroup(
          'witnesses',
          'Witness',
          <TField>[TField('value', 'Name')],
          min: 0,
          max: 6,
          scalar: true,
        ),
      ]),
    ]),
  ],
  document: _document,
);

List<Seg> _partyClauses(String list, List<Map<String, String>> parties) {
  final List<Seg> out = <Seg>[];
  for (final (int i, Map<String, String> p) in parties.indexed) {
    final String sep = partySeparator(i, parties.length);
    if (sep.isNotEmpty) out.add(t(sep));
    out
      ..add(
        FieldSeg(
          '$list.$i.name',
          p['name'] ?? '',
          blankLine,
          bold: true,
          upper: true,
        ),
      )
      ..add(t(', of legal age, '))
      ..add(FieldSeg('$list.$i.civilStatus', p['civilStatus'] ?? '', blankLine))
      ..add(t(', '))
      ..add(FieldSeg('$list.$i.citizenship', p['citizenship'] ?? '', blankLine))
      ..add(t(', with residence and postal address at '))
      ..add(FieldSeg('$list.$i.address', p['address'] ?? '', blankLine));
  }
  return out;
}

List<DocBlock> _document(Values v) {
  final List<Map<String, String>> sellers = gv(v, 'sellers');
  final List<Map<String, String>> buyers = gv(v, 'buyers');
  final bool manySellers = sellers.length > 1;
  final bool manyBuyers = buyers.length > 1;
  final String seller = manySellers ? 'SELLERS' : 'SELLER';
  final String buyer = manyBuyers ? 'BUYERS' : 'BUYER';
  final String type = sv(v, 'notarizationType') == 'ien' ? 'ien' : 'ren';
  final String sellerSubject = manySellers ? 'we' : 'I';
  final String sellerReferred = manySellers
      ? 'hereinafter collectively referred to as the'
      : 'hereinafter referred to as the';
  final String buyerReferred = manyBuyers
      ? 'hereinafter collectively referred to as the'
      : 'hereinafter referred to as the';
  final String warranty =
      'That $sellerSubject hereby warrant that $sellerSubject ${manySellers ? 'are' : 'am'} the absolute '
      'owner${manySellers ? 's' : ''} of the said motor vehicle; that the same is free from all liens and '
      'encumbrances; and that $sellerSubject will defend the title and rights of the $buyer against any '
      'claims of whatever kind or nature from third persons.';
  final String registration =
      'That the $buyer shall cause the registration of the transfer of ownership with the Land '
      'Transportation Office (LTO), and shall assume all liabilities arising from the use and operation '
      'of the said motor vehicle from the date of this deed.';
  final String price = sv(v, 'priceInFigures').trim();

  List<Seg> row(String l, String lk, String r, String rk) => <Seg>[
    tb('$l: '),
    f(v, lk, fallback: '______'),
    t('        '),
    tb('$r: '),
    f(v, rk, fallback: '______'),
  ];

  Seg sigName(String key, String value) =>
      FieldSeg(key, value, '____________________', upper: true);

  return <DocBlock>[
    title('DEED OF ABSOLUTE SALE OF MOTOR VEHICLE'),
    para(<Seg>[tb('KNOW ALL MEN BY THESE PRESENTS:')]),
    indent(<Seg>[
      t('That $sellerSubject, '),
      ..._partyClauses('sellers', sellers),
      t(', $sellerReferred '),
      tb('"$seller"'),
      t(', for and in consideration of the sum of '),
      f(v, 'priceInWords'),
      t(' ('),
      fv(
        'priceInFigures',
        price.isEmpty ? '' : pesoAmountLabel(price),
        fallback: 'PHP ________',
      ),
      t(
        '), Philippine Currency, receipt of which in full is hereby acknowledged from ',
      ),
      ..._partyClauses('buyers', buyers),
      t(', $buyerReferred '),
      tb('"$buyer"'),
      t(', do hereby '),
      tb('SELL, TRANSFER AND CONVEY'),
      t(', in a manner absolute and irrevocable, unto the said $buyer, '),
      if (manyBuyers)
        t('their')
      else
        fv('buyerPronoun', sv(v, 'buyerPronoun').trim(), fallback: 'his/her'),
      t(
        ' heirs and assigns, the following motor vehicle, more particularly described as follows:',
      ),
    ]),
    item(row('Make', 'vehicleMake', 'Chassis/Serial No.', 'vehicleChassisNo')),
    item(
      row(
        'Model/Series',
        'vehicleModel',
        'Engine/Motor No.',
        'vehicleEngineNo',
      ),
    ),
    item(row('Year Model', 'vehicleYearModel', 'Plate No.', 'vehiclePlateNo')),
    item(row('Body Type', 'vehicleBodyType', 'MV File No.', 'vehicleMvFileNo')),
    item(row('Color', 'vehicleColor', 'CR No.', 'vehicleCrNo')),
    indent(<Seg>[t(warranty)]),
    indent(<Seg>[t(registration)]),
    indent(<Seg>[
      tb('IN WITNESS WHEREOF'),
      t(', we have hereunto set our hands this '),
      f(v, 'executionDate'),
      t(', at ${notarialVenue(type, sv(v, 'executionPlace'))}.'),
    ]),
    for (final (int i, Map<String, String> p) in sellers.indexed)
      signature(<Seg>[
        t('___________________________\n'),
        sigName('sellers.$i.name', p['name'] ?? ''),
        t('\nSeller'),
      ]),
    for (final (int i, Map<String, String> p) in buyers.indexed)
      signature(<Seg>[
        t('___________________________\n'),
        sigName('buyers.$i.name', p['name'] ?? ''),
        t('\nBuyer'),
      ]),
    if (lv(v, 'witnesses').isNotEmpty)
      centered(<Seg>[tb('SIGNED IN THE PRESENCE OF:')]),
    for (final (int i, String w) in lv(v, 'witnesses').indexed)
      signature(<Seg>[
        t('___________________________\n'),
        sigName('witnesses.$i', w),
        t('\nWitness'),
      ]),
  ];
}
