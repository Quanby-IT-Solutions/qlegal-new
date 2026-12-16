import 'package:mobile/features/enp/presentation/templates/template_model.dart';

const String _line =
    '____________________________________________________________';

const List<String> _keys = <String>[
  'executionPlace',
  'mortgagorName',
  'mortgagorAddress',
  'mortgageeName',
  'mortgageeAddress',
  'loanAmountWords',
  'loanAmountFigures',
  'propertyLocation',
  'propertyTctCctNo',
  'propertyDescription',
  'registeredDeedsOffice',
  'propertyAreaSqm',
  'interestRate',
  'paymentPeriodYears',
  'executionDay',
  'executionMonthYear',
  'executionCity',
  'mortgagorSignatureName',
  'mortgageeSignatureName',
  'mortgagorSpouseName',
  'mortgageeSpouseName',
  'witness1Name',
  'witness2Name',
  'notaryCityProvince',
  'ackDay',
  'ackMonthYear',
  'ackIdName1',
  'ackIdDetails1',
  'ackIdName2',
  'ackIdDetails2',
];

/// Real Estate Mortgage, after web `real-estate-mortgage-editor.tsx`.
TemplateSpec realEstateMortgageSpec() => TemplateSpec(
  id: 'real-estate-mortgage',
  pages: 3,
  whatYouNeed: const <String>[
    'Mortgagor Details',
    'Mortgagee Details',
    'Loan and Property',
    'Execution and Signatures',
    'Acknowledgment',
  ],
  defaults: () => <String, dynamic>{
    for (final String k in _keys) k: '',
    'mortgagorCivilStatus': 'single',
    'mortgageeCivilStatus': 'single',
  },
  steps: const <TStep>[
    TStep('Mortgagor and mortgagee', <TSection>[
      TSection('Mortgagor Details', <TItem>[
        TField('mortgagorName', 'Mortgagor Name'),
        TField('mortgagorCivilStatus', 'Civil Status'),
        TField('mortgagorAddress', 'Address', type: TFieldType.multiline),
      ]),
      TSection('Mortgagee Details', <TItem>[
        TField('mortgageeName', 'Mortgagee Name'),
        TField('mortgageeCivilStatus', 'Civil Status'),
        TField('mortgageeAddress', 'Address', type: TFieldType.multiline),
      ]),
    ]),
    TStep('Loan and Property', <TSection>[
      TSection('Loan and Property', <TItem>[
        TField('executionPlace', 'Execution Place'),
        TField(
          'loanAmountWords',
          'Loan Amount (Words)',
          type: TFieldType.multiline,
        ),
        TField('loanAmountFigures', 'Loan Amount (Figures)'),
        TField('propertyLocation', 'Property Location'),
        TField('propertyTctCctNo', 'TCT/CCT No.'),
        TField(
          'propertyDescription',
          'Property Description',
          type: TFieldType.multiline,
        ),
        TField('registeredDeedsOffice', 'Register of Deeds Office'),
        TField('propertyAreaSqm', 'Area (sq. m.)'),
        TField('interestRate', 'Interest Rate'),
        TField('paymentPeriodYears', 'Payment Period (years)'),
      ]),
    ]),
    TStep('Execution and Signatures', <TSection>[
      TSection('Execution and Signatures', <TItem>[
        TField('executionDay', 'Execution Day'),
        TField('executionMonthYear', 'Execution Month/Year'),
        TField('executionCity', 'Execution City'),
        TField('mortgagorSignatureName', 'Mortgagor Signatory'),
        TField('mortgageeSignatureName', 'Mortgagee Signatory'),
        TField('mortgagorSpouseName', 'Mortgagor Spouse'),
        TField('mortgageeSpouseName', 'Mortgagee Spouse'),
        TField('witness1Name', 'Witness 1'),
        TField('witness2Name', 'Witness 2'),
      ]),
    ]),
    TStep('Acknowledgment', <TSection>[
      TSection('Acknowledgment', <TItem>[
        TField('notaryCityProvince', 'Notary City/Province'),
        TField('ackDay', 'Acknowledgment Day'),
        TField('ackMonthYear', 'Acknowledgment Month/Year'),
        TField('ackIdName1', 'Appearing Party 1'),
        TField('ackIdDetails1', 'Proof of Identity 1'),
        TField('ackIdName2', 'Appearing Party 2'),
        TField('ackIdDetails2', 'Proof of Identity 2'),
      ]),
    ]),
  ],
  document: _document,
);

