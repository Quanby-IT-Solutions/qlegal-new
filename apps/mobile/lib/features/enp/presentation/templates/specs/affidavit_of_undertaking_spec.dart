import 'package:mobile/features/enp/presentation/templates/template_model.dart';

const List<String> _civilStatuses = <String>[
  'single',
  'married',
  'widowed',
  'divorced',
  'separated',
];

Map<String, String> _emptyRow() => <String, String>{
  'name': '',
  'amount': '',
  'paymentDue': '',
};

/// Affidavit of Undertaking (LUC Form No. 2). Keys and wording follow web
/// `affidavit-of-undertaking-editor.tsx` so a document saved here opens there.
TemplateSpec affidavitOfUndertakingSpec() => TemplateSpec(
  id: 'affidavit-of-undertaking',
  pages: 2,
  whatYouNeed: const <String>[
    'Venue',
    'Affiant',
    'Application Details',
    'Item 4 - Occupants',
    'Item 5 - Payment Schedule',
    'Items 6 to 8 / Signing',
  ],
  defaults: () => <String, dynamic>{
    'municipality': '',
    'province': '',
    'affiantName': '',
    'legalAge': '',
    'citizenship': '',
    'civilStatus': 'single',
    'spouseName': '',
    'address': '',
    'parcelCount': '',
    'personsMode': 'none',
    'personsCount': '',
    'personNames': <String>[''],
    'paymentRows': <Map<String, String>>[_emptyRow(), _emptyRow(), _emptyRow()],
    'billboardCount': '',
    'applicantTin': '',
    'applicantCtcNo': '',
    'applicantPlace': '',
    'applicantDate': '',
    'subscribedDay': '',
    'subscribedPlace': '',
    'ctcIssuedOn': '',
    'ctcIssuedYear': '',
    'ctcIssuedAt': '',
  },
  steps: <TStep>[
    const TStep('Venue and affiant', <TSection>[
      TSection('Venue', <TItem>[
        TField('municipality', 'Municipality', hint: 'e.g. San Jose'),
        TField('province', 'Province', hint: 'e.g. Batangas'),
      ]),
      TSection('Affiant', <TItem>[
        TField('affiantName', 'Full Name', hint: 'Full legal name'),
        TField(
          'legalAge',
          'Legal Age',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 3,
          hint: 'e.g. 45',
        ),
        TField('citizenship', 'Citizenship', hint: 'e.g. Filipino'),
        TField(
          'civilStatus',
          'Civil Status',
          type: TFieldType.select,
          options: _civilStatuses,
          allowOther: true,
        ),
        TField(
          'spouseName',
          'Spouse Name (if married)',
          hint: 'Spouse full name',
        ),
        TField(
          'address',
          'Address',
          type: TFieldType.multiline,
          hint: 'Complete address',
        ),
      ]),
    ]),
    const TStep('Application', <TSection>[
      TSection('Application Details', <TItem>[
        TField(
          'parcelCount',
          'No. of Parcels',
          type: TFieldType.number,
          digitsOnly: true,
          hint: 'e.g. 1',
        ),
      ]),
      TSection('Item 4 - Occupants', <TItem>[
        TField(
          'personsMode',
          'Occupants',
          type: TFieldType.select,
          options: <String>['none', 'with-persons'],
        ),
        TField(
          'personsCount',
          'Persons Count',
          type: TFieldType.number,
          digitsOnly: true,
          hint: 'e.g. 12',
        ),
        TGroup(
          'personNames',
          'Line',
          <TField>[TField('value', 'Person name', hint: 'Person name')],
          max: 30,
          scalar: true,
        ),
      ]),
    ]),
    TStep('Payment schedule', <TSection>[
      TSection('Item 5 - Payment Schedule', <TItem>[
        TGroup('paymentRows', 'Row', const <TField>[
          TField('name', 'Name', hint: 'Person name'),
          TField('amount', 'Amount', hint: 'e.g. PHP 10,000'),
          TField('paymentDue', 'Payment Due', hint: 'e.g. July 30, 2026'),
        ], max: 20),
      ]),
    ]),
    const TStep('Items 6 to 8 and signing', <TSection>[
      TSection('Items 6 to 8 / Signing', <TItem>[
        TField(
          'billboardCount',
          'No. of Billboards (Item 6)',
          type: TFieldType.number,
          digitsOnly: true,
          hint: 'e.g. 2',
        ),
        TField('applicantTin', 'Applicant TIN', hint: 'TIN'),
        TField('applicantCtcNo', 'Applicant CTC No.', hint: 'CTC Number'),
        TField('applicantPlace', 'Applicant Place', hint: 'Place'),
        TField(
          'applicantDate',
          'Applicant Date',
          hint: 'Date',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField('subscribedDay', 'Subscribed Day', hint: 'e.g. June 12'),
        TField('subscribedPlace', 'Subscribed Place', hint: 'e.g. Manila'),
        TField('ctcIssuedOn', 'CTC Issued On', hint: 'e.g. Jan 1'),
        TField(
          'ctcIssuedYear',
          'CTC Issued Year (20__)',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
          hint: 'e.g. 26',
        ),
        TField('ctcIssuedAt', 'CTC Issued At', hint: 'Place of issue'),
      ]),
    ]),
  ],
  document: _document,
);

List<DocBlock> _document(Values v) {
  final bool married =
      sv(v, 'civilStatus') == 'married' &&
      sv(v, 'spouseName').trim().isNotEmpty;
  final bool withPersons = sv(v, 'personsMode') == 'with-persons';
  final List<String> names = lv(v, 'personNames').isEmpty
      ? <String>['']
      : lv(v, 'personNames');
  final List<Map<String, String>> rows = gv(v, 'paymentRows').isEmpty
      ? <Map<String, String>>[_emptyRow()]
      : gv(v, 'paymentRows');
  return <DocBlock>[
    small(<Seg>[tb('LUC FORM NO. 2')]),
    small(<Seg>[tb('SERIES OF 2002')]),
    spacer,
    small(<Seg>[t('REPUBLIC OF THE PHILIPPINES')]),
    small(<Seg>[t('MUNICIPALITY OF '), f(v, 'municipality')]),
    small(<Seg>[t('PROVINCE OF '), f(v, 'province'), t(' ) S.S.')]),
    spacer,
    title('AFFIDAVIT OF UNDERTAKING'),
    para(<Seg>[
      t('I, '),
      f(v, 'affiantName'),
      t(', of legal age, citizen of the '),
      f(v, 'citizenship', fallback: 'Philippines'),
      t(', '),
      f(v, 'civilStatus', fallback: 'single'),
      if (married) ...<Seg>[t(' to '), f(v, 'spouseName')],
      t(', with residence address at '),
      f(v, 'address'),
      t(
        ', having been duly sworn in accordance with law, hereby depose and say that:',
      ),
    ]),
    item(<Seg>[
      tb('1. '),
      t('I am the owner/authorized representative of the owner(s) of the '),
      f(v, 'parcelCount', fallback: '____'),
      t(' parcel(s) of land subject to an application for conversion.'),
    ]),
    item(<Seg>[
      tb('2. '),
      t(
        'The land subject of my application for conversion has no vertical or horizontal '
        'development of any kind that is related to any non-agricultural use.',
      ),
    ]),
    item(<Seg>[
      tb('3. '),
      t(
        'I undertake to post a bond to guarantee the present status of the land and my '
        'obligations under this application.',
      ),
    ]),
    para(<Seg>[
      tb('4. '),
      t(
        'The total number of farmers, agricultural lessees, share tenants, farmworkers, actual '
        'tillers, occupants, or others directly working on the land is:',
      ),
    ]),
    indent(<Seg>[t('[ ${sv(v, 'personsMode') == 'none' ? 'x' : ' '} ] None')]),
    indent(<Seg>[
      t('[ ${withPersons ? 'x' : ' '} ] '),
      f(v, 'personsCount', fallback: '_____'),
      t(' persons. Their names are:'),
    ]),
    if (withPersons)
      for (int i = 0; i < names.length; i++)
        indent(<Seg>[
          fv('personNames.$i', names[i], fallback: '______________________'),
        ]),
    para(<Seg>[
      tb('5. '),
      t(
        'I/we paid (or undertake to pay) disturbance compensation to the following persons at '
        'the following amounts and schedule of payments:',
      ),
    ]),
    docTable(<DocRow>[
      <DocCell>[
        cellText('NAME', bold: true),
        cellText('Amount', bold: true),
        cellText('Payment Due', bold: true),
      ],
      for (int i = 0; i < rows.length; i++)
        <DocCell>[
          cell(<Seg>[
            fv(
              'paymentRows.$i.name',
              rows[i]['name'] ?? '',
              fallback: '______________',
            ),
          ]),
          cell(<Seg>[
            fv(
              'paymentRows.$i.amount',
              rows[i]['amount'] ?? '',
              fallback: '__________',
            ),
          ]),
          cell(<Seg>[
            fv(
              'paymentRows.$i.paymentDue',
              rows[i]['paymentDue'] ?? '',
              fallback: '__________',
            ),
          ]),
        ],
    ]),
    para(<Seg>[
      tb('6. '),
      t('I/we erected '),
      f(v, 'billboardCount', fallback: '_______'),
      t(
        ' (number) of billboard(s) and undertake not to remove, deface, nor destroy said '
        'billboard(s), and that I/we shall repair or replace the same when damaged, until after '
        'the approving authority disposes of the application with finality.',
      ),
    ]),
    para(<Seg>[
      tb('7. '),
      t(
        'I/we have not commenced any action or filed any claim involving the land subject of '
        'my/our application for conversion in any court, tribunal or quasi-judicial agency. To '
        'the best of my/our knowledge, no such other action or claim is pending therein. I/we '
        'have knowledge of any controversy or proceeding involving the said parcel of land(s) or '
        'the rights of person over its possession and entitlement to its fruits or rights '
        'thereto as beneficiary, the determination of which is filed before any tribunal, court, '
        'the DAR or any other agency.',
      ),
    ]),
    para(<Seg>[
      tb('8. '),
      t(
        'With this instrument, I/we authorize the DAR to forfeit the bond in paragraph "3" of '
        'this affidavit the moment the DAR finds, upon proper notice, that there is development '
        'within the area, undertaken either before or after the filing of the present conversion '
        'application that is related to any non-agricultural use before the issuance of a '
        'conversion order.',
      ),
    ]),
    para(<Seg>[
      t(
        'IN WITNESS WHEREOF, we hereunto affix our signatures on the date and in the place '
        'indicated below.',
      ),
    ]),
    signature(<Seg>[t('______________________\nLANDOWNER/APPLICANT')]),
    small(<Seg>[
      t('TIN: '),
      f(v, 'applicantTin', fallback: '__________________'),
    ]),
    small(<Seg>[
      t('CTC No.: '),
      f(v, 'applicantCtcNo', fallback: '______________'),
    ]),
    small(<Seg>[
      t('Place: '),
      f(v, 'applicantPlace', fallback: '________________'),
    ]),
    small(<Seg>[
      t('Date: '),
      f(v, 'applicantDate', fallback: '_________________'),
    ]),
    spacer,
    small(<Seg>[t('REPUBLIC OF THE PHILIPPINES)')]),
    small(<Seg>[
      f(v, 'subscribedPlace', fallback: '____________________________'),
      t(') S.S.'),
    ]),
    small(<Seg>[
      t('SUBSCRIBED AND SWORN TO BEFORE ME, this day of '),
      f(v, 'subscribedDay', fallback: '____________'),
      t(' in '),
      f(v, 'subscribedPlace', fallback: '________________'),
      t(
        ', affiant exhibiting to me his/her Community Tax Certificate No. issued on ',
      ),
      f(v, 'ctcIssuedOn', fallback: '________________'),
      t(' 20'),
      f(v, 'ctcIssuedYear', fallback: '____'),
      t(' at '),
      f(v, 'ctcIssuedAt', fallback: '__________________________'),
      t('.'),
    ]),
  ];
}
