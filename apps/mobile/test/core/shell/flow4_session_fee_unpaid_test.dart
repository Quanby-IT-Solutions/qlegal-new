import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';

/// FLOW-4 (PAL-191) AC 4: a notarized document held back because the extra meeting time
/// (or the session fee itself) is unpaid says so, instead of the generic "not permitted".
/// The server's sentences (`meeting-payment-gates.ts`) are matched, never shown.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  test('FLOW4-F01 both payment gates map to their own kind, flat and nested', () {
    for (final String sentence in <String>[
      'Pay the extra meeting time on your session fee before viewing or downloading notarized documents',
      'Complete session fee payment before viewing or downloading notarized documents',
    ]) {
      for (final Object body in <Object>[
        <String, Object?>{'message': sentence},
        <String, Object?>{
          'error': <String, Object?>{'message': sentence},
        },
      ]) {
        expect(
          FailureMapper.fromStatus(403, body: body).kind,
          FailureKind.sessionFeeUnpaid,
          reason: '$body',
        );
      }
    }
  });

  test('FLOW4-F02 any other 403 stays a plain refusal', () {
    expect(
      FailureMapper.fromStatus(
        403,
        body: <String, Object?>{'message': 'Not your appointment'},
      ).kind,
      FailureKind.forbidden,
    );
  });

  test('FLOW4-F03 the words say what to pay', () {
    final FailureCopy copy = FailureCopy.of(
      l10n,
      FailureMapper.of(FailureKind.sessionFeeUnpaid),
    );
    expect(copy.title, l10n.shellErrorSessionFeeTitle);
    expect(copy.body, l10n.shellErrorSessionFeeBody);
  });
}
