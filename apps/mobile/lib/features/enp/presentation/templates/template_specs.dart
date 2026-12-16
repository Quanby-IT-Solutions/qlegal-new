import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_desistance_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_discrepancy_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_loss_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_undertaking_psa_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_undertaking_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_undertaking_with_minor_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/contract_of_lease_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/contract_of_services_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/copy_certification_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/copy_request_verification_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/deed_of_absolute_sale_motor_vehicle_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/deed_of_absolute_sale_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/deed_of_donation_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/gsis_board_of_trustees_petition_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/judicial_affidavit_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/omnibus_sworn_statement_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/petition_voluntary_confinement_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/real_estate_mortgage_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/special_power_of_attorney_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/sworn_affidavit_name_discrepancy_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/sworn_statement_assets_liabilities_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/verification_forum_shopping_spec.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// The native step spec of each template id (spec §4.6 C, "TemplateStepSpec"). A template
/// with no entry cannot be filled in on the phone and the detail page says so.
final Map<String, TemplateSpec Function()> _builders =
    <String, TemplateSpec Function()>{
      'affidavit-of-loss': affidavitOfLossSpec,
      'affidavit-of-discrepancy': affidavitOfDiscrepancySpec,
      'sworn-affidavit-name-discrepancy': swornAffidavitNameDiscrepancySpec,
      'judicial-affidavit': judicialAffidavitSpec,
      'affidavit-of-undertaking': affidavitOfUndertakingSpec,
      'affidavit-of-undertaking-with-minor':
          affidavitOfUndertakingWithMinorSpec,
      'affidavit-of-undertaking-psa-birth-marriage-certificate':
          affidavitOfUndertakingPsaBirthMarriageCertificateSpec,
      'omnibus-sworn-statement': omnibusSwornStatementSpec,
      'copy-certification': copyCertificationSpec,
      'copy-request-verification': copyRequestVerificationSpec,
      'verification-and-certification-against-forum-shopping':
          verificationAndCertificationAgainstForumShoppingSpec,
      'petition-for-voluntary-confinement-treatment':
          petitionForVoluntaryConfinementTreatmentSpec,
      'gsis-board-of-trustees-petition': gsisBoardOfTrusteesPetitionSpec,
      'sworn-statement-assets-liabilities-net-worth':
          swornStatementAssetsLiabilitiesNetWorthSpec,
      'affidavit-of-desistance': affidavitOfDesistanceSpec,
      'deed-of-absolute-sale-motor-vehicle': deedOfAbsoluteSaleMotorVehicleSpec,
      'special-power-of-attorney': specialPowerOfAttorneySpec,
      'deed-of-donation': deedOfDonationSpec,
      'contract-of-lease': contractOfLeaseSpec,
      'real-estate-mortgage': realEstateMortgageSpec,
      'contract-of-services': contractOfServicesSpec,
      'deed-of-absolute-sale': deedOfAbsoluteSaleSpec,
      'deed-of-absolute-sale-land': () => deedOfAbsoluteSaleSpec(land: true),
    };

TemplateSpec? templateSpecFor(String id) => _builders[id]?.call();

bool hasNativeSpec(String id) => _builders.containsKey(id);

/// Every template id that fills in on the phone.
Iterable<String> get nativeTemplateIds => _builders.keys;
