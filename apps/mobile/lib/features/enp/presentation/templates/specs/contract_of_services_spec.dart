import 'package:mobile/features/enp/presentation/templates/template_model.dart';

const List<String> _blankKeys = <String>[
  'serviceProviderAddress',
  'serviceProviderRepresentative',
  'serviceProviderRepresentativeSpouseName',
  'clientAddress',
  'clientRepresentative',
  'clientRepresentativeSpouseName',
  'workLocation',
  'scopeOfWork',
  'qualificationPersonnel',
  'monthlyBillingRate',
  'overdayRate',
  'holidayWorkDescription',
  'benefitsDescription',
  'bondAmount',
  'personnelTravel',
  'effectivityDay',
  'effectivityMonthYear',
  'effectivityCity',
  'providerSignatoryName',
  'clientSignatoryName',
  'providerWitnessName',
  'clientWitnessName',
  'notaryCityProvince',
  'ackDay',
  'ackMonthYear',
  'personName',
  'proofOfIdentity',
  'typeOfProofPresented',
];

/// Contract of Services, after web `contract-of-services-editor.tsx`.
TemplateSpec contractOfServicesSpec() => TemplateSpec(
  id: 'contract-of-services',
  pages: 3,
  whatYouNeed: const <String>[
    'Service Provider',
    'Client',
    'Services',
    'Billing & Compensation',
    'Additional Terms',
    'Execution & Signatures',
    'Acknowledgment',
  ],
  defaults: () => <String, dynamic>{
    for (final String k in _blankKeys) k: '',
    'serviceProviderName': 'XCORP',
    'clientName': 'CLIENT',
    'serviceDescription': 'the business',
    'billingDueDays': '15',
    'taxRatePercent': '12',
    'advanceAdminFeePercent': '10',
    'lateInterestPercentPerMonth': '2',
    'overtimeRateMultiplier': '1.5',
  },
  steps: const <TStep>[
    TStep('Parties', <TSection>[
      TSection('Service Provider', <TItem>[
        TField('serviceProviderName', 'Provider Name (XCORP)'),
        TField(
          'serviceProviderAddress',
          'Provider Address',
          type: TFieldType.multiline,
        ),
        TField('serviceProviderRepresentative', 'Provider Representative'),
        TField(
          'serviceProviderRepresentativeSpouseName',
          'Provider Representative Spouse',
        ),
      ]),
      TSection('Client', <TItem>[
        TField('clientName', 'Client Name'),
        TField('clientAddress', 'Client Address', type: TFieldType.multiline),
        TField('clientRepresentative', 'Client Representative'),
        TField(
          'clientRepresentativeSpouseName',
          'Client Representative Spouse',
        ),
      ]),
    ]),
    TStep('Services and billing', <TSection>[
      TSection('Services', <TItem>[
        TField(
          'serviceDescription',
          'Service Description',
          type: TFieldType.multiline,
        ),
        TField(
          'scopeOfWork',
          'Scope of Work (Term 1)',
          type: TFieldType.multiline,
        ),
        TField('workLocation', 'Work Location'),
        TField(
          'qualificationPersonnel',
          'Qualification/Personnel (Term 2)',
          type: TFieldType.multiline,
        ),
      ]),
      TSection('Billing & Compensation', <TItem>[
        TField('monthlyBillingRate', 'Monthly Billing Rate'),
        TField('billingDueDays', 'Billing Due (days)'),
        TField('taxRatePercent', 'Tax Rate (%)'),
        TField('advanceAdminFeePercent', 'Admin Fee (%)'),
        TField('lateInterestPercentPerMonth', 'Late Interest (% per month)'),
        TField('overdayRate', 'Overday Rate'),
      ]),
    ]),
    TStep('Additional Terms', <TSection>[
      TSection('Additional Terms', <TItem>[
        TField('overtimeRateMultiplier', 'Overtime Rate Multiplier'),
        TField(
          'holidayWorkDescription',
          'Holiday Work Description',
          type: TFieldType.multiline,
        ),
        TField(
          'benefitsDescription',
          'Benefits Description',
          type: TFieldType.multiline,
        ),
        TField('bondAmount', 'Bond Amount'),
        TField(
          'personnelTravel',
          'Personnel Travel Details',
          type: TFieldType.multiline,
        ),
      ]),
    ]),
    TStep('Execution and acknowledgment', <TSection>[
      TSection('Execution & Signatures', <TItem>[
        TField('effectivityDay', 'Execution Day'),
        TField('effectivityMonthYear', 'Execution Month/Year'),
        TField('effectivityCity', 'Execution City'),
        TField('providerSignatoryName', 'Provider Signatory'),
        TField('clientSignatoryName', 'Client Signatory'),
        TField('providerWitnessName', 'Provider Witness'),
        TField('clientWitnessName', 'Client Witness'),
      ]),
      TSection('Acknowledgment', <TItem>[
        TField('notaryCityProvince', 'Notary City/Province'),
        TField('ackDay', 'Acknowledgment Day'),
        TField('ackMonthYear', 'Acknowledgment Month/Year'),
        TField('personName', 'Person Name 1'),
        TField('proofOfIdentity', 'Proof of Identity 1'),
        TField('typeOfProofPresented', 'Type of Proof Presented 1'),
      ]),
    ]),
  ],
  document: _document,
);

