import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// English identity/fallback catalogue (ids, English title/description).
/// Prefer [legalTemplates] for UI so title/description follow the locale.
const List<TemplateInfo> legalTemplatesEn = <TemplateInfo>[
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

/// Localized catalogue for UI (titles/descriptions from ARB).
List<TemplateInfo> legalTemplates(AppL10n l10n) => <TemplateInfo>[
  for (final TemplateInfo t in legalTemplatesEn)
    TemplateInfo(
      id: t.id,
      title: _title(l10n, t.id) ?? t.title,
      description: _description(l10n, t.id) ?? t.description,
      act: t.act,
    ),
];

/// Lookup by id. Pass [l10n] for localized title/description; omit for English identity.
TemplateInfo? templateInfo(String id, [AppL10n? l10n]) {
  for (final TemplateInfo t in legalTemplatesEn) {
    if (t.id != id) continue;
    if (l10n == null) return t;
    return TemplateInfo(
      id: t.id,
      title: _title(l10n, id) ?? t.title,
      description: _description(l10n, id) ?? t.description,
      act: t.act,
    );
  }
  return null;
}

String? _title(AppL10n l10n, String id) => switch (id) {
  'affidavit-of-loss' => l10n.enpTplCatAffidavitOfLossTitle,
  'affidavit-of-discrepancy' => l10n.enpTplCatAffidavitOfDiscrepancyTitle,
  'sworn-affidavit-name-discrepancy' =>
    l10n.enpTplCatSwornAffidavitNameDiscrepancyTitle,
  'judicial-affidavit' => l10n.enpTplCatJudicialAffidavitTitle,
  'affidavit-of-undertaking' => l10n.enpTplCatAffidavitOfUndertakingTitle,
  'affidavit-of-undertaking-with-minor' =>
    l10n.enpTplCatAffidavitOfUndertakingWithMinorTitle,
  'affidavit-of-undertaking-psa-birth-marriage-certificate' =>
    l10n.enpTplCatAffidavitOfUndertakingPsaBirthMarriageCertificateTitle,
  'omnibus-sworn-statement' => l10n.enpTplCatOmnibusSwornStatementTitle,
  'copy-certification' => l10n.enpTplCatCopyCertificationTitle,
  'copy-request-verification' => l10n.enpTplCatCopyRequestVerificationTitle,
  'verification-and-certification-against-forum-shopping' =>
    l10n.enpTplCatVerificationAndCertificationAgainstForumShoppingTitle,
  'petition-for-voluntary-confinement-treatment' =>
    l10n.enpTplCatPetitionForVoluntaryConfinementTreatmentTitle,
  'gsis-board-of-trustees-petition' =>
    l10n.enpTplCatGsisBoardOfTrusteesPetitionTitle,
  'sworn-statement-assets-liabilities-net-worth' =>
    l10n.enpTplCatSwornStatementAssetsLiabilitiesNetWorthTitle,
  'affidavit-of-desistance' => l10n.enpTplCatAffidavitOfDesistanceTitle,
  'deed-of-absolute-sale' => l10n.enpTplCatDeedOfAbsoluteSaleTitle,
  'deed-of-absolute-sale-land' => l10n.enpTplCatDeedOfAbsoluteSaleLandTitle,
  'deed-of-absolute-sale-motor-vehicle' =>
    l10n.enpTplCatDeedOfAbsoluteSaleMotorVehicleTitle,
  'special-power-of-attorney' => l10n.enpTplCatSpecialPowerOfAttorneyTitle,
  'deed-of-donation' => l10n.enpTplCatDeedOfDonationTitle,
  'contract-of-lease' => l10n.enpTplCatContractOfLeaseTitle,
  'real-estate-mortgage' => l10n.enpTplCatRealEstateMortgageTitle,
  'contract-of-services' => l10n.enpTplCatContractOfServicesTitle,
  _ => null,
};

String? _description(AppL10n l10n, String id) => switch (id) {
  'affidavit-of-loss' => l10n.enpTplCatAffidavitOfLossDesc,
  'affidavit-of-discrepancy' => l10n.enpTplCatAffidavitOfDiscrepancyDesc,
  'sworn-affidavit-name-discrepancy' =>
    l10n.enpTplCatSwornAffidavitNameDiscrepancyDesc,
  'judicial-affidavit' => l10n.enpTplCatJudicialAffidavitDesc,
  'affidavit-of-undertaking' => l10n.enpTplCatAffidavitOfUndertakingDesc,
  'affidavit-of-undertaking-with-minor' =>
    l10n.enpTplCatAffidavitOfUndertakingWithMinorDesc,
  'affidavit-of-undertaking-psa-birth-marriage-certificate' =>
    l10n.enpTplCatAffidavitOfUndertakingPsaBirthMarriageCertificateDesc,
  'omnibus-sworn-statement' => l10n.enpTplCatOmnibusSwornStatementDesc,
  'copy-certification' => l10n.enpTplCatCopyCertificationDesc,
  'copy-request-verification' => l10n.enpTplCatCopyRequestVerificationDesc,
  'verification-and-certification-against-forum-shopping' =>
    l10n.enpTplCatVerificationAndCertificationAgainstForumShoppingDesc,
  'petition-for-voluntary-confinement-treatment' =>
    l10n.enpTplCatPetitionForVoluntaryConfinementTreatmentDesc,
  'gsis-board-of-trustees-petition' =>
    l10n.enpTplCatGsisBoardOfTrusteesPetitionDesc,
  'sworn-statement-assets-liabilities-net-worth' =>
    l10n.enpTplCatSwornStatementAssetsLiabilitiesNetWorthDesc,
  'affidavit-of-desistance' => l10n.enpTplCatAffidavitOfDesistanceDesc,
  'deed-of-absolute-sale' => l10n.enpTplCatDeedOfAbsoluteSaleDesc,
  'deed-of-absolute-sale-land' => l10n.enpTplCatDeedOfAbsoluteSaleLandDesc,
  'deed-of-absolute-sale-motor-vehicle' =>
    l10n.enpTplCatDeedOfAbsoluteSaleMotorVehicleDesc,
  'special-power-of-attorney' => l10n.enpTplCatSpecialPowerOfAttorneyDesc,
  'deed-of-donation' => l10n.enpTplCatDeedOfDonationDesc,
  'contract-of-lease' => l10n.enpTplCatContractOfLeaseDesc,
  'real-estate-mortgage' => l10n.enpTplCatRealEstateMortgageDesc,
  'contract-of-services' => l10n.enpTplCatContractOfServicesDesc,
  _ => null,
};
