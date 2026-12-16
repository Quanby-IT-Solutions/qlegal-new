import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// Affidavit of Desistance. Keys and wording follow web `affidavit-of-desistance-editor.tsx`.
TemplateSpec affidavitOfDesistanceSpec() => TemplateSpec(
  id: 'affidavit-of-desistance',
  pages: 2,
  whatYouNeed: const <String>[
    'Affiant',
    'Case details',
    'Statements',
    'Signing and oath',
  ],
  defaults: () => <String, dynamic>{
    'cityMunicipality': '',
    'affiantName': '',
    'legalAge': '',
    'citizenship': 'Filipino',
    'address': '',
    'lawViolation': 'Republic Act 10591',
    'offense': 'Attempted Murder',
    'respondentName': '',
    'caseTitle': '',
    'criminalCaseNo': '',
    'courtBranchNo': '',
    'courtLocation': '',
    'desistanceReason': _reason,
    'withdrawalStatement': _withdrawal,
    'dismissalRequest': _dismissal,
    'witnessDay': '',
    'witnessMonthYear': '',
    'witnessCityMunicipality': '',
    'affiantRole': 'Complaining Witness',
    'subscribedDay': '',
    'subscribedMonthYear': '',
    'subscribedCityMunicipality': '',
    'idType': "Driver's License",
    'idNumber': '',
  },
  steps: const <TStep>[
    TStep('Affiant', <TSection>[
      TSection('Affiant', <TItem>[
        TField('cityMunicipality', 'City/Municipality'),
        TField('affiantName', 'Affiant Name'),
        TField(
          'legalAge',
          'Legal Age',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 3,
          hint: 'e.g. 30',
        ),
        TField('citizenship', 'Citizenship', hint: 'Filipino'),
        TField('address', 'Address', type: TFieldType.multiline),
      ]),
    ]),
    TStep('Case', <TSection>[
      TSection('Case details', <TItem>[
        TField('lawViolation', 'Law Violation'),
        TField('offense', 'Offense'),
        TField('respondentName', 'Respondent Name'),
        TField('caseTitle', 'Case Title', type: TFieldType.multiline),
        TField('criminalCaseNo', 'Criminal Case No.'),
        TField('courtBranchNo', 'Court Branch No.'),
        TField('courtLocation', 'Court Location'),
      ]),
    ]),
    TStep('Statements', <TSection>[
      TSection('Statements', <TItem>[
        TField(
          'desistanceReason',
          'Reason for Desistance (Paragraph 2)',
          type: TFieldType.multiline,
        ),
        TField(
          'withdrawalStatement',
          'Withdrawal Statement (Paragraph 4)',
          type: TFieldType.multiline,
        ),
        TField(
          'dismissalRequest',
          'Dismissal Request (Paragraph 5)',
          type: TFieldType.multiline,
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
          hint: 'e.g. 12',
        ),
        TField('witnessMonthYear', 'Witness Month/Year', hint: 'November 2017'),
        TField('witnessCityMunicipality', 'Witness City/Municipality'),
        TField('affiantRole', 'Affiant Role', hint: 'Complaining Witness'),
      ]),
      TSection('Subscribed and sworn', <TItem>[
        TField(
          'subscribedDay',
          'Subscribed Day',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
        ),
        TField(
          'subscribedMonthYear',
          'Subscribed Month/Year',
          hint: 'November 2017',
        ),
        TField('subscribedCityMunicipality', 'Subscribed City/Municipality'),
        TField('idType', 'ID Type', hint: "Driver's License"),
        TField('idNumber', 'ID Number'),
      ]),
    ]),
  ],
  document: _document,
);

const String _reason =
    'That after my sober and soul searching assessment and analysis of the incident, '
    'I realized that at the time I filed my complaint, I have not yet talked to the '
    'accused regarding his actions to me. But because of his repentance and fervent '
    'remorse about what he had done to me and not to mention his good deeds to my '
    'late mother, I am now forgiving accused and just avail of amicable settlement '
    'which we already had made;';
const String _withdrawal =
    'That through this Affidavit, I am informing the assigned Public Prosecutor in '
    'this case that I am withdrawing my complaint.';
const String _dismissal =
    'That I likewise request the Regional Trial Court to dismiss with prejudice the '
    'said criminal case, and I further manifest under oath that I am now desisting '
    'from pursuing or testifying against him in Court or in any other government '
    'entity or agency in connection with any possible criminal case against him.';

List<DocBlock> _document(Values v) {
  return <DocBlock>[
    small(<Seg>[t('REPUBLIC OF THE PHILIPPINES')]),
    small(<Seg>[
      t('CITY/MUNICIPALITY OF '),
      f(v, 'cityMunicipality'),
      t(' ) S.S.'),
    ]),
    spacer,
    title('AFFIDAVIT OF DESISTANCE'),
    para(<Seg>[
      t('I, '),
      f(v, 'affiantName', bold: true, upper: true),
      t(', of legal age, '),
      f(v, 'citizenship', fallback: 'Filipino'),
      t(' and a resident of '),
      f(v, 'address'),
      t(
        ', after having duly sworn to in accordance with law hereby depose and state:',
      ),
    ]),
    item(<Seg>[
      t('1. That I am the complaining witness for violation of '),
      f(v, 'lawViolation'),
      t(' and '),
      f(v, 'offense'),
      t(' against '),
      f(v, 'respondentName'),
      t(' in the case entitled "'),
      f(v, 'caseTitle'),
      t('", with Criminal Case No. '),
      f(v, 'criminalCaseNo'),
      t(', pending before Regional Trial Court, Branch No. '),
      f(v, 'courtBranchNo'),
      t(', '),
      f(v, 'courtLocation'),
      t('.'),
    ]),
    item(<Seg>[t('2. '), f(v, 'desistanceReason')]),
    item(<Seg>[
      t(
        '3. That I was never forced nor intimidated in order to execute this Affidavit '
        'of Desistance;',
      ),
    ]),
    item(<Seg>[t('4. '), f(v, 'withdrawalStatement')]),
    item(<Seg>[t('5. '), f(v, 'dismissalRequest')]),
    spacer,
    para(<Seg>[ti('Further affiant sayeth naught.')]),
    para(<Seg>[
      t('IN WITNESS WHEREOF, I hereby set my hand, this '),
      f(v, 'witnessDay', fallback: '__'),
      t(' day of '),
      f(v, 'witnessMonthYear'),
      t(' at the City/Municipality of '),
      f(v, 'witnessCityMunicipality'),
      t('.'),
    ]),
    signature(<Seg>[
      f(v, 'affiantName', bold: true, upper: true),
      t('\n'),
      f(v, 'affiantRole', fallback: 'Complaining Witness'),
    ]),
    para(<Seg>[
      tb('SUBSCRIBED AND SWORN'),
      t(' to before me this, this '),
      f(v, 'subscribedDay', fallback: '__'),
      t(' day of '),
      f(v, 'subscribedMonthYear'),
      t(', at the City/Municipality of '),
      f(v, 'subscribedCityMunicipality'),
      t('. Affiant executing to me his '),
      f(v, 'idType'),
      t(' bearing number '),
      f(v, 'idNumber'),
      t(' as proof of his identity.'),
    ]),
  ];
}