/// An optional sentence the web preview appends only when the field is filled.
List<Seg> _tail(
  Values v,
  String key, {
  String prefix = ' ',
  String suffix = '',
}) => sv(v, key).trim().isEmpty
    ? const <Seg>[]
    : <Seg>[t(prefix), f(v, key), if (suffix.isNotEmpty) t(suffix)];

List<DocBlock> _document(Values v) {
  Seg provider() => f(v, 'serviceProviderName');
  return <DocBlock>[
    title('CONTRACT OF SERVICES'),
    para(<Seg>[t('KNOW ALL MEN BY THESE PRESENTS:')]),
    para(<Seg>[
      t(
        'This Contract of Services ("Contract") made and executed by and between:',
      ),
    ]),
    para(<Seg>[
      provider(),
      t(
        ', a corporation duly organized and existing under Philippine laws, with business address at ',
      ),
      f(v, 'serviceProviderAddress'),
      t(', represented by its '),
      f(v, 'serviceProviderRepresentative'),
      t(';'),
    ]),
    centered(<Seg>[t('-and-')]),
    para(<Seg>[
      f(v, 'clientName'),
      t(
        ', a corporation organized and existing under Philippine laws with office address at ',
      ),
      f(v, 'clientAddress'),
      t(', represented by its '),
      f(v, 'clientRepresentative'),
      t(' ("CLIENT").'),
    ]),
    small(<Seg>[
      t(
        '(Each of XCORP and the CLIENT shall be referred to as a "Party"; and collectively as the "Parties").',
      ),
    ]),
    para(<Seg>[tb('RECITALS:')]),
    para(<Seg>[
      t('A. '),
      provider(),
      t(
        ' with Certificate of Filing of Amended Articles of Incorporation/Company Registration '
        'No. ____ issued by Securities and Exchange Commission Main Office on _____ is an '
        'independent service provider with substantial capital, equipment, and expertise, '
        'engaged in ',
      ),
      f(v, 'serviceDescription'),
      t(' services; and'),
    ]),
    para(<Seg>[
      t('B. The CLIENT, relying on the representations of '),
      provider(),
      t(
        " and in need of the Services, has accepted XCORP's offer to supply the service "
        'requirements of the CLIENT under the terms and conditions specified hereunder.',
      ),
    ]),
    para(<Seg>[
      t(
        'NOW, THEREFORE, for and in consideration of the foregoing premises and the terms and '
        'conditions hereunder set forth, the parties hereto agree as follows:',
      ),
    ]),
    item(<Seg>[
      t('1. '),
      tb('Scope of Work'),
      t(' — The CLIENT hereby engages '),
      provider(),
      t(
        ' to provide the CLIENT, within ten (10) days from receipt of request or execution of '
        'this Contract, the services identified in Annex "A", as required by the CLIENT in the '
        'areas of clerical, technical, professional, and similar services, including but not '
        'limited to: ',
      ),
      f(v, 'scopeOfWork'),
      t(' (the "Services").'),
    ]),
    item(<Seg>[
      t('2. '),
      tb('Qualification'),
      t(' — '),
      provider(),
      t(
        ' shall assign personnel who possess the necessary skills and qualifications as '
        'required by the CLIENT ("Personnel") for the performance of the Services.',
      ),
      ..._tail(v, 'qualificationPersonnel'),
    ]),
    item(<Seg>[
      t('3. '),
      tb('Place of Work'),
      t(" — The Personnel's regular place of work will be at "),
      f(v, 'workLocation'),
      t(
        '. XCORP Personnel may only be assigned to work at other locations upon the approval of XCORP.',
      ),
    ]),
    item(<Seg>[
      t('4. '),
      tb('Supplies, Tools and Equipment'),
      t(' — '),
      provider(),
      t(
        ' shall provide the necessary standard supplies, tools, equipment, and other facilities '
        'to be used by its Personnel assigned to the CLIENT, which shall be maintained by XCORP '
        'in good working condition for the duration of the Contract.',
      ),
    ]),
    item(<Seg>[
      t('5. '),
      tb('Consideration'),
      t(' — For and in consideration of the Services to be rendered by '),
      provider(),
      t(
        ', the CLIENT shall pay XCORP the billing rates as provided in the "Monthly Billing '
        'Rates" attached as Annex "B" and made an integral part of this Contract. The rates '
        'quoted include government mandatory contribution and Administrative Service Fee of ',
      ),
      f(v, 'advanceAdminFeePercent'),
      t(
        '%. Value Added Tax (VAT). The rates, however, shall be subject to proportionate wage '
        'increase in the minimum wage, wage rates, wage related benefits, mandatory government '
        'contributions, tax rates, other fees and the additional costs incidental to any change '
        'in billing procedures subsequently imposed by CLIENT. The CLIENT shall have a '
        'non-extendible period of 15 days from receipt of any invoice showing any unpaid '
        'charges for billing adjustment, failing which, the billing shall be considered final.',
      ),
    ]),
    item(<Seg>[
      t('6. '),
      tb('Cash Advance/Reimbursement'),
      t(
        ' — Should the Personnel need to travel within or outside Metro Cebu in the '
        'performance of the Services to the CLIENT, XCORP may advance the travel expense '
        'subject to reimbursement by CLIENT, provided that the CLIENT will send a written '
        'request for the required travel at least five (5) days prior to travel. The '
        "Personnel's travel expense in the form of cash advances and/or reimbursement shall be "
        'charged ten percent (10%) interest and must be reimbursed by the CLIENT within sixty '
        '(60) days after the travel.',
      ),
      ..._tail(v, 'personnelTravel'),
    ]),
    item(<Seg>[
      t('7. '),
      tb('Mode of Payment'),
      t(
        ' — All bills shall be paid within fifteen (15) calendar days from receipt '
        'thereof. Bills unpaid after fifteen (15) calendar days shall automatically earn '
        'interest at the monthly rate provided herein as part of the billing. A fraction of a '
        'month shall be considered as one month. Non-payment of bills for two (2) consecutive '
        'months or more shall be a support for XCORP to terminate the Contract.',
      ),
    ]),
    item(<Seg>[
      t('8. '),
      tb('Overtime and Services Rendered on Holidays'),
      t(
        ' — For services rendered over and above the eight (8) hour regular working time '
        'and/or during night shift/rest day/holiday/rest day, XCORP shall charge overtime',
      ),
      ..._tail(v, 'overtimeRateMultiplier', prefix: ' at ', suffix: 'x rate'),
      t(
        ', night differential and holiday pay as the case may be at rates as allowed under '
        'applicable government rules and regulations and other laws of the Republic of the '
        'Philippines. XSERV shall be in charge of monitoring of the service in question by its '
        'Personnel.',
      ),
      ..._tail(v, 'holidayWorkDescription'),
    ]),
    item(<Seg>[
      t('9. '),
      tb('Benefits under Labor Code and Special Laws'),
      t(
        " — Entitlement of the Personnel under labor laws and other special laws, shall be "
        "included in XCORP's billing, which shall be billed to the CLIENT when the employees "
        'concerned become entitled to such benefit as provided for under the law. XCORP shall, '
        'at the end of each billing period, submit to CLIENT an affidavit to the effect that '
        'it has paid all of its Personnel assigned to CLIENT all their compensation and/or '
        'benefits, if any, for such period in accordance with the labor laws.',
      ),
      ..._tail(v, 'benefitsDescription'),
    ]),
    item(<Seg>[
      t('10. '),
      tb('Posting of Bond'),
      t(' — The CLIENT may require '),
      provider(),
      t(' to furnish a bond'),
      ..._tail(v, 'bondAmount', prefix: ' of '),
      t(
        ', renewable every year, on condition that the bond shall answer for the wages due '
        'XCORP Personnel should XCORP fail to pay the same.',
      ),
    ]),
    item(<Seg>[
      t('11. '),
      tb('No Employer-Employee Relationship'),
      t(
        ' — XCORP warrants that it is an independent contractor duly registered with the '
        'Department of Labor and Employment. It is expressly understood that there is NO '
        'EMPLOYER-EMPLOYEE RELATIONSHIP between the CLIENT and the Personnel and that XCORP as '
        'the employer shall be solely responsible for the claims and/or demands of the Personnel.',
      ),
    ]),
    para(<Seg>[
      t(
        'IN WITNESS WHEREOF, the Parties, through their duly authorized representative, have '
        'hereunto set their hands on ',
      ),
      f(v, 'effectivityDay'),
      t(' at the '),
      f(v, 'effectivityCity'),
      t(', Philippines.'),
    ]),
    signature(<Seg>[
      f(v, 'providerSignatoryName'),
      t('\n'),
      provider(),
      t('\nBy:'),
    ]),
    signature(<Seg>[f(v, 'serviceProviderRepresentative')]),
    signature(<Seg>[
      f(v, 'clientSignatoryName'),
      t('\n'),
      f(v, 'clientName'),
      t('\nBy:'),
    ]),
    signature(<Seg>[f(v, 'clientRepresentative')]),
    centered(<Seg>[t('SIGNED IN THE PRESENCE OF:')]),
    signature(<Seg>[f(v, 'providerWitnessName')]),
    signature(<Seg>[f(v, 'clientWitnessName')]),
    centered(<Seg>[tb('ACKNOWLEDGMENT')]),
    para(<Seg>[t('REPUBLIC OF THE PHILIPPINES )')]),
    para(<Seg>[f(v, 'notaryCityProvince'), t(' ) S.S.')]),
    para(<Seg>[
      t('BEFORE ME, a Notary Public for and in '),
      f(v, 'notaryCityProvince'),
      t(', on this '),
      f(v, 'ackDay'),
      t(' day of '),
      f(v, 'ackMonthYear'),
      t(', personally appeared:'),
    ]),
    docTable(<DocRow>[
      <DocCell>[
        cellText('Name', bold: true),
        cellText('Proof of Identity', bold: true),
        cellText('Type of Proof Presented', bold: true),
      ],
      <DocCell>[
        cell(<Seg>[f(v, 'personName')]),
        cell(<Seg>[f(v, 'proofOfIdentity')]),
        cell(<Seg>[f(v, 'typeOfProofPresented')]),
      ],
    ]),
    para(<Seg>[
      t(
        'Known to me and to me known to be the same persons who executed the foregoing '
        'instrument and they acknowledged to me that the same is their free and voluntary act '
        'and deed as well as of the corporations which they represent and that they are duly '
        'authorized to do the same.',
      ),
    ]),
    para(<Seg>[
      t(
        'WITNESS MY HAND AND OFFICIAL SEAL the last day of the day, month and year first above '
        'written.',
      ),
    ]),
  ];
}
