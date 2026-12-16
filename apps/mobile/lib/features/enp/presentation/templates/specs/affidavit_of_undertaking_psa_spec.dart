import 'package:mobile/features/enp/presentation/templates/template_model.dart';

Map<String, String> _emptyRow() => <String, String>{
  'category': '',
  'incorrectEntry': '',
  'correctEntry': '',
};

/// Affidavit of Undertaking to Submit PSA Copy of Birth/Marriage Certificate (Annex B).
/// Keys and wording follow web `affidavit-of-undertaking-psa-birth-marriage-certificate-editor.tsx`.
TemplateSpec
affidavitOfUndertakingPsaBirthMarriageCertificateSpec() => TemplateSpec(
  id: 'affidavit-of-undertaking-psa-birth-marriage-certificate',
  pages: 2,
  whatYouNeed: const <String>[
    'Affiant',
    'Applicant and deficiencies',
    'Correction Table',
    'Filing and undertaking',
    'Signing and oath',
  ],
  defaults: () => <String, dynamic>{
    'cityMunicipality': '',
    'affiantSurname': '',
    'affiantGivenName': '',
    'affiantMiddleName': '',
    'affiantSuffix': '',
    'affiantAddress': '',
    'affiantLegalAge': '',
    'affiantCitizenship': 'Filipino',
    'applicantType': 'New Applicant',
    'barExaminationYear': '2026',
    'noBirthRecord': false,
    'recentlyMarriedNoMarriageCertificate': false,
    'needsCorrectionEntries': false,
    'correctionRows': <Map<String, String>>[
      _emptyRow(),
      _emptyRow(),
      _emptyRow(),
      _emptyRow(),
    ],
    'filingDate': '',
    'filingOfficeType': 'LCR',
    'filingPlace': '',
    'proofOfFilingDescription': 'attached proof of filing',
    'submitByDate': 'October 13, 2026 (Tuesday)',
    'witnessDay': '',
    'witnessMonth': '',
    'witnessYear': '',
    'witnessCityMunicipality': '',
    'subscribedDay': '',
    'subscribedMonth': '',
    'subscribedYear': '',
    'subscribedCityMunicipality': '',
    'idType': "Driver's License",
    'idNumber': '',
  },
  steps: <TStep>[
    const TStep('Affiant', <TSection>[
      TSection('Affiant', <TItem>[
        TField('cityMunicipality', 'City/Municipality'),
        TField('affiantSurname', 'Affiant Surname'),
        TField('affiantGivenName', 'Affiant Given Name'),
        TField('affiantMiddleName', 'Affiant Middle Name'),
        TField('affiantSuffix', 'Affiant Suffix', hint: 'Jr., Sr., III'),
        TField('affiantAddress', 'Affiant Address', type: TFieldType.multiline),
        TField(
          'affiantLegalAge',
          'Legal Age',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 3,
          hint: 'e.g. 35',
        ),
        TField('affiantCitizenship', 'Citizenship'),
      ]),
    ]),
    const TStep('Applicant', <TSection>[
      TSection('Applicant and deficiencies', <TItem>[
        TField(
          'applicantType',
          'Applicant Type',
          type: TFieldType.select,
          options: <String>['New Applicant', 'Previous Taker', 'Refresher'],
        ),
        TField('barExaminationYear', 'Bar Examination Year', hint: '2026'),
        TField(
          'noBirthRecord',
          'I have no record of birth with the PSA and/or the LCR',
          type: TFieldType.checkbox,
        ),
        TField(
          'recentlyMarriedNoMarriageCertificate',
          'I recently got married and the PSA Marriage Certificate is not yet available',
          type: TFieldType.checkbox,
        ),
        TField(
          'needsCorrectionEntries',
          'My PSA Birth/Marriage Certificate needs correction of entry(ies)',
          type: TFieldType.checkbox,
        ),
      ]),
      TSection('Correction Table', <TItem>[
        TGroup('correctionRows', 'Row', <TField>[
          TField('category', 'Category', hint: 'e.g. First Name'),
          TField('incorrectEntry', 'Incorrect Entry'),
          TField('correctEntry', 'Correct Entry'),
        ], max: 20),
      ]),
    ]),
    const TStep('Filing and undertaking', <TSection>[
      TSection('Filing and undertaking', <TItem>[
        TField(
          'filingDate',
          'Filing Date',
          hint: 'e.g. June 10, 2026',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField(
          'filingOfficeType',
          'Filing Office Type',
          hint: 'LCR / Court / Embassy',
        ),
        TField('filingPlace', 'Filing Place', hint: 'City / Province'),
        TField(
          'proofOfFilingDescription',
          'Proof of Filing Description',
          type: TFieldType.multiline,
          hint: 'attached proof of filing',
        ),
        TField(
          'submitByDate',
          'Submit By Date',
          hint: 'October 13, 2026 (Tuesday)',
        ),
      ]),
    ]),
    const TStep('Signing and oath', <TSection>[
      TSection('Signing', <TItem>[
        TField(
          'witnessDay',
          'Witness Day',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
          hint: '__',
        ),
        TField('witnessMonth', 'Witness Month', hint: 'Month'),
        TField(
          'witnessYear',
          'Witness Year',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
          hint: '__',
        ),
        TField('witnessCityMunicipality', 'Witness City/Municipality'),
      ]),
      TSection('Sworn before notary', <TItem>[
        TField(
          'subscribedDay',
          'Subscribed Day',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
          hint: '__',
        ),
        TField('subscribedMonth', 'Subscribed Month', hint: 'Month'),
        TField(
          'subscribedYear',
          'Subscribed Year',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
          hint: '__',
        ),
        TField('subscribedCityMunicipality', 'Subscribed City/Municipality'),
        TField('idType', 'ID Type', hint: "Driver's License"),
        TField('idNumber', 'ID Number'),
      ]),
    ]),
  ],
  document: _document,
);

List<DocBlock> _document(Values v) {
  List<Map<String, String>> rows = gv(v, 'correctionRows');
  if (rows.isEmpty) {
    rows = <Map<String, String>>[
      _emptyRow(),
      _emptyRow(),
      _emptyRow(),
      _emptyRow(),
    ];
  }
  final bool hasFilled = rows.any(
    (Map<String, String> r) => r.values.any((String x) => x.trim().isNotEmpty),
  );
  final bool showCorrections = v['needsCorrectionEntries'] == true || hasFilled;
  final String fullName = <String>[
    sv(v, 'affiantGivenName'),
    sv(v, 'affiantMiddleName'),
    sv(v, 'affiantSurname'),
    sv(v, 'affiantSuffix'),
  ].where((String p) => p.trim().isNotEmpty).join(' ');
  final String year = sv(v, 'barExaminationYear').trim().isEmpty
      ? '2026'
      : sv(v, 'barExaminationYear');
  String box(bool on) => on ? '[x] ' : '[ ] ';
  return <DocBlock>[
    DocBlock(DocStyle.signature, <Seg>[tb('ANNEX B')]),
    small(<Seg>[
      t('Republic of the Philippines) City of '),
      f(v, 'cityMunicipality'),
      t(') S.S.'),
    ]),
    spacer,
    title('AFFIDAVIT OF UNDERTAKING'),
    title('To Submit PSA Copy of Birth/Marriage Certificate'),
    para(<Seg>[
      t('I, '),
      fv('affiantGivenName', fullName),
      t(' ['),
      f(v, 'affiantSurname', fallback: 'Surname'),
      t(', '),
      f(v, 'affiantGivenName', fallback: 'Given Name'),
      t(', '),
      f(v, 'affiantMiddleName', fallback: 'Middle Name'),
      t(', '),
      f(v, 'affiantSuffix', fallback: 'Suffix'),
      t('], of legal age, Filipino citizen, and a resident of '),
      f(v, 'affiantAddress'),
      t(', hereby depose and state that:'),
    ]),
    item(<Seg>[
      tb('1. '),
      t('I am a '),
      f(v, 'applicantType'),
      t(' for the '),
      f(v, 'barExaminationYear', fallback: '2026'),
      t(' Bar Examinations;'),
    ]),
    item(<Seg>[
      tb('2. '),
      t(
        'The following documentary deficiency(ies) and/or discrepancy(ies) apply to me:',
      ),
    ]),
    indent(<Seg>[t('[Check all that are applicable]')]),
    indent(<Seg>[
      t(box(v['noBirthRecord'] == true)),
      t(
        'I have no record of birth with the Philippine Statistics Authority (PSA) and/or the '
        'Local Civil Registry (LCR).',
      ),
    ]),
    indent(<Seg>[
      t(box(v['recentlyMarriedNoMarriageCertificate'] == true)),
      t(
        'I recently got married and the PSA-issued copy of my Marriage Certificate is not yet '
        'available.',
      ),
    ]),
    indent(<Seg>[
      t(box(showCorrections)),
      t(
        'My PSA-issued Birth/Marriage Certificate needs correction of entry(ies).',
      ),
    ]),
    if (showCorrections) ...<DocBlock>[
      docTable(<DocRow>[
        <DocCell>[
          cellText('Category', bold: true),
          cellText('Incorrect Entry', bold: true),
          cellText('Correct Entry', bold: true),
        ],
        for (int i = 0; i < rows.length; i++)
          <DocCell>[
            cell(<Seg>[
              fv(
                'correctionRows.$i.category',
                rows[i]['category'] ?? '',
                fallback: '______________',
              ),
            ]),
            cell(<Seg>[
              fv(
                'correctionRows.$i.incorrectEntry',
                rows[i]['incorrectEntry'] ?? '',
                fallback: '______________',
              ),
            ]),
            cell(<Seg>[
              fv(
                'correctionRows.$i.correctEntry',
                rows[i]['correctEntry'] ?? '',
                fallback: '______________',
              ),
            ]),
          ],
      ]),
    ],
    item(<Seg>[
      tb('3. '),
      t(
        'Despite diligent efforts to comply with the application requirements for the ',
      ),
      fv('barExaminationYear', year),
      t(
        ' Bar Examinations, I will not be able to submit the required PSA/LCR-issued '
        'document(s) within the prescribed period due to reasons not attributable to me;',
      ),
    ]),
    item(<Seg>[
      tb('4. '),
      t('On '),
      f(v, 'filingDate'),
      t(', I have filed with the '),
      f(v, 'filingOfficeType'),
      t(' of '),
      f(v, 'filingPlace'),
      t(
        ' for the registration/correction of my Birth/Marriage Certificate, as evidenced by '
        'the attached proof of filing ',
      ),
      f(v, 'proofOfFilingDescription'),
      t(';'),
    ]),
    item(<Seg>[
      tb('5. '),
      t(
        'I UNDERTAKE to submit the issued/corrected PSA copy of my Birth/Marriage Certificate '
        'to the Office of the Bar Confidant by ',
      ),
      f(v, 'submitByDate'),
      t(' or once available; and'),
    ]),
    item(<Seg>[
      tb('6. '),
      t(
        'I ACCEPT that failure to comply with the above undertaking shall be a ground for my '
        'disqualification from the ',
      ),
      fv('barExaminationYear', year),
      t(
        ' Bar Examinations or the withholding of my admission to the Bar despite having passed '
        'the examinations.',
      ),
    ]),
    para(<Seg>[ti('Further affiant sayeth naught.')]),
    para(<Seg>[
      t('IN WITNESS WHEREOF, I hereby set my hand this '),
      f(v, 'witnessDay', fallback: '____'),
      t(' day of '),
      f(v, 'witnessMonth', fallback: '____________'),
      t(' 20'),
      f(v, 'witnessYear', fallback: '__'),
      t(' in '),
      f(v, 'witnessCityMunicipality'),
      t(', Philippines.'),
    ]),
    signature(<Seg>[t('______________________\nAffiant')]),
    small(<Seg>[
      t('SUBSCRIBED and SWORN to before me this '),
      f(v, 'subscribedDay', fallback: '____'),
      t(' day of '),
      f(v, 'subscribedMonth', fallback: '____________'),
      t(' 20'),
      f(v, 'subscribedYear', fallback: '__'),
      t(' in '),
      f(v, 'subscribedCityMunicipality', fallback: '________________'),
      t(', Philippines, affiant exhibiting their proof of identity '),
      f(v, 'idType', fallback: '____________'),
      t(' No. '),
      f(v, 'idNumber', fallback: '____________'),
      t('.'),
    ]),
  ];
}
