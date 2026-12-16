import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// Petition for Voluntary Confinement for Treatment (Annex "D"). Keys and wording follow web
/// `petition-for-voluntary-confinement-treatment-editor.tsx`.
TemplateSpec petitionForVoluntaryConfinementTreatmentSpec() => TemplateSpec(
  id: 'petition-for-voluntary-confinement-treatment',
  pages: 3,
  whatYouNeed: const <String>[
    'Court and petitioner',
    'Drug dependent and rehabilitation',
    'Petition date and signatories',
    'Verification / Certification of non-forum shopping',
  ],
  defaults: () => <String, dynamic>{
    'branch': '',
    'spNo': '',
    'executiveDirectorName': 'Undersecretary EDGAR C. GALVANTE',
    'drugDependentName': '',
    'dependentResidence': '',
    'applicationDate': '',
    'examinationDate': '',
    'doctorName': '',
    'rehabCenterName': '',
    'rehabCenterAddress': '',
    'temporaryConfinementFacility': '',
    'petitionMonth': '',
    'petitionDay': '',
    'petitionYear': '',
    'attorneyName': '',
    'representativeName': '',
    'verificationAffiantName': '',
    'verificationLegalAge': '',
    'subscribedDay': '',
    'subscribedMonth': '',
    'subscribedYear': '',
    'verificationCtcNo': '',
    'verificationCtcIssuedOn': '',
    'verificationCtcIssuedAt': '',
  },
  steps: const <TStep>[
    TStep('Court and dependent', <TSection>[
      TSection('Court and petitioner', <TItem>[
        TField('branch', 'RTC Branch'),
        TField('spNo', 'SP No.'),
        TField('executiveDirectorName', 'Executive Director'),
      ]),
      TSection('Drug dependent', <TItem>[
        TField('drugDependentName', 'Name of Drug Dependent'),
        TField(
          'dependentResidence',
          'Dependent Residence',
          type: TFieldType.multiline,
        ),
      ]),
    ]),
    TStep('Application and rehabilitation', <TSection>[
      TSection('Application and examination', <TItem>[
        TField(
          'applicationDate',
          'Application Date',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField(
          'examinationDate',
          'Examination Date',
          type: TFieldType.date,
          dateFormat: TDateFormat.long,
        ),
        TField('doctorName', 'Doctor Name'),
      ]),
      TSection('Rehabilitation', <TItem>[
        TField('rehabCenterName', 'Rehabilitation Center'),
        TField(
          'rehabCenterAddress',
          'Rehabilitation Center Address',
          type: TFieldType.multiline,
        ),
        TField(
          'temporaryConfinementFacility',
          'Temporary Confinement Facility',
        ),
      ]),
    ]),
    TStep('Petition date and signatories', <TSection>[
      TSection('Petition date', <TItem>[
        TField('petitionMonth', 'Petition Month'),
        TField(
          'petitionDay',
          'Petition Day',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
        ),
        TField('petitionYear', 'Petition Year', hint: '20__'),
      ]),
      TSection('Signatories', <TItem>[
        TField('attorneyName', 'Attorney Name'),
        TField('representativeName', 'Representative Name'),
      ]),
    ]),
    TStep('Verification', <TSection>[
      TSection('Verification affiant', <TItem>[
        TField('verificationAffiantName', 'Verification Affiant Name'),
        TField(
          'verificationLegalAge',
          'Verification Legal Age',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 3,
        ),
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
        TField('verificationCtcNo', 'CTC No.'),
        TField('verificationCtcIssuedOn', 'CTC Issued On'),
        TField('verificationCtcIssuedAt', 'CTC Issued At'),
      ]),
    ]),
  ],
  document: _document,
);

List<DocBlock> _document(Values v) => <DocBlock>[
  signature(<Seg>[tb('Annex “D”')]),
  centered(<Seg>[
    tb('Republic of the Philippines National Capital Judicial Region'),
  ]),
  centered(<Seg>[tb('Regional Trial Court Branch '), f(v, 'branch')]),
  spacer,
  para(<Seg>[tb('IN THE MATTER OF VOLUNTARY Confinement for Treatment')]),
  para(<Seg>[tb('DANGEROUS DRUGS BOARD'), t(' Petitioner')]),
  para(<Seg>[t('x - - - - - - - - - - - - - - - - - - - - x')]),
  para(<Seg>[tb('SP No. '), f(v, 'spNo', fallback: '__________')]),
  para(<Seg>[
    tb(
      'For: Voluntary Submission of a Drug Dependent to Confinement, Treatment and '
      'Rehabilitation pursuant to Section 54, Article VIII of R.A. 9165',
    ),
  ]),
  title('PETITION'),
  para(<Seg>[
    t(
      'COME NOW the Petitioner, Dangerous Drugs Board (DDB for brevity) and unto this Honorable '
      'Court most respectfully AVER:',
    ),
  ]),
  heading('NATURE OF THE PETITION'),
  item(<Seg>[
    t(
      '1. This Petition is for the voluntary confinement for treatment and rehabilitation of a '
      'drug dependent pursuant to Section 54, Article VIII of RA 9165, otherwise known as the '
      '“Comprehensive Dangerous Drugs Act of 2002”; and Board Regulation No. 3, Series '
      'of 2007 in relation to Section 19, Rule 141 of the Rules of Court, exempting government '
      'entities from paying fees;',
    ),
  ]),
  heading('THE PETITIONER'),
  item(<Seg>[
    t(
      '2. The Dangerous Drugs Board is a government agency under the Office of the President '
      'created pursuant to Section 79, Article IX of RA 9165, otherwise known as '
      '“Comprehensive Dangerous Drugs Act of 2002”, with office address located at the '
      '3rd Floor, DDB-PDEA Building, NIA Northside Road, National Government Center, East '
      'Triangle, Diliman, Quezon City, represented herein by its Executive Director, ',
    ),
    f(v, 'executiveDirectorName'),
    t(' while '),
    f(
      v,
      'drugDependentName',
      fallback: 'the drug dependent subject of this Petition',
    ),
    t(
      ' is a Filipino, minor, legal age, single/married with residence and postal address at ',
    ),
    f(v, 'dependentResidence'),
    t(';'),
  ]),
  item(<Seg>[
    t(
      '3. That under Section 54 of the Act, all applications for voluntary confinement for '
      'treatment and rehabilitation shall be filed with the Dangerous Drugs Board (DDB) or any '
      'of its duly authorized representatives, who, after determining that the applicant is a '
      'drug dependent, shall bring forth the said application of any person determined to be '
      'drug dependent on dangerous drugs thru a petition of the Board to the Regional Trial '
      'Court of the province or city where the applicant resides;',
    ),
  ]),
  item(<Seg>[
    t('4. That on '),
    f(v, 'applicationDate'),
    t(', DDB received the application of '),
    f(v, 'drugDependentName', fallback: '(Name of Drug Dependent)'),
    t(
      ', copy of which is hereto attached as ANNEX “A” and upon receipt thereof, '
      'issued an Order directing the applicant to undergo drug dependency examination to be '
      'conducted by any DOH accredited physician;',
    ),
  ]),
  item(<Seg>[
    t('5. That on '),
    f(v, 'examinationDate'),
    t(
      ', DDB received the result of the drug dependency examination of subject applicant '
      'conducted by ',
    ),
    f(v, 'doctorName'),
    t(
      ', a DOH accredited physician and a Certification attesting to the fact that ',
    ),
    f(v, 'drugDependentName'),
    t(
      ' is a drug dependent needing immediate confinement for treatment and rehabilitation at the ',
    ),
    f(
      v,
      'rehabCenterName',
      fallback: '(Name of Government Rehabilitation Center)',
    ),
    t(' located at '),
    f(
      v,
      'rehabCenterAddress',
      fallback: '(Address of the Rehabilitation Center)',
    ),
    t(';'),
  ]),
  item(<Seg>[
    t(
      '6. That pending the issuance by the Court of a Commitment Order, said drug dependent has '
      'been placed for temporary confinement of not more than fifteen (15) days at the ',
    ),
    f(v, 'temporaryConfinementFacility'),
    t(
      ' and shall be released therefrom and committed to the designated rehabilitation center '
      'immediately upon receipt of the Commitment Order from the Court hearing the Petition;',
    ),
  ]),
  para(<Seg>[
    t(
      'WHEREFORE, premises considered, it is most respectfully prayed of this Honorable Court '
      '(after notice and hearing) that an Order be issued directing ',
    ),
    f(v, 'drugDependentName', fallback: 'Name of Drug Dependent'),
    t(' to be confined for treatment and rehabilitation at the '),
    f(v, 'rehabCenterName'),
    t('.'),
  ]),
  para(<Seg>[
    t('QUEZON CITY for '),
    f(v, 'petitionMonth'),
    t(' this '),
    f(v, 'petitionDay'),
    t(' day of '),
    f(v, 'petitionYear', fallback: '20__'),
    t('.'),
  ]),
  centered(<Seg>[t('DANGEROUS DRUGS BOARD:')]),
  centered(<Seg>[f(v, 'executiveDirectorName', upper: true, bold: true)]),
  centered(<Seg>[t('Executive Director')]),
  signature(<Seg>[
    t('By:\n______________________\nAtty. '),
    f(v, 'attorneyName'),
  ]),
  centered(<Seg>[ti('Chief, Legal Division')]),
  signature(<Seg>[
    t('By:\n______________________\n'),
    f(v, 'representativeName'),
  ]),
  centered(<Seg>[ti('Duly Authorized Representative')]),
  spacer,
  heading('VERIFICATION / CERTIFICATION OF NON-FORUM SHOPPING'),
  para(<Seg>[
    t('I, '),
    f(v, 'verificationAffiantName'),
    t(', Filipino, '),
    f(v, 'verificationLegalAge', fallback: 'of legal age'),
    t(
      ', the Executive Director / duly authorized representative of the Dangerous Drugs Board, '
      'after having been duly sworn to in accordance to law, hereby depose and state:',
    ),
  ]),
  item(<Seg>[
    t(
      '1. That I am the Petitioner in this Petition for Voluntary Submission of a drug '
      'dependent to confinement, treatment and rehabilitation;',
    ),
  ]),
  item(<Seg>[
    t(
      '2. That I caused the preparation and filing of the foregoing Petition and found that all '
      'the allegations therein are true and correct according to my own knowledge and belief;',
    ),
  ]),
  item(<Seg>[
    t(
      '3. I hereby certify that I have not commenced any action involving the same issue before '
      'any Court, tribunal or quasi-judicial agency and, to the best of my knowledge, no such '
      'action or claim is pending therein. If I hereafter learned that the same or similar '
      'action or claim has been filed or pending therein, I undertake to inform this Honorable '
      'Court of said fact within five (5) days therefrom.',
    ),
  ]),
  signature(<Seg>[t('______________________\nAffiant / Petitioner')]),
  small(<Seg>[
    t('SUBSCRIBED and sworn to before me this '),
    f(v, 'subscribedDay', fallback: '____'),
    t(' day of '),
    f(v, 'subscribedMonth', fallback: '____________'),
    t(', '),
    f(v, 'subscribedYear', fallback: '20__'),
    t(
      ', affiant / Petitioner exhibited to me his/her Community Tax Certificate No. ',
    ),
    f(v, 'verificationCtcNo'),
    t(', issued on '),
    f(v, 'verificationCtcIssuedOn'),
    t(' at '),
    f(v, 'verificationCtcIssuedAt'),
    t('.'),
  ]),
];
