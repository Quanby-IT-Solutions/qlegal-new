import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// Omnibus Sworn Statement (procurement). Keys and wording follow web
/// `omnibus-sworn-statement-editor.tsx`.
TemplateSpec omnibusSwornStatementSpec() => TemplateSpec(
  id: 'omnibus-sworn-statement',
  pages: 2,
  whatYouNeed: const <String>[
    'Affiant',
    'Bidder and project',
    'Clause Options Visibility',
    'Signing',
  ],
  defaults: () => <String, dynamic>{
    'cityMunicipality': '',
    'affiantName': '',
    'civilStatus': 'single',
    'nationality': 'Filipino',
    'affiantAddress': '',
    'bidderName': '',
    'bidderAddress': '',
    'projectName': '',
    'procuringEntity': '',
    for (final String k in _toggles) k: true,
    'witnessDay': '',
    'witnessMonth': '',
    'witnessYear': '',
    'witnessPlace': '',
    'authorizedSignatory': "Bidder's Representative/Authorized Signatory",
  },
  steps: const <TStep>[
    TStep('Affiant', <TSection>[
      TSection('Affiant', <TItem>[
        TField('cityMunicipality', 'City / Municipality'),
        TField('affiantName', 'Affiant Name'),
        TField('civilStatus', 'Civil Status'),
        TField('nationality', 'Nationality'),
        TField('affiantAddress', 'Affiant Address', type: TFieldType.multiline),
      ]),
    ]),
    TStep('Bidder', <TSection>[
      TSection('Bidder and project', <TItem>[
        TField('bidderName', 'Bidder Name'),
        TField('bidderAddress', 'Bidder Address', type: TFieldType.multiline),
        TField('projectName', 'Project Name'),
        TField('procuringEntity', 'Procuring Entity'),
      ]),
    ]),
    TStep('Clauses', <TSection>[
      TSection('Clause Options Visibility', <TItem>[
        TField(
          'showClause1SoleProprietorship',
          'Show Clause 1 - Sole Proprietorship',
          type: TFieldType.checkbox,
        ),
        TField(
          'showClause1Entity',
          'Show Clause 1 - Partnership/Corporation',
          type: TFieldType.checkbox,
        ),
        TField(
          'showClause2SoleProprietorship',
          'Show Clause 2 - Sole Proprietorship',
          type: TFieldType.checkbox,
        ),
        TField(
          'showClause2Entity',
          'Show Clause 2 - Partnership/Corporation',
          type: TFieldType.checkbox,
        ),
        TField(
          'showClause6SoleProprietorship',
          'Show Clause 6 - Sole Proprietorship',
          type: TFieldType.checkbox,
        ),
        TField(
          'showClause6Partnership',
          'Show Clause 6 - Partnership/Cooperative',
          type: TFieldType.checkbox,
        ),
        TField(
          'showClause6Corporation',
          'Show Clause 6 - Corporation/Joint Venture',
          type: TFieldType.checkbox,
        ),
      ]),
    ]),
    TStep('Signing', <TSection>[
      TSection('Signing', <TItem>[
        TField(
          'witnessDay',
          'Witness Day',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
        ),
        TField('witnessMonth', 'Witness Month'),
        TField(
          'witnessYear',
          'Witness Year (20__)',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
        ),
        TField('witnessPlace', 'Witness Place'),
        TField('authorizedSignatory', 'Authorized Signatory Label'),
      ]),
    ]),
  ],
  document: _document,
);

const List<String> _toggles = <String>[
  'showClause1SoleProprietorship',
  'showClause1Entity',
  'showClause2SoleProprietorship',
  'showClause2Entity',
  'showClause6SoleProprietorship',
  'showClause6Partnership',
  'showClause6Corporation',
];

