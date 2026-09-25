import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';

import 'package:flutter/widgets.dart';

import 'package:mobile/core/l10n/generated/app_localizations.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_copy.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// `WN-232` — "your account doesn't have access" over a refusal with a remedy.
///
/// The post-session view of a notarized document is gated: the server refuses until a
/// certified true copy is approved (and, for online CTC, paid). Its 403 carries a stable
/// code beside the sentence. Two things had to hold for that code to reach the screen, and
/// neither did: the gate sent no code, and the PDF fetch uses `ResponseType.bytes`, so the
/// error body arrived as bytes the mapper read as "no code".
void main() {
  group('the refusal code survives the byte-typed request', () {
    test('a JSON error body that arrived as bytes still yields its code', () {
      final List<int> body = utf8.encode(
        '{"message":"View and download are available after your notary approves '
        'your certified true copy request","statusCode":403,'
        '"code":"certified_true_copy_required"}',
      );
      final QFailure failure = FailureMapper.fromStatus(403, body: body);
      expect(failure.kind, FailureKind.forbidden);
      expect(failure.serverCode, 'certified_true_copy_required');
    });

    test('a string body works too, and a non-JSON one is just codeless', () {
      expect(
        FailureMapper.fromStatus(
          403,
          body: '{"code":"session_fee_payment_required"}',
        ).serverCode,
        'session_fee_payment_required',
      );
      expect(
        FailureMapper.fromStatus(
          403,
          body: utf8.encode('<html>nope</html>'),
        ).serverCode,
        isNull,
      );
      expect(
        FailureMapper.fromStatus(403, body: 'plain words').serverCode,
        isNull,
      );
    });

    test('an oversized body is not decoded', () {
      // The bound is the guard against decoding an arbitrary payload on the error path.
      final List<int> huge = utf8.encode(
        '{"code":"certified_true_copy_required","pad":"${'x' * 5000}"}',
      );
      expect(FailureMapper.fromStatus(403, body: huge).serverCode, isNull);
    });

    test('the sentence itself still never travels', () {
      // FR-GEN-05: the prose stays out; only the code-shaped value crosses.
      final QFailure failure = FailureMapper.fromStatus(
        403,
        body: utf8.encode(
          '{"message":"a sentence naming someone","code":"x y z"}',
        ),
      );
      expect(failure.serverCode, isNull, reason: 'spaces are not code-shaped');
    });
  });

  group('the refusal card reads like every other one', () {
    /// The code-specific branch builds its own `FailureCopy`, so it can silently drift
    /// from the kind-driven one beside it. It did: the reference token went out raw,
    /// where every other failure renders it through `shellSupportCode`. Latent only
    /// because the two screens that surface these codes take `body` and nothing else —
    /// which is exactly how it would have reached the first screen that draws the card.
    test('a coded refusal formats its reference like an uncoded one', () async {
      final AppL10n l10n = await AppL10n.delegate.load(const Locale('en'));

      final FailureCopy coded = FailureCopy.of(
        l10n,
        FailureMapper.of(
          FailureKind.forbidden,
          serverCode: 'certified_true_copy_required',
        ),
      );
      final FailureCopy uncoded = FailureCopy.of(
        l10n,
        FailureMapper.of(FailureKind.forbidden),
      );

      // The remedy still outranks the generic sentence — that is `WN-232` itself.
      expect(coded.body, isNot(uncoded.body));
      expect(coded.body, l10n.vidDocCtcRequired);

      // …but the reference beneath it is rendered the same way for both.
      expect(coded.supportCode, uncoded.supportCode);
      expect(coded.supportCode, l10n.shellSupportCode('QL31'));
      expect(coded.supportCode, isNot('QL31'));
    });
  });
}
