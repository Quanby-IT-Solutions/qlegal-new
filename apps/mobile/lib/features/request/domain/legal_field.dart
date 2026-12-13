import 'package:mobile/core/l10n/l10n.dart';

/// The fields of law a client says a consultation concern falls under.
///
/// Mirrors `LEGAL_EXPERTISE_FIELDS` in the contracts (`legal-expertise-fields.ts`, Sean
/// `1d7d150fb`), in the same order, because the wire value is the server's vocabulary and
/// the lawyer's profile is picked from the same list: a value spelled differently here
/// would match nobody. Optional on the server; a client may pick none.
enum LegalField {
  // l10n-exempt-start: wire values mirrored from LEGAL_EXPERTISE_FIELDS; labels come from labelOf
  civilFamily('Civil & Family Law'),
  corporateCommercial('Corporate & Commercial Law'),
  criminal('Criminal Law'),
  laborEmployment('Labor & Employment Law'),
  realEstateConstruction('Real Estate & Construction'),
  taxationRegulatory('Taxation & Regulatory Compliance'),
  governmentAdministrative('Government & Administrative Law'),
  immigrationNationality('Immigration & Nationality'),
  intellectualProperty('Intellectual Property & Creative Industries'),
  specialLegalServices('Special Legal Services');

  // l10n-exempt-end

  const LegalField(this.wireName);

  /// Exactly as the contract spells it.
  final String wireName;

  /// Each entry is `z.string().trim().min(1).max(80)` on the server
  /// (`LegalSpecializationsSchema`), which also bounds the two free-text boxes.
  static const int maxLength = 80;

  static LegalField? fromWire(String? value) {
    for (final LegalField field in values) {
      if (field.wireName == value) return field;
    }
    return null;
  }

  String labelOf(AppL10n l10n) => switch (this) {
    civilFamily => l10n.reqLegalFieldCivilFamily,
    corporateCommercial => l10n.reqLegalFieldCorporateCommercial,
    criminal => l10n.reqLegalFieldCriminal,
    laborEmployment => l10n.reqLegalFieldLaborEmployment,
    realEstateConstruction => l10n.reqLegalFieldRealEstateConstruction,
    taxationRegulatory => l10n.reqLegalFieldTaxationRegulatory,
    governmentAdministrative => l10n.reqLegalFieldGovernmentAdministrative,
    immigrationNationality => l10n.reqLegalFieldImmigrationNationality,
    intellectualProperty => l10n.reqLegalFieldIntellectualProperty,
    specialLegalServices => l10n.reqLegalFieldSpecialLegalServices,
  };
}
