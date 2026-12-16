import 'package:mobile/features/enp/presentation/templates/template_model.dart';

const String _complaint =
    'That I am the complainant in the above-entitled administrative case, and I have caused the '
    'preparation of the foregoing formal charge and affidavit; I have read and understood its '
    'content and the same are true and correct to my own personal knowledge and based on '
    'authentic records.';

const String _noOtherAction =
    "That I have not commenced any other case/action or proceeding involving the same issues "
    "before this office, the different People's Law Enforcement Board of other "
    'Cities/Municipalities, the NAPOLCOM or other PNP administrative and disciplinary '
    'authority/machinery, and that to the best of my knowledge no such action or other '
    'Cities/Municipalities, the NAPOLCOM or the PNP administrative and disciplinary '
    'authority/machinery.';

const String _undertaking =
    'That if I should thereafter learn a similar action or proceedings has been filed or is '
    "pending before this office, the different People's Law Enforcement Board of other "
    'Cities/Municipalities, the NAPOLCOM or other PNP administrative/disciplinary '
    'authority/machinery I undertake to promptly inform the said office/agencies of that fact '
    'within five (5) days therefrom.';

/// Verification and Certification Against Forum Shopping. Keys and wording follow web
/// `verification-and-certification-against-forum-shopping-editor.tsx`.
TemplateSpec verificationAndCertificationAgainstForumShoppingSpec() =>
    TemplateSpec(
      id: 'verification-and-certification-against-forum-shopping',
      whatYouNeed: const <String>[
        'Affiant',
        'Statements (paragraphs 1 to 3)',
        'Signing and oath',
      ],
      defaults: () => <String, dynamic>{
        'city': 'Quezon City',
        'affiantName': '',
        'legalAge': '',
        'civilStatus': 'single',
        'address': '',
        'complaintDescription': _complaint,
        'noOtherActionStatement': _noOtherAction,
        'undertakingStatement': _undertaking,
        'signatureDay': '',
        'signatureMonth': '',
        'signatureYear': '',
        'signatureCity': 'Quezon City, Metro Manila',
        'subscribedDay': '',
        'subscribedMonth': '',
        'subscribedYear': '',
        'idType': 'competent proof of identity',
        'idNumber': '',
      },
      steps: const <TStep>[
        TStep('Affiant', <TSection>[
          TSection('Affiant', <TItem>[
            TField('city', 'City'),
            TField('affiantName', 'Affiant Name'),
            TField(
              'legalAge',
              'Legal Age',
              type: TFieldType.number,
              digitsOnly: true,
              maxLength: 3,
            ),
            TField(
              'civilStatus',
              'Civil Status',
              type: TFieldType.select,
              options: <String>[
                'single',
                'married',
                'widowed',
                'divorced',
                'separated',
              ],
              allowOther: true,
              hint: 'married/single',
            ),
            TField('address', 'Address', type: TFieldType.multiline),
          ]),
        ]),
        TStep('Statements', <TSection>[
          TSection('Statements', <TItem>[
            TField(
              'complaintDescription',
              'Paragraph 1',
              type: TFieldType.multiline,
            ),
            TField(
              'noOtherActionStatement',
              'Paragraph 2',
              type: TFieldType.multiline,
            ),
            TField(
              'undertakingStatement',
              'Paragraph 3',
              type: TFieldType.multiline,
            ),
          ]),
        ]),
        TStep('Signing and oath', <TSection>[
          TSection('Signing', <TItem>[
            TField(
              'signatureDay',
              'Signature Day',
              type: TFieldType.number,
              digitsOnly: true,
              maxLength: 2,
            ),
            TField('signatureMonth', 'Signature Month'),
            TField('signatureYear', 'Signature Year', hint: '20__'),
            TField('signatureCity', 'Signature City'),
          ]),
          TSection('Sworn before notary', <TItem>[
            TField(
              'subscribedDay',
              'Subscribed Day',
              type: TFieldType.number,
              digitsOnly: true,
              maxLength: 2,
            ),
            TField('subscribedMonth', 'Subscribed Month'),
            TField('subscribedYear', 'Subscribed Year', hint: '20__'),
            TField('idType', 'ID Type'),
            TField('idNumber', 'ID Number'),
          ]),
        ]),
      ],
      document: _document,
    );

List<DocBlock> _document(Values v) => <DocBlock>[
  small(<Seg>[t('Republic of the Philippines)')]),
  small(<Seg>[f(v, 'city'), t('......................)S.S.')]),
  spacer,
  title('VERIFICATION AND CERTIFICATION'),
  title('AGAINST FORUM SHOPPING'),
  para(<Seg>[
    t('I, '),
    f(v, 'affiantName'),
    t(', of legal age, '),
    f(v, 'civilStatus', fallback: 'married/single'),
    t(' and a resident of '),
    f(v, 'address'),
    t(
      ', after having been duly sworn to in accordance with law hereby depose and say:',
    ),
  ]),
  para(<Seg>[f(v, 'complaintDescription')]),
  para(<Seg>[f(v, 'noOtherActionStatement')]),
  para(<Seg>[f(v, 'undertakingStatement')]),
  spacer,
  para(<Seg>[
    tb('IN WITNESS WHEREOF'),
    t(', I have hereunto affix my signature in this document this '),
    f(v, 'signatureDay', fallback: '____'),
    t(' day of '),
    f(v, 'signatureMonth', fallback: '____________'),
    t(', '),
    f(v, 'signatureYear', fallback: '20__'),
    t(' here at '),
    f(v, 'signatureCity'),
    t(', Philippines.'),
  ]),
  signature(<Seg>[t('______________________\nAffiant')]),
  small(<Seg>[
    tb('SUBSCRIBED AND SWORN'),
    t(' to before me this '),
    f(v, 'subscribedDay', fallback: '____'),
    t(' day of '),
    f(v, 'subscribedMonth', fallback: '____________'),
    t(', '),
    f(v, 'subscribedYear', fallback: '20__'),
    t(' at '),
    f(v, 'city'),
    t('. The affiant exhibited to me his/her competent proof of identity '),
    f(v, 'idType', fallback: 'competent proof of identity'),
    t(' '),
    f(v, 'idNumber', fallback: '____________'),
    t('.'),
  ]),
];
