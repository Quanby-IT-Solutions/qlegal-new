import 'package:mobile/features/enp/presentation/templates/specs/special_power_of_attorney_spec.dart';
import 'package:mobile/features/enp/presentation/templates/template_amounts.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';

const String enfName = 'Notario.PH by QLegal';
const String _enfDescription = 'an accredited Electronic Notarial Facility';
const List<String> citizenshipOptions = <String>[
  'Filipino',
  'American',
  'Chinese',
  'Japanese',
  'Korean',
];

String _withCountry(String place) {
  final String p = place.trim();
  if (p.isEmpty) return '_____________, Philippines';
  return RegExp(r'\bphilippines\.?$', caseSensitive: false).hasMatch(p)
      ? p.replaceFirst(RegExp(r'\.$'), '')
      : '$p, Philippines';
}

/// Where a deed says it is made and executed (web `executionVenue`).
String executionVenue(String type, String place) => type == 'ien'
    ? 'in ${_withCountry(place)}'
    : 'at $enfName, $_enfDescription';

/// Where a deed says it was signed, after "at" (web `notarialVenue`).
String notarialVenue(String type, String place) => type == 'ien'
    ? '${_withCountry(place)}, through $enfName, an Electronic Notarial Facility'
    : '$enfName, $_enfDescription';

/// "; " between parties and "; and " before the last.
String partySeparator(int index, int count) =>
    index == 0 ? '' : (index == count - 1 ? '; and ' : '; ');

const TField _notarizationType = TField(
  'notarizationType',
  'Notarization type',
  type: TFieldType.select,
  options: <String>['ren', 'ien'],
  required: true,
  helper:
      'REN: remote, signed at the Electronic Notarial Facility. IEN: in person at a stated place.',
);

TField _partyName() => const TField('name', 'Full name', required: true);

List<TField> saleParty() => <TField>[
  _partyName(),
  const TField(
    'citizenship',
    'Citizenship',
    type: TFieldType.select,
    options: citizenshipOptions,
    allowOther: true,
    required: true,
    initial: 'Filipino',
  ),
  const TField(
    'civilStatus',
    'Civil status',
    type: TFieldType.select,
    options: civilStatusOptions,
    required: true,
    initial: 'single',
  ),
  TField(
    'spouseName',
    "Spouse's full name",
    visible: (Map<String, dynamic> p) => p['civilStatus'] == 'married',
  ),
  const TField(
    'address',
    'Address',
    type: TFieldType.multiline,
    required: true,
  ),
];

String civilStatusPhrase(Map<String, String> party) {
  final String status = party['civilStatus'] ?? '';
  final String spouse = (party['spouseName'] ?? '').trim();
  if (status == 'married' && spouse.isNotEmpty) {
    return 'married to ${spouse.toUpperCase()}';
  }
  return status.trim().isEmpty ? blankLine : status;
}

