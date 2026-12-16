import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// Copy Certification, after web `copy-certification-editor.tsx`.
TemplateSpec copyCertificationSpec() => TemplateSpec(
  id: 'copy-certification',
  whatYouNeed: const <String>[
    'Document and certification',
    'Given on',
    "Notary's details",
  ],
  defaults: () => <String, dynamic>{for (final String k in _keys) k: ''},
  steps: const <TStep>[
    TStep('Document', <TSection>[
      TSection('Certification', <TItem>[
        TField('city', 'City'),
        TField('notaryPublicName', 'Notary Public Name'),
        TField('cityProvince', 'City/Province'),
        TField('documentName', 'Document Name'),
        TField('issuingEntity', 'Issuing Entity / Date Issued'),
        TField(
          'numberOfCopies',
          'Number of Copies',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 3,
        ),
        TField('clientOwnerName', 'Client/Owner Name'),
      ]),
    ]),
    TStep('Given on', <TSection>[
      TSection('Given', <TItem>[
        TField(
          'givenDay',
          'Given Day',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
        ),
        TField('givenMonth', 'Given Month'),
        TField(
          'givenYear',
          'Given Year (20__)',
          type: TFieldType.number,
          digitsOnly: true,
          maxLength: 2,
        ),
        TField('givenPlace', 'Given Place'),
        TField('signatureNotaryPublic', 'Signature Notary Public'),
        TField('printedNameNotaryPublic', 'Printed Name Notary Public'),
      ]),
    ]),
    TStep("Notary's details", <TSection>[
      TSection('Commission', <TItem>[
        TField('notarialCommissionNumber', 'Notarial Commission Number'),
        TField('commissionValidUntil', 'Commission Valid Until'),
        TField('rollOfAttorneysNo', 'Roll of Attorneys No'),
      ]),
      TSection('IBP, PTR and MCLE', <TItem>[
        TField('ibpNo', 'IBP No'),
        TField('ibpDateChapter', 'IBP Date/Chapter'),
        TField('ptrNo', 'PTR No'),
        TField('ptrDateLocation', 'PTR Date/Location'),
        TField('mcleComplianceNo', 'MCLE Compliance No'),
        TField('mcleDate', 'MCLE Date'),
      ]),
    ]),
  ],
  document: _document,
);

const List<String> _keys = <String>[
  'city',
  'notaryPublicName',
  'cityProvince',
  'documentName',
  'issuingEntity',
  'numberOfCopies',
  'clientOwnerName',
  'givenDay',
  'givenMonth',
  'givenYear',
  'givenPlace',
  'signatureNotaryPublic',
  'printedNameNotaryPublic',
  'notarialCommissionNumber',
  'commissionValidUntil',
  'rollOfAttorneysNo',
  'ibpNo',
  'ibpDateChapter',
  'ptrNo',
  'ptrDateLocation',
  'mcleComplianceNo',
  'mcleDate',
];

List<DocBlock> _document(Values v) {
  final int? copies = int.tryParse(sv(v, 'numberOfCopies').trim());
  return <DocBlock>[
    small(<Seg>[t('REPUBLIC OF THE PHILIPPINES)')]),
    small(<Seg>[t('CITY OF '), f(v, 'city'), t(' ) S.S.')]),
    spacer,
    para(<Seg>[tb('COPY CERTIFICATION')]),
    para(<Seg>[
      t('I, '),
      f(v, 'notaryPublicName', fallback: 'NAME OF NOTARY PUBLIC'),
      t(', a Notary Public in the City and Province of '),
      f(v, 'cityProvince', fallback: 'City/Province'),
      t(', do hereby depose and state:'),
    ]),
    item(<Seg>[
      tb('1.  '),
      t('That an original '),
      f(v, 'documentName', fallback: 'Name of Document'),
      t(' issued on '),
      f(v, 'issuingEntity', fallback: 'Date Issued by Issuing Entity'),
      t(' was presented to me on [Date Presented];'),
    ]),
    item(<Seg>[
      tb('2.  '),
      t('That I have caused or supervised the copying of the said document '),
      f(v, 'numberOfCopies', fallback: '[number]'),
      t(copies == 1 ? ' copy;' : ' copies;'),
    ]),
    item(<Seg>[
      tb('3.  '),
      t(
        'That I have compared the copy of said document with the original copy; and',
      ),
    ]),
    item(<Seg>[
      tb('4.  '),
      t(
        'That I certify, after having determined, that the said copy is accurate and '
        'complete compared with the original document copy.',
      ),
    ]),
    para(<Seg>[
      t('This certification is issued upon the request of '),
      f(v, 'clientOwnerName', fallback: 'Client/Owner Name'),
      t(' for all legal purposes.'),
    ]),
    para(<Seg>[
      t('Given this '),
      f(v, 'givenDay', fallback: '___'),
      t(' day of '),
      f(v, 'givenMonth', fallback: '__________'),
      t(', 20'),
      f(v, 'givenYear', fallback: '__'),
      t(' at '),
      f(v, 'givenPlace'),
      t(', Philippines.'),
    ]),
    signature(<Seg>[
      f(v, 'signatureNotaryPublic', fallback: 'Signature of Notary Public'),
    ]),
    signature(<Seg>[
      f(
        v,
        'printedNameNotaryPublic',
        fallback: 'PRINTED NAME OF NOTARY PUBLIC',
      ),
    ]),
    small(<Seg>[
      t('Notary Public for '),
      f(v, 'cityProvince', fallback: 'City/Province'),
    ]),
    small(<Seg>[
      t('Notarial Commission No. '),
      f(v, 'notarialCommissionNumber', fallback: 'Commission Number'),
    ]),
    small(<Seg>[
      t('Until '),
      f(v, 'commissionValidUntil', fallback: 'December 31, 20__'),
    ]),
    small(<Seg>[
      t('Roll of Attorneys No. '),
      f(v, 'rollOfAttorneysNo', fallback: 'Roll Number'),
    ]),
    small(<Seg>[
      t('IBP No. '),
      f(v, 'ibpNo', fallback: 'Lifetime/Annual Number'),
      t(' / '),
      f(v, 'ibpDateChapter', fallback: 'Date/Chapter'),
    ]),
    small(<Seg>[
      t('PTR No. '),
      f(v, 'ptrNo', fallback: 'Number'),
      t(' / '),
      f(v, 'ptrDateLocation', fallback: 'Date/Location'),
    ]),
    small(<Seg>[
      t('MCLE Compliance No. '),
      f(v, 'mcleComplianceNo', fallback: 'Number'),
      t(' / '),
      f(v, 'mcleDate', fallback: 'Date'),
    ]),
  ];
}
