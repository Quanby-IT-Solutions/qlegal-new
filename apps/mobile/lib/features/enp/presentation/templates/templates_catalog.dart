import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// The 23 built-in templates, in the web catalogue's order (web `LEGAL_TEMPLATES`).
const List<TemplateInfo> legalTemplates = <TemplateInfo>[
  TemplateInfo(
    id: 'affidavit-of-loss',
    title: 'Affidavit of Loss',
    description:
        'Used to declare the loss of an important document or item and to report it to the appropriate authority.',
    act: NotarialAct.jurat,
  ),
  TemplateInfo(
    id: 'affidavit-of-discrepancy',
    title: 'Affidavit of Discrepancy',
    description:
        'Declares that two documents with discrepant information pertain to one and the same person.',
    act: NotarialAct.jurat,
  ),
  TemplateInfo(
    id: 'sworn-affidavit-name-discrepancy',
    title: 'Affidavit of Name Discrepancy (Stocks)',
    description:
        'Attests that different name variations in records and stock documents refer to one and the same person.',
    act: NotarialAct.jurat,
  ),
  TemplateInfo(
    id: 'judicial-affidavit',
    title: 'Judicial Affidavit (Affirmation or Oath)',
    description:
        'Judicial affidavit format with witness attestation, lawyer attestation, and oath section for court submission.',
    act: NotarialAct.oathAffirmation,
  ),
  TemplateInfo(
    id: 'affidavit-of-undertaking',
    title: 'Affidavit of Undertaking (LUC Form No. 2)',
    description:
        'Template for land conversion undertaking with dynamic occupant lines and compensation schedule rows.',
    act: NotarialAct.jurat,
  ),
  TemplateInfo(
    id: 'affidavit-of-undertaking-with-minor',
    title: 'Affidavit of Undertaking with Minor',
    description:
        'Affidavit for a companion undertaking responsibility for a minor during travel.',
    act: NotarialAct.jurat,
  ),
  TemplateInfo(
    id: 'affidavit-of-undertaking-psa-birth-marriage-certificate',
    title:
        'Affidavit of Undertaking to Submit PSA Copy of Birth/Marriage Certificate',
    description:
        'Affidavit for bar examinees who need to explain PSA birth or marriage certificate deficiencies and commit to submit corrected documents.',
    act: NotarialAct.jurat,
  ),
  TemplateInfo(
    id: 'omnibus-sworn-statement',
    title: 'Omnibus Sworn Statement',
    description:
        'Procurement omnibus sworn statement template with bidder declarations and authorized signatory section.',
    act: NotarialAct.jurat,
  ),
  TemplateInfo(
    id: 'copy-certification',
    title: 'Copy Certification',
    description:
        'Standard copy certification template for notarial attestation of conformity with an original document.',
    act: NotarialAct.copyCertification,
  ),
  TemplateInfo(
    id: 'copy-request-verification',
    title: 'Copy Request',
    description:
        'Request letter to the Office of the Electronic Notary Administrator for verification of an electronic notarial commission and/or electronic notarization.',
    act: NotarialAct.copyCertification,
  ),
  TemplateInfo(
    id: 'verification-and-certification-against-forum-shopping',
    title: 'Verification and Certification Against Forum Shopping',
    description:
        'Verification and certification for administrative complaints confirming truthfulness and non-forum shopping.',
    act: NotarialAct.jurat,
  ),
  TemplateInfo(
    id: 'petition-for-voluntary-confinement-treatment',
    title: 'Petition for Voluntary Confinement for Treatment',
    description:
        'Annex D petition for voluntary submission of a drug dependent to confinement, treatment, and rehabilitation with verification page.',
    act: NotarialAct.jurat,
  ),
  TemplateInfo(
    id: 'gsis-board-of-trustees-petition',
    title: 'GSIS Board of Trustees Petition',
    description:
        'Petition template for GSIS Board of Trustees review with statement of facts, arguments, prayer, and verification/certification page.',
    act: NotarialAct.jurat,
  ),
  TemplateInfo(
    id: 'sworn-statement-assets-liabilities-net-worth',
    title: 'Sworn Statement of Assets, Liabilities and Net Worth',
    description:
        'Required statement of assets, liabilities, net worth, business interests, and relatives in government service.',
    act: NotarialAct.jurat,
  ),
  TemplateInfo(
    id: 'affidavit-of-desistance',
    title: 'Affidavit of Desistance',
    description:
        'Affidavit for voluntary withdrawal of a criminal complaint and request for dismissal.',
    act: NotarialAct.jurat,
  ),
  TemplateInfo(
    id: 'deed-of-absolute-sale',
    title: 'Deed of Absolute Sale',
    description:
        'Deed for the absolute sale and transfer of land covered by a TCT, with seller and buyer details, technical description, marital consent, and witnesses.',
    act: NotarialAct.acknowledgment,
  ),
  TemplateInfo(
    id: 'deed-of-absolute-sale-land',
    title: 'Deed of Absolute Sale (Contract Affecting Land)',
    description:
        'Deed of absolute sale for a contract affecting land, with seller, buyer and spouse details, technical description, and every party signing the left margin of each page.',
    act: NotarialAct.acknowledgment,
  ),
  TemplateInfo(
    id: 'deed-of-absolute-sale-motor-vehicle',
    title: 'Deed of Absolute Sale of Motor Vehicle',
    description:
        'Deed for the absolute sale and transfer of a motor vehicle with seller and buyer details, vehicle particulars, and witnesses.',
    act: NotarialAct.acknowledgment,
  ),
  TemplateInfo(
    id: 'special-power-of-attorney',
    title: 'Special Power of Attorney',
    description:
        'SPA document granting specific powers to an agent/attorney-in-fact to act on behalf of the principal for designated purposes.',
    act: NotarialAct.acknowledgment,
  ),
  TemplateInfo(
    id: 'deed-of-donation',
    title: 'Deed of Donation',
    description:
        'Deed for the donation of real property with donor and donee information, property details, love and affection consideration, and notarial acknowledgment.',
    act: NotarialAct.acknowledgment,
  ),
  TemplateInfo(
    id: 'contract-of-lease',
    title: 'Contract of Lease',
    description:
        'Lease agreement for residential property with lessor/lessee details, rental terms, conditions, and acknowledgment.',
    act: NotarialAct.acknowledgment,
  ),
  TemplateInfo(
    id: 'real-estate-mortgage',
    title: 'Real Estate Mortgage',
    description:
        'Mortgage agreement template covering mortgagor/mortgagee details, loan terms, collateral property description, and acknowledgment.',
    act: NotarialAct.acknowledgment,
  ),
  TemplateInfo(
    id: 'contract-of-services',
    title: 'Contract of Services',
    description:
        'Service contract template for client-provider engagements with scope, billing terms, compliance clauses, and acknowledgment.',
    act: NotarialAct.acknowledgment,
  ),
];

TemplateInfo? templateInfo(String id) {
  for (final TemplateInfo t in legalTemplates) {
    if (t.id == id) return t;
  }
  return null;
}
