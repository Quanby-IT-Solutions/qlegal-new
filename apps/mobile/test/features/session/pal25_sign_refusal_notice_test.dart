import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';

/// `PAL-25`, found on an Android emulator 2026-09-23: after closing the signing sheet
/// without signing, the server kept both signature rows `pending`, refused mark-signed,
/// and the phone said "You've signed, but we couldn't tell your notary". A refusal after
/// a plain close means no signature was found, and the copy must say so.
void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  test(
    'after a plain close, a refusal says the signature was not recorded',
    () {
      final String notice = signingRefusalNotice(
        l10n,
        providerConfirmed: false,
      );
      expect(notice, l10n.vidSignNotRecorded);
      expect(
        notice.toLowerCase(),
        isNot(contains("you've signed")),
        reason: 'a closed sheet is not a signature',
      );
    },
  );

  test('after the provider confirmed signing, it is a telling failure', () {
    expect(
      signingRefusalNotice(l10n, providerConfirmed: true),
      l10n.vidSignMarkFailed,
    );
  });
}
