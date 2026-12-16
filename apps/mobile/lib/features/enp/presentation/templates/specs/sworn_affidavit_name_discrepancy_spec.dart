import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// Affidavit of Name Discrepancy (Stocks). Keys and wording follow web
/// `sworn-affidavit-name-discrepancy-editor.tsx`.
TemplateSpec swornAffidavitNameDiscrepancySpec() => TemplateSpec(
  id: 'sworn-affidavit-name-discrepancy',
  pages: 2,
  whatYouNeed: const <String>[
    'Venue',
    'Affiant Information',
    'Stock Details',
    'Explanations',
    'Name Variants',
    'Signing Details',
    'Sworn / Notarial',
  ],
  defaults: () => <String, dynamic>{
    for (final String k in _scalarKeys) k: '',
    'civilStatus': 'single',
    'explanations': <String>[''],
  },
  steps: const <TStep>[
    TStep('Affiant', <TSection>[
      TSection('Venue', <TItem>[
        TField('city', 'City', hint: 'e.g. Manila'),
        TField('province', 'Province / Region', hint: 'e.g. Metro Manila'),
      ]),
      TSection('Affiant Information', <TItem>[
        TField('affiantName', 'Affiant Full Name', hint: 'Full legal name'),
        TField(
          'civilStatus',
          'Civil Status',
          type: TFieldType.select,
          options: <String>['single', 'married'],
        ),
        TField(
          'address',
          'Complete Address',
          type: TFieldType.multiline,
          hint: 'Complete residential address',
        ),
      ]),
    ]),
    TStep('Stocks', <TSection>[
      TSection('Stock Details', <TItem>[
        TField(
          'companyName',
          'Company / Stock Name',
          hint: 'e.g. ABC Corporation',
        ),
        TField(
          'stockCertificateNo',
          'Certificate No.',
          hint: 'Certificate number',
        ),
        TField(
          'nameAppearedAs',
          'Name Appeared As (on certificate)',
          hint: 'Name as shown on certificate',
        ),
        TField(
          'recordsName',
          'Name in All Records',
          hint: 'Correct name in all documents',
        ),
      ]),
      TSection('Explanations', <TItem>[
        TGroup('explanations', 'Explanation', <TField>[
          TField(
            'value',
            'Explanation',
            type: TFieldType.multiline,
            hint: 'Explain the discrepancy',
          ),
        ], scalar: true),
      ]),
    ]),
    TStep('Names', <TSection>[
      TSection('Name Variants', <TItem>[
        TField('name1', 'Name 1', hint: 'First name variant'),
        TField('name2', 'Name 2', hint: 'Second name variant'),
        TField('name3', 'Name 3', hint: 'Third name variant'),
      ]),
    ]),
    TStep('Signing', <TSection>[
      TSection('Signing Details', <TItem>[
        TField('signDay', 'Day', hint: 'e.g. 12'),
        TField('signMonth', 'Month', hint: 'e.g. June'),
        TField('signYear', 'Year (20__)', hint: 'e.g. 26'),
        TField('signCity', 'City / Location', hint: 'e.g. Manila'),
      ]),
      TSection('Sworn / Notarial', <TItem>[
        TField(
          'swornDate',
          'Sworn Date',
          hint: 'e.g. June 12, 2026',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField('swornAt', 'Sworn At', hint: 'e.g. City of Manila'),
      ]),
    ]),
  ],
  document: _document,
);

const List<String> _scalarKeys = <String>[
  'city',
  'province',
  'affiantName',
  'address',
  'stockCertificateNo',
  'nameAppearedAs',
  'recordsName',
  'name1',
  'name2',
  'name3',
  'companyName',
  'signDay',
  'signMonth',
  'signYear',
  'signCity',
  'swornDate',
  'swornAt',
  'docNo',
  'pageNo',
  'bookNo',
  'seriesOf',
];

List<DocBlock> _document(Values v) {
  final List<String> list = lv(v, 'explanations');
  final int count = list.isEmpty ? 1 : list.length;
  final int namesNo = count + 2;
  Seg company() => f(v, 'companyName', fallback: 'Name of Stocks');
  return <DocBlock>[
    small(<Seg>[t('Republic of the Philippines')]),
    small(<Seg>[t('City of '), f(v, 'city')]),
    small(<Seg>[f(v, 'province'), t(' ) S.S.')]),
    spacer,
    title('AFFIDAVIT OF NAME DISCREPANCY'),
    para(<Seg>[
      t('I, '),
      f(v, 'affiantName', bold: true),
      t(', of legal age, '),
      f(v, 'civilStatus', fallback: 'single/married'),
      t(', Filipino citizen, residing at '),
      f(v, 'address'),
      t(
        ', after having duly sworn to in accordance with law, do hereby depose and say that:',
      ),
    ]),
    item(<Seg>[
      tb('1.  '),
      t('When I/He/She received the '),
      company(),
      t(' Stock Certificate No. '),
      f(v, 'stockCertificateNo'),
      t(', my/his/her name appeared as '),
      f(v, 'nameAppearedAs'),
      t(', whereas in all my/his/her documents and other records '),
      f(v, 'recordsName'),
      t('.'),
    ]),
    for (int i = 0; i < count; i++)
      item(<Seg>[
        tb('${i + 2}.  '),
        fv('explanations.$i', list.isEmpty ? '' : list[i]),
      ]),
    item(<Seg>[
      tb('$namesNo.  '),
      t('I am executing this Affidavit to attest to the fact that the names '),
      f(v, 'name1', fallback: 'Name1'),
      t(', '),
      f(v, 'name2', fallback: 'Name2'),
      t(', and '),
      f(v, 'name3', fallback: 'Name3'),
      t(', refers to one and the same person.'),
    ]),
    item(<Seg>[
      tb('${namesNo + 1}.  '),
      t(
        'I hereby further agree and undertake to hold free and harmless and to indemnify ',
      ),
      company(),
      t(
        ', its stock transfer agent ____________________________, and their respective ',
      ),
      t(
        'directors, officers and employees, of any and all claims, damages, charges, '
        'expenses, and liabilities of whatever nature that may arise from or in '
        'connection with the processing of stock-related transactions.',
      ),
    ]),
    item(<Seg>[
      tb('${namesNo + 2}.  '),
      t(
        'Finally, I am executing this Affidavit to attest to the truth of the foregoing '
        'statements and for all legal intents and purposes it may serve.',
      ),
    ]),
    spacer,
    para(<Seg>[
      ti('IN WITNESS WHEREOF, I have hereunto affixed my signature this '),
      f(v, 'signDay', fallback: '____'),
      ti(' day of '),
      f(v, 'signMonth', fallback: '_______'),
      ti(', 20'),
      f(v, 'signYear', fallback: '__'),
      ti(' at '),
      f(v, 'signCity'),
      ti('.'),
    ]),
    signature(<Seg>[t('______________________\nAffiant')]),
    small(<Seg>[
      t('SUBSCRIBED AND SWORN to before me this '),
      f(v, 'swornDate'),
      t(' at '),
      f(v, 'swornAt'),
      t(', Philippines.'),
    ]),
  ];
}
