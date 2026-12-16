import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// Judicial Affidavit (Affirmation or Oath). Keys and wording follow web
/// `judicial-affidavit-editor.tsx`.
TemplateSpec judicialAffidavitSpec() => TemplateSpec(
  id: 'judicial-affidavit',
  pages: 3,
  whatYouNeed: const <String>[
    'Case and witness',
    'Questions and answers',
    'Lawyer attestation',
    'Subscribed and sworn',
  ],
  defaults: () => <String, dynamic>{
    'branchNumber': '',
    'courtCityProvince': '',
    'caseTitle': '',
    'caseNumber': '',
    'witnessName': '',
    'civilStatus': 'single',
    'address': '',
    'partyName': 'plaintiff/defendant/People of the Philippines',
    'questionAnswers':
        'Q1: [Question]\nA1: [Answer]\n\nQ2: [Question]\nA2: [Answer]',
    'witnessSignatureName': '',
    'lawyerName': '',
    'partyRepresented': '',
    'lawyerPtrNo': '',
    'lawyerRollNo': '',
    'lawyerAddressContact': '',
    'subscribedDay': '',
    'subscribedMonth': '',
    'subscribedYear': '',
    'idProof': 'competent proof of identity',
  },
  steps: const <TStep>[
    TStep('Case and witness', <TSection>[
      TSection('Case and witness', <TItem>[
        TField('branchNumber', 'Branch Number'),
        TField('courtCityProvince', 'Court City/Province'),
        TField('caseTitle', 'Case Title'),
        TField('caseNumber', 'Case Number'),
        TField('witnessName', 'Witness Name'),
        TField('civilStatus', 'Civil Status'),
        TField('address', 'Address', type: TFieldType.multiline),
        TField('partyName', 'Party Name'),
      ]),
    ]),
    TStep('Testimony', <TSection>[
      TSection('Questions and answers', <TItem>[
        TField(
          'questionAnswers',
          'Questions and Answers',
          type: TFieldType.multiline,
        ),
        TField('witnessSignatureName', 'Witness Signature Name'),
      ]),
    ]),
    TStep('Lawyer', <TSection>[
      TSection('Lawyer attestation', <TItem>[
        TField('lawyerName', 'Lawyer Name'),
        TField('partyRepresented', 'Party Represented'),
        TField('lawyerPtrNo', 'Lawyer PTR No.'),
        TField('lawyerRollNo', 'Lawyer Roll No.'),
        TField(
          'lawyerAddressContact',
          'Lawyer Address / Contact',
          type: TFieldType.multiline,
        ),
      ]),
    ]),
    TStep('Sworn', <TSection>[
      TSection('Subscribed and sworn', <TItem>[
        TField(
          'subscribedDay',
          'Subscribed Day',
          type: TFieldType.number,
          digitsOnly: true,
        ),
        TField('subscribedMonth', 'Subscribed Month'),
        TField(
          'subscribedYear',
          'Subscribed Year (20__)',
          type: TFieldType.number,
          digitsOnly: true,
        ),
        TField('idProof', 'ID Proof'),
      ]),
    ]),
  ],
  document: _document,
);