/// Deed of Absolute Sale and its land variant, after web `deed-of-absolute-sale-editor.tsx`.
TemplateSpec deedOfAbsoluteSaleSpec({bool land = false}) => TemplateSpec(
  id: land ? 'deed-of-absolute-sale-land' : 'deed-of-absolute-sale',
  pages: 2,
  whatYouNeed: const <String>[
    'Parties: sellers and buyers',
    'Property: location, TCT, area, technical description',
    'Consideration',
    'Witnesses',
  ],
  defaults: () => <String, dynamic>{
    'notarizationType': 'ren',
    'executionPlace': '',
    'executionDate': '',
    'sellers': <Map<String, String>>[_emptySeller()],
    'buyers': <Map<String, String>>[_emptySeller()],
    'sellerPronoun': 'his',
    'buyerPronoun': 'his',
    'propertyLocation': '',
    'tctNo': '',
    'registryOfDeeds': '',
    'areaInFigures': '',
    'areaInWords': '',
    'technicalDescription': '',
    'priceInFigures': '',
    'priceInWords': '',
    'witnesses': <String>['', ''],
  },
  steps: <TStep>[
    TStep('Execution', <TSection>[
      TSection('Execution', <TItem>[
        _notarizationType,
        TField(
          'executionPlace',
          'City/Municipality, Province',
          hint: 'Mandaue City, Cebu',
          visible: (Values v) => v['notarizationType'] == 'ien',
        ),
        const TField(
          'executionDate',
          'Date signed',
          type: TFieldType.date,
          dateFormat: TDateFormat.deed,
          hint: '18th day of August, 2026',
        ),
      ]),
    ]),
    TStep('Sellers', <TSection>[
      TSection('Seller', <TItem>[
        TGroup('sellers', 'Seller', saleParty()),
        TField(
          'sellerPronoun',
          'Seller pronoun',
          type: TFieldType.select,
          options: const <String>['his', 'her'],
          visible: (Values v) => gv(v, 'sellers').length == 1,
        ),
      ]),
    ]),
    TStep('Buyers', <TSection>[
      TSection('Buyer', <TItem>[
        TGroup('buyers', 'Buyer', saleParty()),
        TField(
          'buyerPronoun',
          'Buyer pronoun',
          type: TFieldType.select,
          options: const <String>['his', 'her'],
          visible: (Values v) => gv(v, 'buyers').length == 1,
        ),
      ]),
    ]),
    const TStep('Property and price', <TSection>[
      TSection('Property', <TItem>[
        TField(
          'propertyLocation',
          'Location',
          hint: 'Brgy. Tabok, Mandaue City, Cebu',
        ),
        TField('tctNo', 'TCT No.', hint: '123-2021004817'),
        TField('registryOfDeeds', 'Registry of Deeds of', hint: 'Mandaue City'),
        TField(
          'areaInFigures',
          'Area in square meters',
          type: TFieldType.number,
          wordsKey: 'areaInWords',
          hint: '300',
        ),
        TField(
          'areaInWords',
          'Area in words (auto-filled)',
          hint: 'THREE HUNDRED',
        ),
        TField(
          'technicalDescription',
          'Technical description',
          type: TFieldType.multiline,
          hint: 'A parcel of land (Lot 12, Block 7 …), containing an area of …',
        ),
      ]),
      TSection('Consideration', <TItem>[
        TField(
          'priceInFigures',
          'Price in figures (PHP)',
          type: TFieldType.peso,
          wordsKey: 'priceInWords',
          hint: '4,200,000.00',
        ),
        TField(
          'priceInWords',
          'Price in words (auto-synced with figures)',
          hint: 'FOUR MILLION TWO HUNDRED THOUSAND PESOS',
        ),
      ]),
    ]),
    const TStep('Witnesses', <TSection>[
      TSection('Witnesses', <TItem>[
        TGroup(
          'witnesses',
          'Witness',
          <TField>[TField('value', 'Full name')],
          min: 0,
          max: 6,
          scalar: true,
        ),
      ]),
    ]),
  ],
  document: (Values v) => _document(v, land: land),
);

Map<String, String> _emptySeller() => <String, String>{
  'name': '',
  'citizenship': 'Filipino',
  'civilStatus': 'single',
  'spouseName': '',
  'address': '',
};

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
      ..add(FieldSeg('$list.$i.citizenship', p['citizenship'] ?? '', blankLine))
      ..add(t(', '))
      ..add(
        FieldSeg(
          '$list.$i.${p['civilStatus'] == 'married' ? 'spouseName' : 'civilStatus'}',
          p['civilStatus'] == 'married' &&
                  (p['spouseName'] ?? '').trim().isNotEmpty
              ? civilStatusPhrase(p)
              : (p['civilStatus'] ?? ''),
          blankLine,
        ),
      )
      ..add(t(', with residence and postal address at '))
      ..add(
        FieldSeg('$list.$i.address', p['address'] ?? '', blankLine, bold: true),
      );
  }
  return out;
}

