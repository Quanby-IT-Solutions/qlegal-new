import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_copy.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/delivery/data/delivery_seams.dart';

/// `425 Too Early` is a wait, and the app says so.
///
/// Reported from an iOS build, pressing Read here on a freshly notarised document: "it
/// says were not sure went wrong. our team can help you from here". Nothing had gone
/// wrong — DocOnChain publishes the seal a short while after the act finishes, and until
/// it does the archive answers `425`. `fromStatus` had no case for it, so it fell through
/// `if (status >= 400) return of(FailureKind.unknown)` and the user was sent to support
/// over a document that was about to appear.
void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  test('a 425 is its own kind, not the catch-all', () {
    final QFailure failure = FailureMapper.fromStatus(425);

    expect(failure.kind, FailureKind.notReady);
    expect(
      failure.kind,
      isNot(FailureKind.unknown),
      reason: 'the sentence for unknown sends the user to support',
    );
  });

  test('and the way out is to try again, not to contact anyone', () {
    final QFailure failure = FailureMapper.fromStatus(425);

    expect(
      failure.recovery,
      FailureRecovery.retry,
      reason: 'nothing has failed, so there is nobody to contact about it',
    );
  });

  test('the words say it is coming, not that it broke', () {
    final FailureCopy copy = FailureCopy.of(l10n, FailureMapper.fromStatus(425));

    expect(copy.body, isNot(contains('not sure what went wrong')));
    expect(copy.body, contains('still being prepared'));
  });

  test('a DioException carrying a 425 maps the same way', () {
    // The shape the signing client used to let through untouched.
    final QFailure failure = FailureMapper.map(
      DioException(
        requestOptions: RequestOptions(path: '/notarized-pdf'),
        response: Response<Object?>(
          requestOptions: RequestOptions(path: '/notarized-pdf'),
          statusCode: 425,
        ),
      ),
    );

    expect(failure.kind, FailureKind.notReady);
  });

  test('the typed exception is the same failure, by any route', () {
    // Caught by name on the delivery screen, mapped by the shell everywhere else — and
    // both have to mean the same thing, or one screen reassures while another alarms.
    const NotarizedPdfNotReady notReady = NotarizedPdfNotReady();

    expect(FailureMapper.map(notReady).kind, FailureKind.notReady);
    expect(
      notReady.supportCode,
      FailureMapper.supportCodes[FailureKind.notReady],
      reason:
          'the const constructor cannot read the map, so this is where the two are '
          'held together',
    );
  });

  test('every other 4xx still lands where it did', () {
    expect(FailureMapper.fromStatus(404).kind, FailureKind.notFound);
    expect(FailureMapper.fromStatus(409).kind, FailureKind.conflict);
    expect(FailureMapper.fromStatus(418).kind, FailureKind.unknown);
  });
}