List<DocBlock> _document(Values v) => <DocBlock>[
  title('REAL ESTATE MORTGAGE'),
  para(<Seg>[t('KNOW ALL MEN BY THESE PRESENTS:')]),
  para(<Seg>[
    t('This REAL ESTATE MORTGAGE (REM), made and executed in '),
    f(v, 'executionPlace'),
    t(', Philippines, by and between:'),
  ]),
  centered(<Seg>[t(_line)]),
  small(<Seg>[
    t(
      '(State the full name of the mortgagor/borrower if natural person; if juridical entity, '
      'state full name and authorized signatory)',
    ),
  ]),
  para(<Seg>[
    f(v, 'mortgagorName'),
    t(', of legal age, single/married to '),
    f(v, 'mortgagorSpouseName'),
    t(
      ', Filipino/doing business within the Philippines, and with residence/principal address at ',
    ),
    f(v, 'mortgagorAddress'),
    t(', hereinafter referred to as the MORTGAGOR/BORROWER,'),
  ]),
  para(<Seg>[
    t(
      "(If the mortgagor/borrower has an authorized representative, a Special Power of "
      "Attorney/Board Resolution/Secretary's Certificate must be attached as Annex \"____\")",
    ),
  ]),
  centered(<Seg>[t('-and-')]),
  centered(<Seg>[t(_line)]),
  small(<Seg>[
    t(
      '(State the full name of the mortgagee/lender if natural person; if juridical entity, '
      'state full name and authorized signatory)',
    ),
  ]),
  para(<Seg>[
    f(v, 'mortgageeName'),
    t(', of legal age, single/married to '),
    f(v, 'mortgageeSpouseName'),
    t(
      ', Filipino/doing business within the Philippines, and with residence/principal address at ',
    ),
    f(v, 'mortgageeAddress'),
    t(', hereinafter referred to as the MORTGAGEE/LENDER,'),
  ]),
  para(<Seg>[
    t(
      "(If the mortgagee/lender has an authorized representative, a Special Power of "
      "Attorney/Board Resolution/Secretary's Certificate must be attached as Annex \"____\")",
    ),
  ]),
  centered(<Seg>[tb('WITNESSETH THAT:')]),
  para(<Seg>[
    t(
      'This agreement is entered into by the parties for the purpose of obtaining a loan in the sum of ',
    ),
    f(v, 'loanAmountWords'),
    t(' PESOS ('),
    f(v, 'loanAmountFigures'),
    t(
      '), Philippine currency, to be paid by the MORTGAGOR/BORROWER, who hereby by way of '
      'MORTGAGE, unto the said MORTGAGEE/LENDER, his/her/their heirs and assigns, that certain '
      'parcel of land, together with all buildings and improvements thereon, situated in ',
    ),
    f(v, 'propertyLocation'),
    t(', more particularly described as follows:'),
  ]),
  centered(<Seg>[t('TCT NO. '), f(v, 'propertyTctCctNo')]),
  small(<Seg>[
    t(
      '(TECHNICAL DESCRIPTION OF THE PROPERTY - indicate Lot No., Block No., Plan No. for Land '
      'Properties/Unit Description for Condominium/Parking Units)',
    ),
  ]),
  para(<Seg>[
    f(
      v,
      'propertyDescription',
      fallback: List<String>.filled(8, _line).join('\n'),
    ),
  ]),
  para(<Seg>[
    t(
      'of which real property, the MORTGAGOR is the registered owner in accordance with the '
      'provisions of the Presidential Decree No. 1529 (PD 1529) or the Property Registration '
      'Decree, as evidenced by Original/Transfer/Condominium (OCT/TCT/CCT) No. ',
    ),
    f(v, 'propertyTctCctNo'),
    t(', registered at the Register of Deeds of '),
    f(v, 'registeredDeedsOffice'),
    t(', with an area of '),
    f(v, 'propertyAreaSqm'),
    t(' SQUARE METERS (____ sq. m.);'),
  ]),
  para(<Seg>[
    t(
      'WHEREAS, the MORTGAGOR/BORROWER shall not dispose or transfer the said parcel of land '
      'without the knowledge and consent of the MORTGAGEE/LENDER;',
    ),
  ]),
  para(<Seg>[
    t(
      'WHEREAS, in the event of default by the MORTGAGOR/BORROWER, the obligation to pay the '
      'above-mentioned consideration shall be payable with interest. Failure to pay shall '
      'subject the MORTGAGEE/LENDER to file a Petition for Extrajudicial or Judicial '
      'Foreclosure of Mortgage in accordance with the provisions of Act 3135 and/or the Rules '
      'of Court;',
    ),
  ]),
  para(<Seg>[
    t(
      'PROVIDED, HOWEVER, that if the MORTGAGOR/BORROWER shall pay or cause to be paid to said '
      'MORTGAGEE/LENDER, his/her/their heirs or assigns, the sum of ',
    ),
    f(v, 'loanAmountFigures'),
    t(' PESOS ('),
    f(v, 'loanAmountWords'),
    t('), to be paid within a period of '),
    f(v, 'paymentPeriodYears'),
    t(
      ' years/months and after execution of this REAL ESTATE MORTGAGE, together with interest thereon at the rate of ',
    ),
    f(v, 'interestRate'),
    t(
      ' percent (____%) per annum/month, then this mortgage shall be discharged and of no effect;',
    ),
  ]),
  para(<Seg>[
    t(
      'OTHERWISE, this REM shall remain in full force and shall be enforceable in the manner provided for by law.',
    ),
  ]),
  para(<Seg>[
    t('IN WITNESS WHEREOF, I have hereunto set my hand this '),
    f(v, 'executionDay'),
    t(' day of '),
    f(v, 'executionMonthYear'),
    t(', 20____, in '),
    f(v, 'executionCity'),
    t(', Philippines.'),
  ]),
  signature(<Seg>[
    f(v, 'mortgagorSignatureName'),
    t('\n(Full name and signature of the Mortgagor/Borrower)'),
  ]),
  signature(<Seg>[
    f(v, 'mortgageeSignatureName'),
    t('\n(Full name and signature of the Mortgagee/Lender)'),
  ]),
  centered(<Seg>[t('With marital consent.')]),
  signature(<Seg>[
    f(v, 'mortgagorSpouseName'),
    t("\n(Full name and signature of Mortgagor's/Borrower's Spouse)"),
  ]),
  signature(<Seg>[
    f(v, 'mortgageeSpouseName'),
    t("\n(Full name and signature of Mortgagee's/Lender's Spouse)"),
  ]),
  centered(<Seg>[t('SIGNED IN THE PRESENCE OF:')]),
  signature(<Seg>[f(v, 'witness1Name')]),
  signature(<Seg>[f(v, 'witness2Name')]),
  centered(<Seg>[tb('ACKNOWLEDGMENT')]),
  para(<Seg>[t('REPUBLIC OF THE PHILIPPINES )')]),
  para(<Seg>[f(v, 'notaryCityProvince'), t(' ) S.S.')]),
  para(<Seg>[
    t('BEFORE ME, a Notary Public for and in '),
    f(v, 'notaryCityProvince'),
    t(', this '),
    f(v, 'ackDay'),
    t(' day of '),
    f(v, 'ackMonthYear'),
    t(', personally appeared:'),
  ]),
  docTable(<DocRow>[
    <DocCell>[
      cellText('Name', bold: true),
      cellText('Proof of Identity', bold: true),
      cellText('Date and Place Issued', bold: true),
    ],
    <DocCell>[
      cell(<Seg>[f(v, 'ackIdName1')]),
      cell(<Seg>[f(v, 'ackIdDetails1')]),
      cellText('_____________'),
    ],
    <DocCell>[
      cell(<Seg>[f(v, 'ackIdName2')]),
      cell(<Seg>[f(v, 'ackIdDetails2')]),
      cellText('_____________'),
    ],
  ]),
  para(<Seg>[
    t(
      'Known to me to be the same persons who executed the foregoing instrument, and '
      'acknowledged that the same is/are his/her/their free act and voluntary deed.',
    ),
  ]),
  para(<Seg>[
    t(
      'This instrument consisting of _________ (___) pages, including wherein this '
      'acknowledgment is written, has been signed by the parties and their instrumental '
      'witnesses on each and every page and on the space provided for their signature, and '
      'relates to _____________ (_____) parcels of land.',
    ),
  ]),
  para(<Seg>[
    t('WITNESS MY HAND AND SEAL, at '),
    f(v, 'notaryCityProvince'),
    t(', on this ______ day of __________, 20_____.'),
  ]),
];
