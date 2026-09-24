import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/generated/app_localizations.dart';
import 'package:mobile/core/shell/failure_copy.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// `WN-275` — a refusal whose remedy is to wait must not read as a typing mistake.
///
/// `GET …/ien-sign-url` answers 400 "Signing is only allowed during an active session"
/// when the notary has not started yet. A 400 with no code maps to `FailureKind.validation`
/// and renders "Please check the details you entered" — asking a user to correct details
/// they never entered, for a situation they cannot correct at all.
void main() {
  test('the coded refusal carries its own words', () async {
    final AppL10n l10n = await AppL10n.delegate.load(const Locale('en'));

    final FailureCopy copy = FailureCopy.of(
      l10n,
      FailureMapper.fromStatus(
        400,
        body:
            '{"message":"Signing is only allowed during an active session",'
            '"code":"signing_session_not_active"}',
      ),
    );

    expect(copy.body, l10n.signingSessionNotActive);
    expect(copy.title, l10n.signingSessionNotActiveTitle);
    expect(
      copy.body,
      isNot(contains('details you entered')),
      reason: 'the user entered nothing; the remedy is to wait',
    );
  });

  test('and an uncoded 400 still falls back to validation', () async {
    final AppL10n l10n = await AppL10n.delegate.load(const Locale('en'));

    // Until the backend change ships, this is what the app receives — so the fallback
    // has to stay correct rather than be replaced.
    final FailureCopy copy = FailureCopy.of(
      l10n,
      FailureMapper.fromStatus(400, body: '{"message":"anything"}'),
    );

    expect(copy.body, isNot(l10n.signingSessionNotActive));
  });
}
