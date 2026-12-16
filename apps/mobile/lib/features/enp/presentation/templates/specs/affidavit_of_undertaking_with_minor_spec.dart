import 'package:mobile/features/enp/presentation/templates/template_model.dart';

const List<String> _civilStatuses = <String>[
  'single',
  'married',
  'widowed',
  'divorced',
  'separated',
];

Map<String, String> _emptyCompanion() => <String, String>{
  'name': '',
  'civilStatus': 'single',
};

/// Affidavit of Undertaking with Minor. Keys and wording follow web
/// `affidavit-of-undertaking-with-minor-editor.tsx` so a document saved here opens there.
TemplateSpec affidavitOfUndertakingWithMinorSpec() => TemplateSpec(
  id: 'affidavit-of-undertaking-with-minor',
  whatYouNeed: const <String>[
    'Companion',
    'Shared Details',
    'Minor',
    'Travel Details',
    'Signature Details',
    'Notary Details',
  ],
  defaults: () => <String, dynamic>{
    'companionLines': <Map<String, String>>[_emptyCompanion()],
    'companionAddress': '',
    'companionLegalAge': '',
    'minorFirstName': '',
    'minorLastName': '',
    'minorRelationship': '',
    'minorParentFirstName': '',
    'minorParentLastName': '',
    'travelCountry': '',
    'travelDateStart': '',
    'travelPurpose': '',
    'returnDate': '',
    'returnCountry': 'Philippines',
    'signatureDay': '',
    'signatureMonth': '',
    'signatureYear': '',
    'signatureLocation': '',
    'subscribedDay': '',
    'subscribedMonth': '',
    'subscribedYear': '',
    'subscribedLocation': '',
    'governmentIdType': '',
    'governmentIdNumber': '',
    'governmentIdDate': '',
    'docNo': '',
    'pageNo': '',
    'bookNo': '',
    'seriesOf': '',
  },
  steps: <TStep>[
    TStep('Companion', <TSection>[
      const TSection('Companion', <TItem>[
        TGroup('companionLines', 'Companion', <TField>[
          TField('name', 'Name', hint: 'Full name'),
          TField(
            'civilStatus',
            'Civil Status',
            type: TFieldType.select,
            options: _civilStatuses,
            initial: 'single',
          ),
        ], max: 6),
      ]),
      const TSection('Shared Details', <TItem>[
        TField(
          'companionLegalAge',
          'Legal Age',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 3,
          hint: 'e.g. 30',
        ),
        TField(
          'companionAddress',
          'Address',
          type: TFieldType.multiline,
          hint: 'Complete address',
        ),
      ]),
    ]),
    const TStep('Minor', <TSection>[
      TSection('Minor', <TItem>[
        TField('minorFirstName', 'Minor First Name', hint: 'First name'),
        TField('minorLastName', 'Minor Last Name', hint: 'Last name'),
        TField(
          'minorRelationship',
          'Relationship to Minor',
          hint: 'e.g. parent, aunt, uncle',
        ),
        TField(
          'minorParentFirstName',
          'Parent First Name',
          hint: "Parent's first name",
        ),
        TField(
          'minorParentLastName',
          'Parent Last Name',
          hint: "Parent's last name",
        ),
      ]),
    ]),
    const TStep('Travel', <TSection>[
      TSection('Travel Details', <TItem>[
        TField('travelCountry', 'Travel Country', hint: 'e.g. USA, Japan'),
        TField(
          'travelDateStart',
          'Travel Date',
          hint: 'e.g. June 15, 2026',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField(
          'travelPurpose',
          'Purpose of Travel',
          type: TFieldType.multiline,
          hint: 'e.g. vacation, study',
        ),
        TField(
          'returnDate',
          'Expected Return Date',
          hint: 'e.g. July 30, 2026',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField('returnCountry', 'Return Country', hint: 'Usually Philippines'),
      ]),
    ]),
    const TStep('Signing', <TSection>[
      TSection('Signature Details', <TItem>[
        TField(
          'signatureDay',
          'Signature Day',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
          hint: 'e.g. 12',
        ),
        TField('signatureMonth', 'Signature Month', hint: 'e.g. June'),
        TField(
          'signatureYear',
          'Signature Year',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
          hint: 'e.g. 26',
        ),
        TField('signatureLocation', 'Signature Location', hint: 'e.g. Manila'),
      ]),
      TSection('Notary Details', <TItem>[
        TField(
          'subscribedDay',
          'Subscribed Day',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
          hint: 'e.g. 12',
        ),
        TField('subscribedMonth', 'Subscribed Month', hint: 'e.g. June'),
        TField(
          'subscribedYear',
          'Subscribed Year',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
          hint: 'e.g. 26',
        ),
        TField(
          'subscribedLocation',
          'Subscribed Location',
          hint: 'e.g. Manila',
        ),
        TField(
          'governmentIdType',
          'Government ID Type',
          hint: 'e.g. Passport, Driver License',
        ),
        TField('governmentIdNumber', 'Government ID Number', hint: 'ID Number'),
        TField(
          'governmentIdDate',
          'ID Issued Date',
          hint: 'Date',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
      ]),
    ]),
  ],
  document: _document,
);

List<DocBlock> _document(Values v) {
  final List<Map<String, String>> lines = gv(v, 'companionLines');
  final String firstStatus = lines.isEmpty
      ? ''
      : (lines.first['civilStatus'] ?? '');
  final bool allSame =
      lines.isNotEmpty &&
      lines.every(
        (Map<String, String> l) => (l['civilStatus'] ?? '') == firstStatus,
      );
  final List<Seg> companions = <Seg>[];
  if (allSame) {
    for (int i = 0; i < lines.length; i++) {
      if (i > 0) companions.add(t(' and '));
      companions.add(fv('companionLines.$i.name', lines[i]['name'] ?? ''));
    }
    companions
      ..add(t(', '))
      ..add(
        fv('companionLines.0.civilStatus', firstStatus, fallback: 'single'),
      );
  } else {
    for (int i = 0; i < lines.length; i++) {
      if (i > 0) companions.add(t(' and '));
      companions
        ..add(fv('companionLines.$i.name', lines[i]['name'] ?? ''))
        ..add(t(', '))
        ..add(
          fv(
            'companionLines.$i.civilStatus',
            lines[i]['civilStatus'] ?? '',
            fallback: 'single',
          ),
        );
    }
  }
  return <DocBlock>[
    centered(<Seg>[tb('Republic of the Philippines')]),
    spacer,
    para(<Seg>[
      t('I/We '),
      ...companions,
      t(' of legal age, '),
      f(v, 'companionLegalAge', fallback: '__'),
      t(', and residing at '),
      f(v, 'companionAddress'),
      t(
        ', after having been sworn to in accordance with the law do hereby depose and state that:',
      ),
    ]),
    item(<Seg>[
      tb('1. '),
      t('That I/am/we are the companion of minor '),
      f(v, 'minorFirstName'),
      t(' '),
      f(v, 'minorLastName', fallback: '(name of minor)'),
      t(' who together with me/us will travel to '),
      f(v, 'travelCountry'),
      t(' (date of travel) for the purpose of '),
      f(v, 'travelPurpose', fallback: '(country)'),
      t(' on '),
      f(v, 'travelDateStart'),
      t('.'),
    ]),
    item(<Seg>[
      tb('2. '),
      t('That said minor is the child of '),
      f(v, 'minorParentFirstName'),
      t(' '),
      f(v, 'minorParentLastName', fallback: '(name of parent(s))'),
      t(
        ' who gave their full consent and permission to me as companion of their daughter/son.',
      ),
    ]),
    item(<Seg>[
      tb('3. '),
      t('That I am/We are the '),
      f(v, 'minorRelationship'),
      t(' of the said minor;'),
    ]),
    item(<Seg>[
      tb('4. '),
      t(
        'That I/We hereby undertake and affirm that I/We together with the minor will return to '
        'the Philippines as soon as we finish the duration of our ',
      ),
      f(v, 'returnDate', fallback: '(purpose of travel)'),
      t(' in '),
      f(v, 'returnCountry', fallback: 'Philippines'),
      t('.'),
    ]),
    item(<Seg>[
      tb('5. '),
      t(
        "That I/We assume full responsibility over the minor's safety and welfare during the "
        'entire duration of our travel and stay at (place where minor(s) is to stay) and hold '
        'the staff, officers and/or any employee of DSWB Field Office MIMAROPA free and '
        'harmless from all and any liability arising from the processing of this application.',
      ),
    ]),
    item(<Seg>[
      tb('6. '),
      t(
        'That this affidavit was executed for the purpose of attesting to the truth of the '
        'foregoing facts and for whatever legal purpose it may serve.',
      ),
    ]),
    spacer,
    para(<Seg>[
      t('IN WITNESS WHEREOF, I have hereunto set my hand this '),
      f(v, 'signatureDay', fallback: '___'),
      t(' th day of '),
      f(v, 'signatureMonth', fallback: '_______'),
      t(', 20'),
      f(v, 'signatureYear', fallback: '__'),
      t(' in '),
      f(v, 'signatureLocation', fallback: '_____________'),
      t(', Philippines.'),
    ]),
    signature(<Seg>[t('______________________\n'), tb('AFFIANT')]),
    para(<Seg>[
      t('SUBSCRIBE AND SWORN TO before me this '),
      f(v, 'subscribedDay', fallback: '___'),
      t(' in day of '),
      f(v, 'subscribedMonth', fallback: '____'),
      t(', 20'),
      f(v, 'subscribedYear', fallback: '____'),
      t(' in '),
      f(v, 'subscribedLocation', fallback: 'Philippines'),
      t('. Affiant exhibited to me his/her '),
      f(v, 'governmentIdType', fallback: 'ID'),
      t(' No. '),
      f(v, 'governmentIdNumber', fallback: '_____'),
      t(', issued on '),
      f(v, 'governmentIdDate', fallback: '_____'),
      t(' thereon as proof of her identity.'),
    ]),
  ];
}