List<DocBlock> _document(Values v, {required bool land}) {
  final List<Map<String, String>> sellers = gv(v, 'sellers');
  final List<Map<String, String>> buyers = gv(v, 'buyers');
  final bool manySellers = sellers.length > 1;
  final bool manyBuyers = buyers.length > 1;
  final String seller = manySellers ? 'SELLERS' : 'SELLER';
  final String buyer = manyBuyers ? 'BUYERS' : 'BUYER';
  final String type = sv(v, 'notarizationType') == 'ien' ? 'ien' : 'ren';
  final String sellerPronoun = manySellers
      ? 'their'
      : (sv(v, 'sellerPronoun').trim().isEmpty
            ? 'his/her'
            : sv(v, 'sellerPronoun'));
  final String buyerPronoun = manyBuyers
      ? 'their'
      : (sv(v, 'buyerPronoun').trim().isEmpty
            ? 'his/her'
            : sv(v, 'buyerPronoun'));
  final String referred =
      'hereinafter ${manySellers ? 'collectively ' : ''}referred to as the';
  final String referredBuyer =
      'hereinafter ${manyBuyers ? 'collectively ' : ''}referred to as the';
  final List<({Map<String, String> party, int index})> spouses =
      <({Map<String, String> party, int index})>[
        for (final (int i, Map<String, String> p) in sellers.indexed)
          if (p['civilStatus'] == 'married' &&
              (p['spouseName'] ?? '').trim().isNotEmpty)
            (party: p, index: i),
      ];
  final String words = sv(v, 'areaInWords');
  final String price = sv(v, 'priceInFigures').trim();

  Seg sigName(String key, String value) =>
      FieldSeg(key, value, '____________________', upper: true);

  return <DocBlock>[
    title('DEED OF ABSOLUTE SALE'),
    para(<Seg>[tb('KNOW ALL MEN BY THESE PRESENTS:')]),
    indent(<Seg>[
      t('This '),
      tb('DEED OF ABSOLUTE SALE'),
      t(
        ' is made and executed ${executionVenue(type, sv(v, 'executionPlace'))}, by and between:',
      ),
    ]),
    indent(<Seg>[
      ..._partyClauses('sellers', sellers),
      t(', $referred '),
      tb('"$seller"'),
      t(';'),
    ]),
    centered(<Seg>[t('- and -')]),
    indent(<Seg>[
      ..._partyClauses('buyers', buyers),
      t(', $referredBuyer '),
      tb('"$buyer"'),
      t('.'),
    ]),
    centered(<Seg>[tb('WITNESSETH:')]),
    indent(<Seg>[
      t(
        'WHEREAS, ${manySellers ? 'the $seller are the registered owners' : 'the $seller is the registered owner'}'
        ' of a certain parcel of land situated in ',
      ),
      f(v, 'propertyLocation', bold: true),
      t(', covered by Transfer Certificate of Title (TCT) No. '),
      f(v, 'tctNo', bold: true),
      t(', issued by the Registry of Deeds of '),
      f(v, 'registryOfDeeds', bold: true),
      t(', containing an area of '),
      if (words.trim().isNotEmpty) ...<Seg>[
        f(v, 'areaInWords', bold: true, upper: true),
        t(' ('),
      ],
      f(v, 'areaInFigures', bold: true, fallback: '______'),
      if (words.trim().isNotEmpty) t(')'),
      t(
        ' square meters, more or less, and more particularly described as follows:',
      ),
    ]),
    quote(<Seg>[
      t('"'),
      f(
        v,
        'technicalDescription',
        fallback: 'Technical description of the property',
      ),
      t('"'),
    ]),
    indent(<Seg>[
      t(
        'WHEREAS, the $buyer ${manyBuyers ? 'have' : 'has'} offered to buy and the $seller '
        '${manySellers ? 'have' : 'has'} agreed to sell the above-described property for the '
        'price and under the terms and conditions hereinafter set forth;',
      ),
    ]),
    indent(<Seg>[
      t('NOW, THEREFORE, for and in consideration of the sum of '),
      f(v, 'priceInWords', bold: true),
      t(' ('),
      fv(
        'priceInFigures',
        price.isEmpty ? '' : pesoAmountLabel(price),
        fallback: 'PHP ________',
        bold: true,
      ),
      t(
        '), Philippine Currency, receipt of which is hereby acknowledged by the $seller to ',
      ),
      if (manySellers)
        t(sellerPronoun)
      else
        f(v, 'sellerPronoun', fallback: 'his/her'),
      t(
        ' entire satisfaction, the $seller ${manySellers ? 'do hereby' : 'does hereby'} ',
      ),
      tb('SELL, TRANSFER AND CONVEY, IN A MANNER ABSOLUTE AND IRREVOCABLE'),
      t(', unto the $buyer, '),
      if (manyBuyers)
        t(buyerPronoun)
      else
        f(v, 'buyerPronoun', fallback: 'his/her'),
      t(
        ' heirs, successors and assigns, the above-described parcel of land, together with all the improvements existing thereon;',
      ),
    ]),
    indent(<Seg>[
      t(
        'The $seller hereby ${manySellers ? 'warrant' : 'warrants'} valid title to, and peaceful '
        'possession of, the property herein sold, and ${manySellers ? 'declare' : 'declares'} '
        'that the same is free from all liens and encumbrances of whatever kind and nature;',
      ),
    ]),
    indent(<Seg>[
      t(
        'The $buyer hereby ${manyBuyers ? 'accept' : 'accepts'} this sale and '
        '${manyBuyers ? 'agree' : 'agrees'} to all the terms and conditions provided herein.',
      ),
    ]),
    indent(<Seg>[
      tb('IN WITNESS WHEREOF'),
      t(', the parties have hereunto set their hands this '),
      f(v, 'executionDate', bold: true),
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
    if (spouses.isNotEmpty)
      para(<Seg>[
        tb(
          spouses.length > 1
              ? 'WITH OUR MARITAL CONSENT:'
              : 'WITH MY MARITAL CONSENT:',
        ),
      ]),
    for (final s in spouses)
      signature(<Seg>[
        t('___________________________\n'),
        sigName('sellers.${s.index}.spouseName', s.party['spouseName'] ?? ''),
        t("\nSeller's Spouse"),
      ]),
    if (lv(v, 'witnesses').isNotEmpty)
      centered(<Seg>[tb('SIGNED IN THE PRESENCE OF:')]),
    for (final (int i, String w) in lv(v, 'witnesses').indexed)
      signature(<Seg>[
        t('___________________________\n'),
        sigName('witnesses.$i', w),
        t('\nWitness'),
      ]),
    if (land)
      small(<Seg>[
        ti(
          'Margin signatures: every party also signs the left margin of each page of this deed.',
        ),
      ]),
  ];
}
