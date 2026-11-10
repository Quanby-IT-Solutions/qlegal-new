import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/onboarding/domain/accepted_id.dart';

/// MQA-13 finding AE — the identity intro names the same IDs, in the same order, as the
/// HyperVerge step that follows it (`workflow_onboarding`, `documentsSupported.phl`, read
/// 2026-11-10). If the workflow changes, this test and the list change together.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  test(
    'the intro lists the ten IDs the HyperVerge workflow offers, in its order',
    () {
      expect(
        approvedAcceptedIds(l10n).map((AcceptedId id) => id.label).toList(),
        <String>[
          "Driver's License", // dl
          'Passport', // passport
          'UMID', // umid
          'TIN ID', // taxid
          'PhilSys ID (National ID)', // sys
          'ePhil ID', // ephil
          'PhilHealth ID', // philhealth
          'Postal ID', // postalid
          'SSS ID', // sss
          'NBI Clearance', // nbi
        ],
      );
    },
  );

  test('no entry carries a drawing, so the screen renders the text list', () {
    expect(
      approvedAcceptedIds(l10n).every((AcceptedId id) => id.art.asset == null),
      isTrue,
    );
  });
}
