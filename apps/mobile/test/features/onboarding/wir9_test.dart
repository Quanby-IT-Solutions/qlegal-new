import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/onboarding/data/http_progress_source.dart';
import 'package:mobile/features/onboarding/domain/onboarding_step.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter({this.body = '{}', this.status = 200});
  final String body;
  final int status;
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
      body,
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

Dio shellLike(HttpClientAdapter a) {
  final Dio dio = Dio()..httpClientAdapter = a;
  dio.interceptors.add(
    ShellInterceptor(
      policy: const NetworkPolicy(),
      connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      client: dio,
      sleep: (Duration _) async {},
    ),
  );
  return dio;
}

/// WIR-9 — FR-ON-RES-01, FR-ON-RES-02, FR-ON-RES-05.
void main() {
  group('WIR9-T01 — the server\'s stage, read not guessed', () {
    test('each client-side step maps to its stage', () async {
      for (final (String wire, ServerOnboardingStage expected)
          in <(String, ServerOnboardingStage)>[
            ('profile', ServerOnboardingStage.profile),
            ('client_profile', ServerOnboardingStage.clientProfile),
            (
              'identity_verification',
              ServerOnboardingStage.identityVerification,
            ),
            ('review', ServerOnboardingStage.review),
            ('complete', ServerOnboardingStage.complete),
          ]) {
        final ServerOnboardingStage s = await HttpOnboardingProgressSource(
          shellLike(
            _Adapter(body: '{"currentStep":"$wire","isComplete":false}'),
          ),
        ).stage();
        expect(s, expected, reason: wire);
      }
    });

    test('isComplete wins over a lagging step field', () async {
      // A user who has finished should not be resumed at `review` because the step field
      // lagged behind the completion flag.
      final ServerOnboardingStage s = await HttpOnboardingProgressSource(
        shellLike(_Adapter(body: '{"currentStep":"review","isComplete":true}')),
      ).stage();
      expect(s, ServerOnboardingStage.complete);
    });

    test('an ENP-side step refuses rather than guessing', () async {
      // Four of the server's nine steps are ENP-side. A client user should never be at one,
      // and if they are, something is wrong that a guess would hide: `profile` sends
      // someone who finished verification back through ten screens, and `complete` lets an
      // unverified user past. Those are the two worst answers available.
      for (final String enpStep in <String>[
        'professional_profile',
        'certification_course',
        'certificate_upload',
        'commission_details',
      ]) {
        await expectLater(
          HttpOnboardingProgressSource(
            shellLike(_Adapter(body: '{"currentStep":"$enpStep"}')),
          ).stage(),
          throwsA(isA<Object>()),
          reason: enpStep,
        );
      }
    });

    test('an unreadable body refuses too', () async {
      await expectLater(
        HttpOnboardingProgressSource(
          shellLike(_Adapter(body: '"nope"')),
        ).stage(),
        throwsA(isA<Object>()),
      );
    });

    test('isComplete is the convenience ONB-10 uses', () async {
      expect(
        await HttpOnboardingProgressSource(
          shellLike(
            _Adapter(body: '{"currentStep":"complete","isComplete":true}'),
          ),
        ).isComplete(),
        isTrue,
      );
      expect(
        await HttpOnboardingProgressSource(
          shellLike(
            _Adapter(body: '{"currentStep":"profile","isComplete":false}'),
          ),
        ).isComplete(),
        isFalse,
      );
    });
  });

  group('WIR9-T02 — FR-ON-RES-05: recording a step is best-effort', () {
    test(
      'a client-side screen sends its stage, with an empty data payload',
      () async {
        final _Adapter a = _Adapter(body: '{"step":"profile","success":true}');
        final bool sent = await HttpOnboardingProgressSource(
          shellLike(a),
        ).recordStep(OnboardingStep.yourName);
        expect(sent, isTrue);
        expect(a.sent.single.data, <String, Object?>{
          'step': 'profile',
          // Deliberately empty: the step's answers are personal data ONB-11 keeps in the
          // encrypted vault, and this call is about *where the user is*, not what they typed.
          'data': <String, Object?>{},
        });
      },
    );

    test('the three identity screens all report one stage', () async {
      for (final OnboardingStep step in <OnboardingStep>[
        OnboardingStep.identityIntro,
        OnboardingStep.idCapture,
        OnboardingStep.liveness,
      ]) {
        final _Adapter a = _Adapter(
          body: '{"step":"identity_verification","success":true}',
        );
        await HttpOnboardingProgressSource(shellLike(a)).recordStep(step);
        expect(
          (a.sent.single.data as Map<String, Object?>)['step'],
          'identity_verification',
          reason: step.name,
        );
      }
    });

    test('a screen the server does not model sends nothing', () async {
      // Inventing a step for a screen the server's coarser vocabulary does not have would
      // move the user's server-side position backwards.
      final _Adapter a = _Adapter();
      expect(
        await HttpOnboardingProgressSource(
          shellLike(a),
        ).recordStep(OnboardingStep.welcome),
        isFalse,
      );
      expect(a.sent, isEmpty);
    });

    test('a failure is swallowed — the user did complete the step', () async {
      // ONB-11 writes locally first and this follows, so resume keeps working with no
      // network at all. Telling the user their completed step failed would be false.
      expect(
        await HttpOnboardingProgressSource(
          shellLike(_Adapter(status: 500)),
        ).recordStep(OnboardingStep.yourName),
        isFalse,
      );
    });

    test('the routes are the published ones', () {
      expect(
        HttpOnboardingProgressSource.progressEndpoint,
        endsWith('/onboarding/progress'),
      );
      expect(
        HttpOnboardingProgressSource.stepEndpoint,
        endsWith('/onboarding/step'),
      );
    });
  });
}
