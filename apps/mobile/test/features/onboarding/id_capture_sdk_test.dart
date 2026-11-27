import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hyperkyc_flutter/hyperkyc_config.dart';
import 'package:hyperkyc_flutter/hyperkyc_result.dart';

import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/data/http_id_capture.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';

/// The running backend's `start` response, transcribed.
const String startBody =
    '{"transactionId":"53228e40-57d5-4591-8582-8f0a7a870bf7",'
    '"sdkToken":"Bearer eyJhbGciOiJSUzI1NiJ9.body.sig",'
    '"appId":"j8s8w5","workflowId":"onboarding","sdkVersion":"3.2.0"}';

/// The same, from a server holding no provider credentials (local dev).
const String unconfiguredBody =
    '{"transactionId":"t-1","sdkToken":null,"appId":null,'
    '"workflowId":"onboarding","sdkVersion":"3.2.0"}';

class _Server implements HttpClientAdapter {
  _Server(this.startResponse);
  final String startResponse;
  final List<RequestOptions> sent = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    return ResponseBody.fromString(
      options.path.endsWith('/start') ? startResponse : '{"ok":true}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

/// `WN-127` — the KYC SDK, and what each provider verdict means.
void main() {
  late _Server server;
  final List<HyperKycConfig> launched = <HyperKycConfig>[];

  setUp(() => launched.clear());

  HttpIdCaptureSdk sdkThat(HyperKycResult result, {String start = startBody}) {
    server = _Server(start);
    return HttpIdCaptureSdk(
      Dio()..httpClientAdapter = server,
      launch: (HyperKycConfig config) async {
        launched.add(config);
        return result;
      },
    );
  }

  HyperKycResult resultOf(HyperKycStatus status) =>
      HyperKycResult(status: status);

  Future<IdCaptureOutcome> run(HttpIdCaptureSdk sdk) async =>
      sdk.capture(await sdk.startAttempt(IdCaptureSide.front));

  group('WIR10-T01 — the provider is handed what the server minted', () {
    test('the token, workflow and transaction travel unchanged', () async {
      final HttpIdCaptureSdk sdk = sdkThat(
        resultOf(HyperKycStatus.autoApproved),
      );
      await run(sdk);

      expect(launched, hasLength(1));
      expect(
        launched.single.accessToken,
        'Bearer eyJhbGciOiJSUzI1NiJ9.body.sig',
        reason:
            "HyperVerge's own auth API returns the prefix and the backend forwards it "
            'verbatim; trimming here would be the client second-guessing the provider',
      );
      expect(launched.single.workflowId, 'onboarding');
      expect(
        launched.single.transactionId,
        '53228e40-57d5-4591-8582-8f0a7a870bf7',
      );
    });

    test('the outcome is reported to the server in the provider\'s words', () {
      // The server collapses these itself; the client must not interpret them first.
      expect(HyperKycStatus.autoApproved.value, 'auto_approved');
      expect(HyperKycStatus.userCancelled.value, 'user_cancelled');
    });

    test('the callback carries the transaction and the raw status', () async {
      final HttpIdCaptureSdk sdk = sdkThat(
        resultOf(HyperKycStatus.autoDeclined),
      );
      await run(sdk);

      final RequestOptions callback = server.sent.last;
      expect(callback.path, endsWith('/hyperverge/sdk-callback'));
      expect(callback.data, containsPair('status', 'auto_declined'));
      expect(
        callback.data,
        containsPair('transactionId', '53228e40-57d5-4591-8582-8f0a7a870bf7'),
      );
    });
  });

  group('WIR10-T02 — what each verdict means for the user', () {
    test('approved, by machine or by a person, is accepted', () async {
      for (final HyperKycStatus status in <HyperKycStatus>[
        HyperKycStatus.autoApproved,
        HyperKycStatus.manuallyApproved,
      ]) {
        expect(
          await run(sdkThat(resultOf(status))),
          isA<IdCaptureAccepted>(),
          reason: status.name,
        );
      }
    });

    test('declined is a rejection with no invented reason', () async {
      // `R-22`: the callback carries a collapsed status, so the *why* never reaches the
      // client. Guessing "too blurry" for a wrong-document decline sends the user to
      // retake a photo that fails identically.
      for (final HyperKycStatus status in <HyperKycStatus>[
        HyperKycStatus.autoDeclined,
        HyperKycStatus.manuallyDeclined,
      ]) {
        final IdCaptureOutcome outcome = await run(sdkThat(resultOf(status)));
        expect(outcome, isA<IdCaptureRejected>(), reason: status.name);
        expect(
          (outcome as IdCaptureRejected).reason,
          IdRejectionReason.unclear,
        );
      }
    });

    test('cancelling is neither pass nor fail', () async {
      expect(
        await run(sdkThat(resultOf(HyperKycStatus.userCancelled))),
        isA<IdCaptureCancelled>(),
      );
    });

    test('"ongoing" is never an approval', () async {
      // The single most dangerous mapping in this file: an unfinished workflow read as a
      // completed one puts an unverified person through identity verification.
      expect(
        await run(sdkThat(resultOf(HyperKycStatus.ongoing))),
        isA<IdCaptureNeedsReview>(),
      );
      expect(
        await run(sdkThat(resultOf(HyperKycStatus.needsReview))),
        isA<IdCaptureNeedsReview>(),
      );
    });

    test("the provider's own error code survives to be acted on", () async {
      // `WN-129`: the first version dropped errorCode, errorMessage and latestModule, so a
      // failed verification reached the user as "reference QL90" and reached the developer
      // as exactly the same thing. Code-shaped, so it passes the filter `serverCode` exists
      // for and can never carry a provider message naming a person.
      final HttpIdCaptureSdk sdk = sdkThat(
        HyperKycResult(status: HyperKycStatus.error, errorCode: 101),
      );

      await expectLater(
        run(sdk),
        throwsA(
          isA<QFailure>()
              .having((QFailure f) => f.kind, 'kind', FailureKind.unknown)
              .having(
                (QFailure f) => f.serverCode,
                'serverCode',
                'hyperkyc_101',
              ),
        ),
      );
      expect(QFailure.isCodeShaped('hyperkyc_101'), isTrue);
    });

    test('an SDK error is a failure, not a rejected ID', () async {
      // Telling a user their ID was refused when the SDK broke is untrue, and nothing they
      // do can fix it.
      await expectLater(
        run(sdkThat(resultOf(HyperKycStatus.error))),
        throwsA(isA<QFailure>()),
      );
      await expectLater(
        run(sdkThat(HyperKycResult())),
        throwsA(isA<QFailure>()),
        reason: 'a result with no status at all is also not a verdict',
      );
    });
  });

  group('WIR10-T04 — the camera failing is not the server failing', () {
    test('the observed camera code is told apart from any other failure', () async {
      // Observed on a device: `code=107, message="Error setting up camera"`, which reached
      // the user as QL90 — "something went wrong on our side". Wrong twice: it is not our
      // side, and unlike every other `unknown` the person reading it can usually fix it by
      // allowing camera access (`WN-131`).
      QFailure? caught;
      try {
        await run(
          sdkThat(HyperKycResult(status: HyperKycStatus.error, errorCode: 107)),
        );
      } on QFailure catch (failure) {
        caught = failure;
      }

      expect(caught, isNotNull);
      expect(IdCaptureCameraTrouble.matches(caught), isTrue);
    });

    test('an unrelated provider error is still a general failure', () async {
      // The list holds only the code actually observed. Guessing a range would silently
      // reclassify failures nobody has seen as "check your camera permission".
      QFailure? caught;
      try {
        await run(
          sdkThat(HyperKycResult(status: HyperKycStatus.error, errorCode: 104)),
        );
      } on QFailure catch (failure) {
        caught = failure;
      }

      expect(caught, isNotNull);
      expect(IdCaptureCameraTrouble.matches(caught), isFalse);
      expect(IdCaptureCameraTrouble.matches(null), isFalse);
    });
  });

  group('WIR10-T03 — a server with no credentials draws no shutter', () {
    test('availability is assumed until the server says otherwise', () {
      expect(
        sdkThat(resultOf(HyperKycStatus.autoApproved)).isAvailable,
        isTrue,
        reason:
            'the SDK is present now; the shutter is drawn before any attempt',
      );
    });

    test('an unconfigured provider refuses and latches unavailable', () async {
      final HttpIdCaptureSdk sdk = sdkThat(
        resultOf(HyperKycStatus.autoApproved),
        start: unconfiguredBody,
      );

      await expectLater(run(sdk), throwsA(isA<QFailure>()));
      expect(launched, isEmpty, reason: 'nothing to launch the SDK with');
      expect(
        sdk.isAvailable,
        isFalse,
        reason: 'the screen must go back to saying the check cannot open yet',
      );
    });
  });
}
