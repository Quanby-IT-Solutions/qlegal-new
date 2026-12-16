import 'package:mobile/features/enp/presentation/templates/template_model.dart';

const List<String> _keys = <String>[
  'donorName',
  'donorAddress',
  'donorTCT',
  'doneeeName',
  'doneeAddress',
  'propertyLocation',
  'propertyCityProvince',
  'propertyTCT',
  'technicalDescription',
  'executionDay',
  'executionMonth',
  'executionYear',
  'executionPlace',
  'witness1Name',
  'witness2Name',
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

/// Deed of Donation, after web `deed-of-donation-editor.tsx`.
TemplateSpec deedOfDonationSpec() => TemplateSpec(
  id: 'deed-of-donation',
  pages: 2,
  whatYouNeed: const <String>[
    'Donor Information',
    'Donee Information',
    'Property Information',
    'Donation Purpose',
    'Execution Details',
    'Witness Information',
    'Notary Information',
  ],
  defaults: () => <String, dynamic>{
    for (final String k in _keys) k: '',
    'donorCivilStatus': 'single',
    'doneneCivilStatus': 'single',
    'donationPurpose': 'love and affection',
    'executionCity': 'Philippines',
  },
  steps: const <TStep>[
    TStep('Donor and donee', <TSection>[
      TSection('Donor Information', <TItem>[
        TField('donorName', 'Donor Name'),
        TField('donorAddress', 'Donor Address'),
        TField('donorCivilStatus', 'Donor Civil Status'),
        TField('donorTCT', 'Donor TCT'),
      ]),
      TSection('Donee Information', <TItem>[
        TField('doneeeName', 'Donee Name'),
        TField('doneeAddress', 'Donee Address'),
        TField('doneneCivilStatus', 'Donee Civil Status'),
      ]),
    ]),
    TStep('Property and purpose', <TSection>[
      TSection('Property Information', <TItem>[
        TField('propertyLocation', 'Property Location'),
        TField('propertyCityProvince', 'City/Province'),
        TField('propertyTCT', 'TCT Number'),
        TField(
          'technicalDescription',
          'Technical Description',
          type: TFieldType.multiline,
        ),
      ]),
      TSection('Donation Purpose', <TItem>[
        TField('donationPurpose', 'Donation Purpose'),
      ]),
    ]),
    TStep('Execution and witnesses', <TSection>[
      TSection('Execution Details', <TItem>[
        TField('executionDay', 'Execution Day'),
        TField('executionMonth', 'Execution Month'),
        TField('executionYear', 'Execution Year'),
        TField('executionPlace', 'Execution Place'),
        TField('executionCity', 'Execution City'),
      ]),
      TSection('Witness Information', <TItem>[
        TField('witness1Name', 'Witness 1 Name'),
        TField('witness2Name', 'Witness 2 Name'),
      ]),
    ]),
    TStep('Notary Information', <TSection>[
      TSection('Notary Information', <TItem>[
        TField('notaryName', 'Notary Name'),
        TField('notaryCommissionNo', 'Commission Number'),
        TField('notaryCommissionValidUntil', 'Commission Valid Until'),
        TField('rollOfAttorneysNo', 'Roll of Attorneys No.'),
        TField('ibpNo', 'IBP No.'),
        TField('ibpDateChapter', 'IBP Date/Chapter'),
        TField('ptrNo', 'PTR No.'),
        TField('ptrDateLocation', 'PTR Date/Location'),
        TField('mcleNo', 'MCLE No.'),
        TField('mcleDate', 'MCLE Date'),
      ]),
    ]),
  ],
  document: _document,
);

List<DocBlock> _document(Values v) => <DocBlock>[
  title('DEED OF DONATION'),
  para(<Seg>[t('KNOW ALL MEN BY THESE PRESENTS:')]),
  para(<Seg>[t('This DEED OF DONATION, made and executed into by and among:')]),
  para(<Seg>[
    f(v, 'donorName'),
    t(', (Name of Registered Owner/Donor) ('),
    f(v, 'donorCivilStatus', fallback: ''),
    t(') of legal age, Filipino, and residents of ('),
    f(v, 'donorAddress'),
    t(') (address), hereinafter referred to as the DONOR;'),
  ]),
  para(<Seg>[t('- and -')]),
  para(<Seg>[
    f(v, 'doneeeName'),
    t(', (Name of DONEE) ('),
    f(v, 'doneneCivilStatus', fallback: ''),
    t(') of legal age, Filipino, and residents of ('),
    f(v, 'doneeAddress'),
    t(') (address), hereinafter referred to as the DONEE;'),
  ]),
  para(<Seg>[tb('WITNESSETH: THAT')]),
  para(<Seg>[
    t('The DONOR is the registered owner of a parcel of land located in '),
    f(v, 'propertyLocation'),
    t(', more particularly described as follows:'),
  ]),
  para(<Seg>[t('TCT No. '), f(v, 'propertyTCT')]),
  para(<Seg>[f(v, 'technicalDescription')]),
  para(<Seg>[
    t(
      'For and in consideration of the love and affection which the DONOR has for the DONEE who is ',
    ),
    f(v, 'donationPurpose'),
    t(
      ', said DONOR by these presents does hereby RECEIVE AND ACCEPT the gift and donation made in '
      'his favor by the DONOR, who is (relationship to Donor) and hereby express his appreciation '
      'and gratitude for the kindness and generosity of the DONOR.',
    ),
  ]),
  para(<Seg>[
    t(
      'IN WITNESS WHEREOF, the parties to this Deed of Donation have hereunto set their hand on ',
    ),
    f(v, 'executionDay'),
    t(' in '),
    f(v, 'executionPlace'),
    t('.'),
  ]),
  signature(<Seg>[
    t('___________________________\n'),
    f(v, 'donorName'),
    t('\nDonor'),
  ]),
  signature(<Seg>[
    t('___________________________\n'),
    f(v, 'doneeeName'),
    t('\nDonee'),
  ]),
  para(<Seg>[t('Signed in the presence of:')]),
  signature(<Seg>[
    t('___________________________\n'),
    f(v, 'witness1Name'),
    t('\nWitness'),
  ]),
  signature(<Seg>[
    t('___________________________\n'),
    f(v, 'witness2Name'),
    t('\nWitness'),
  ]),
  centered(<Seg>[tb('ACKNOWLEDGMENT')]),
  centered(<Seg>[t('(REPUBLIC OF THE PHILIPPINES)')]),
  centered(<Seg>[f(v, 'propertyCityProvince'), t(' ) SS.')]),
  para(<Seg>[
    t('BEFORE ME, a Notary Public for and in '),
    f(v, 'executionCity'),
    t(' on '),
    f(v, 'executionDay'),
    t(' personally appeared the following:'),
  ]),
  docTable(<DocRow>[
    <DocCell>[
      cellText('Name', bold: true),
      cellText('Government ID', bold: true),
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
      'all known to me and to me known to be the same persons who executed the foregoing '
      'instrument and they acknowledged to me that the same is their free and voluntary act and '
      'deed. This instrument, consisting of __________ page/s, including the page on which this '
      'acknowledgment is written, signed by the parties and their instrumental witnesses and '
      'sealed with my notarial seal. IN WITNESS WHEREOF, I have hereunto set my hand the day, '
      'year and place above written.',
    ),
  ]),
  small(<Seg>[f(v, 'notaryName')]),
  small(<Seg>[t('Notary Public for '), f(v, 'propertyCityProvince')]),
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