List<DocBlock> _document(Values v) {
  Seg witness() => f(v, 'witnessName', fallback: 'Name of Witness');
  Seg lawyer() => f(v, 'lawyerName', fallback: 'Name of Lawyer');
  return <DocBlock>[
    para(<Seg>[t('REPUBLIC OF THE PHILIPPINES')]),
    para(<Seg>[t('REGIONAL TRIAL COURT')]),
    para(<Seg>[t('[Branch Number], [City/Province]')]),
    para(<Seg>[
      f(v, 'branchNumber', fallback: 'Branch Number'),
      t(', '),
      f(v, 'courtCityProvince', fallback: 'City/Province'),
    ]),
    spacer,
    para(<Seg>[t('[Case Title]')]),
    para(<Seg>[f(v, 'caseTitle', fallback: 'Case Title')]),
    para(<Seg>[t('[Case Number]')]),
    para(<Seg>[f(v, 'caseNumber', fallback: 'Case Number')]),
    spacer,
    para(<Seg>[t('JUDICIAL AFFIDAVIT OF '), witness()]),
    para(<Seg>[
      t('I, '),
      witness(),
      t(', of legal age, Filipino, '),
      f(v, 'civilStatus', fallback: 'civil status'),
      t(', and residing at '),
      f(v, 'address', fallback: 'complete address'),
      t(
        ', after having been duly sworn to in accordance with law, depose and state that:',
      ),
    ]),
    para(<Seg>[t('PRELIMINARY STATEMENTS:')]),
    item(<Seg>[
      tb('1.  '),
      t('I am a witness for the '),
      f(
        v,
        'partyName',
        fallback: 'plaintiff/defendant/People of the Philippines',
      ),
      t(' in the above-captioned case.'),
    ]),
    item(<Seg>[
      tb('2.  '),
      t(
        'The purpose of this affidavit is to present my testimony in lieu of direct '
        'examination, pursuant to the Judicial Affidavit Rule.',
      ),
    ]),
    item(<Seg>[
      tb('3.  '),
      t(
        'I am executing this affidavit freely and voluntarily, fully aware of its '
        'contents and of my obligation to tell the truth.',
      ),
    ]),
    para(<Seg>[t('QUESTIONS AND ANSWERS:')]),
    quote(<Seg>[
      f(
        v,
        'questionAnswers',
        fallback: 'Set forth questions and corresponding answers.',
      ),
    ]),
    para(<Seg>[t("WITNESS'S ATTESTATION:")]),
    para(<Seg>[
      t(
        'IN WITNESS WHEREOF, I attest that I have read this Judicial Affidavit and the '
        'same has been explained to me in a language/dialect that I fully understand. '
        'I further attest that I understand I can be charged with perjury if I make '
        'any false statements.',
      ),
    ]),
    signature(<Seg>[
      t('(SIGNATURE OF WITNESS)\n'),
      f(v, 'witnessSignatureName', fallback: 'Name of Witness'),
      t('\nAffiant'),
    ]),
    para(<Seg>[t("LAWYER'S ATTESTATION:")]),
    para(<Seg>[
      t('I, '),
      lawyer(),
      t(', counsel for the '),
      f(v, 'partyRepresented', fallback: 'party'),
      t(', hereby certify and state that:'),
    ]),
    item(<Seg>[
      tb('1.  '),
      t('I personally examined the witness, '),
      witness(),
      t('.'),
    ]),
    item(<Seg>[
      tb('2.  '),
      t(
        'I explained to her/him the substance of the questions and answers recorded in '
        'this Judicial Affidavit.',
      ),
    ]),
    item(<Seg>[
      tb('3.  '),
      t(
        'I informed her/him of the obligation to tell the truth and possible legal '
        'liabilities for false testimony.',
      ),
    ]),
    signature(<Seg>[
      t('(SIGNATURE OF LAWYER)\n'),
      lawyer(),
      t('\nPTR No. '),
      f(v, 'lawyerPtrNo', fallback: '____'),
      t('\nRoll of Attorneys No. '),
      f(v, 'lawyerRollNo', fallback: '____'),
      t('\n'),
      f(v, 'lawyerAddressContact', fallback: 'Address and Contact Information'),
    ]),
    para(<Seg>[
      t('SUBSCRIBED AND SWORN TO before me this '),
      f(v, 'subscribedDay', fallback: '__'),
      t(' day of '),
      f(v, 'subscribedMonth', fallback: '________'),
      t(', 20'),
      f(v, 'subscribedYear', fallback: '__'),
      t(', affiant exhibiting to me her/his '),
      f(v, 'idProof', fallback: 'competent proof of identity'),
      t('.'),
    ]),
  ];
}