List<DocBlock> _document(Values v) {
  bool on(String k) => v[k] == true;
  Seg bidder() => f(v, 'bidderName', fallback: 'Name of Bidder');
  Seg bidderAddr() => f(v, 'bidderAddress', fallback: 'Address of Bidder');
  Seg project() => f(v, 'projectName', fallback: 'Name of the Project');
  return <DocBlock>[
    title('Omnibus Sworn Statement'),
    para(<Seg>[t('REPUBLIC OF THE PHILIPPINES )')]),
    para(<Seg>[
      t('CITY/MUNICIPALITY OF '),
      f(v, 'cityMunicipality', fallback: '_______'),
      t(' ) S.S.'),
    ]),
    para(<Seg>[tb('AFFIDAVIT')]),
    para(<Seg>[
      t('I, '),
      f(v, 'affiantName', fallback: 'Name of Affiant'),
      t(', of legal age, '),
      f(v, 'civilStatus', fallback: 'Civil Status'),
      t(', '),
      f(v, 'nationality', fallback: 'Nationality'),
      t(', and residing at '),
      f(v, 'affiantAddress', fallback: 'Address of Affiant'),
      t(
        ', after having been duly sworn in accordance with law, do hereby depose and state that:',
      ),
    ]),
    item(<Seg>[tb('1.  '), t('Select one, delete the other:')]),
    if (on('showClause1SoleProprietorship'))
      indent(<Seg>[
        ti('If a sole proprietorship:'),
        t(' I am the sole proprietor of '),
        bidder(),
        t(' with office address at '),
        bidderAddr(),
        t(';'),
      ]),
    if (on('showClause1Entity'))
      indent(<Seg>[
        ti('If a partnership, corporation, cooperative, or joint venture:'),
        t(' I am the duly authorized and designated representative of '),
        bidder(),
        t(' with office address at '),
        bidderAddr(),
        t(';'),
      ]),
    item(<Seg>[tb('2.  '), t('Select one, delete the other:')]),
    if (on('showClause2SoleProprietorship'))
      indent(<Seg>[
        ti('If a sole proprietorship:'),
        t(' As the owner and sole proprietor of '),
        bidder(),
        t(
          ', I have full power and authority to represent it in the bidding for ',
        ),
        project(),
        t(' of '),
        f(v, 'procuringEntity', fallback: 'Name of the Procuring Entity'),
        t(';'),
      ]),
    if (on('showClause2Entity'))
      indent(<Seg>[
        ti('If a partnership, corporation, cooperative, or joint venture:'),
        t(' I am granted full power and authority to represent '),
        bidder(),
        t(' in the bidding as shown in the attached authority document;'),
      ]),
    item(<Seg>[
      tb('3.  '),
      bidder(),
      t(
        ' is not blacklisted or barred from bidding by the Government of the '
        'Philippines or any agency, office, corporation, or local government unit.',
      ),
    ]),
    item(<Seg>[
      tb('4.  '),
      t(
        'Each of the documents submitted in satisfaction of the bidding requirements '
        'is an authentic copy of the original, complete, and all statements and '
        'information provided therein are true and correct;',
      ),
    ]),
    item(<Seg>[
      tb('5.  '),
      bidder(),
      t(
        ' is authorizing the Head of the Procuring Entity or its duly authorized '
        'representative(s) to verify all the documents submitted;',
      ),
    ]),
    item(<Seg>[tb('6.  '), t('Select one, delete the rest:')]),
    if (on('showClause6SoleProprietorship'))
      indent(<Seg>[
        ti('If a sole proprietorship:'),
        t(
          ' I am not related to the Head of the Procuring Entity, members of the BAC, '
          'the Technical Working Group, and the BAC Secretariat, by consanguinity or '
          'affinity up to the third civil degree;',
        ),
      ]),
    if (on('showClause6Partnership'))
      indent(<Seg>[
        ti('If a partnership or cooperative:'),
        t(' None of the officers and members of '),
        bidder(),
        t(
          ' is related to the Head of the Procuring Entity, members of the BAC, the '
          'Technical Working Group, and the BAC Secretariat, by consanguinity or '
          'affinity up to the third civil degree;',
        ),
      ]),
    if (on('showClause6Corporation'))
      indent(<Seg>[
        ti('If a corporation or joint venture:'),
        t(' None of the officers, directors, and controlling stockholders of '),
        bidder(),
        t(
          ' is related to the Head of the Procuring Entity, members of the BAC, the '
          'Technical Working Group, and the BAC Secretariat, by consanguinity or '
          'affinity up to the third civil degree;',
        ),
      ]),
    item(<Seg>[
      tb('7.  '),
      bidder(),
      t(' complies with existing labor laws and standards; and'),
    ]),
    item(<Seg>[
      tb('8.  '),
      bidder(),
      t(
        ' is aware of and has undertaken the following responsibilities as a Bidder:',
      ),
    ]),
    indent(<Seg>[t('8.1  Carefully examine all of the Bidding Documents;')]),
    indent(<Seg>[
      t(
        '8.2  Acknowledge all conditions, local or otherwise, affecting the implementation of the Contract;',
      ),
    ]),
    indent(<Seg>[
      t(
        '8.3  Made an estimate of the facilities available and needed for the contract to be bid, if any; and',
      ),
    ]),
    indent(<Seg>[
      t('8.4  Inquire or secure Supplemental/Bid Bulletin(s) issued for the '),
      project(),
      t('.'),
    ]),
    spacer,
    para(<Seg>[
      t('IN WITNESS WHEREOF, I have hereunto set my hand this '),
      f(v, 'witnessDay', fallback: '__'),
      t(' day of '),
      f(v, 'witnessMonth', fallback: '____'),
      t(', 20'),
      f(v, 'witnessYear', fallback: '__'),
      t(' at '),
      f(v, 'witnessPlace', fallback: '____________'),
      t(', Philippines.'),
    ]),
    signature(<Seg>[
      t('______________________\n'),
      f(
        v,
        'authorizedSignatory',
        fallback: "Bidder's Representative/Authorized Signatory",
      ),
    ]),
  ];
}
