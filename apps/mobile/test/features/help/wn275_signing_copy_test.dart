import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/generated/app_localizations.dart';
import 'package:mobile/core/shell/failure.dart';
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

  test(
    '`WN-276` — the presence check is named, not "check your details"',
    () async {
      // The refusal the user actually met. It has a remedy — stand near the notary and
      // complete the check — and the generic copy named none of it.
      final AppL10n l10n = await AppL10n.delegate.load(const Locale('en'));

      final FailureCopy copy = FailureCopy.of(
        l10n,
        FailureMapper.fromStatus(
          400,
          body:
              '{"message":"Complete your in-person presence check near the ENP '
              'before opening the document to sign.",'
              '"code":"ien_sign_presence_required"}',
        ),
      );

      expect(copy.body, l10n.signingPresenceRequired);
      expect(copy.body, isNot(contains('details you entered')));
    },
  );

  test('and a window that has not opened says so', () async {
    final AppL10n l10n = await AppL10n.delegate.load(const Locale('en'));

    final FailureCopy copy = FailureCopy.of(
      l10n,
      FailureMapper.fromStatus(
        400,
        body: '{"code":"ien_sign_schedule_not_open"}',
      ),
    );

    expect(copy.body, l10n.signingScheduleNotOpen);
  });

  test('the server\'s own sentence never travels, only its code', () async {
    // FR-GEN-05. The schedule refusal names an exact time server-side; what reaches the
    // user is the catalogue's sentence, not the provider's.
    final QFailure failure = FailureMapper.fromStatus(
      400,
      body:
          '{"message":"Signing opens at 9:00 AM on 2 October",'
          '"code":"ien_sign_schedule_not_open"}',
    );

    expect(failure.serverCode, 'ien_sign_schedule_not_open');
    final AppL10n l10n = await AppL10n.delegate.load(const Locale('en'));
    expect(FailureCopy.of(l10n, failure).body, isNot(contains('9:00 AM')));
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
