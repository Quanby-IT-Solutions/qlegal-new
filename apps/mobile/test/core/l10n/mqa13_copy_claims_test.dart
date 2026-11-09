import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';

/// MQA-13 copy that promised what the app does not do (iOS walk, 2026-11-09).
void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  test('MQA13-Y step 3 does not promise a schedule on the next step', () {
    // The next step is the review screen; the time comes with the notary's quote.
    expect(l10n.reqModeNextStep, isNot(contains('next step')));
    expect(l10n.reqModeNextStep.toLowerCase(), contains('quote'));
  });

  test('MQA13-AD the camera explainer does not say "nothing else"', () {
    // The same camera permission also scans QR codes (MQA-13 L, `8cb632727`).
    expect(l10n.onbCameraPrePermissionBody, isNot(contains('nothing else')));
    expect(l10n.onbCameraPrePermissionBody, contains('ID'));
  });
}
