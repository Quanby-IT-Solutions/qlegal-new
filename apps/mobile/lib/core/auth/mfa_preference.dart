import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/mfa.dart';

part 'mfa_preference.g.dart';

/// Reads and writes the email-MFA preference (FR-AU-03, SET-1).
///
/// **The transport has been shipped and unreachable.** `HttpMfaClient` implements all four
/// routes including `preference` / `setPreference`, and `mfaClientProvider` serves the real
/// client — but nothing in the app called either one: a `grep` for `setPreference` found
/// the interface, the implementation, and two tests. So email MFA could be turned *on*
/// (the server default, or the web app), and a phone was the one place it could never be
/// turned off again. Web has had the switch in Settings → Security all along
/// (`settings-page-content.tsx`).
///
/// **One `status()` read, where web runs two queries.** `settings-page-content.tsx` holds
/// `useEmailMfaStatusQuery` *and* `useEmailMfaPreferenceQuery` and then takes
/// `preference?.enabled ?? status?.enabled ?? false` — but `EmailMfaStatusSchema` already
/// carries `enabled`, and it is the same column. `status` answers both halves of what this
/// screen shows, so asking twice would only add a request that can disagree with itself.
@Riverpod(keepAlive: true)
class MfaPreferenceController extends _$MfaPreferenceController {
  @override
  Future<MfaStatus> build() => ref.read(mfaClientProvider).status();

  /// Turns email MFA on or off.
  ///
  /// Rethrows whatever the transport throws, so the caller can say what happened. The
  /// state is put back the way it was first — a switch left showing the position the
  /// server refused is worse than one that never moved.
  Future<void> setEnabled({required bool enabled}) async {
    final MfaStatus? previous = state.value;

    // Optimistic, because a network round trip is long enough for a switch to feel broken.
    // `mfaVerified` is carried through untouched rather than guessed at: what happens to
    // this session is the server's to say, and [_reread] below is what asks.
    if (previous != null) {
      state = AsyncValue<MfaStatus>.data(
        MfaStatus(
          enabled: enabled,
          mfaVerified: previous.mfaVerified,
          expiresAt: previous.expiresAt,
          resendAvailableAt: previous.resendAvailableAt,
        ),
      );
    }

    try {
      await ref.read(mfaClientProvider).setPreference(enabled: enabled);
    } on Object {
      if (previous != null) state = AsyncValue<MfaStatus>.data(previous);
      rethrow;
    }

    // **Turning it off clears the challenge, and the app has to be told.**
    //
    // `setPreference` writes `mfaRequiredAt: null, mfaVerifiedAt: now` across every one of
    // this user's sessions (`email-mfa.service.ts:287-292`). Mobile raises its challenge
    // from an interceptor rather than from a status read — a `403` sets
    // `mfaChallengeProvider`, and the router redirects to `/login/verify` for as long as it
    // is pending. Nothing would ever lower it again, so a user who turned MFA off would be
    // held at a code screen for a control they had just disabled.
    if (!enabled) ref.read(mfaChallengeProvider).clear();

    await _reread();
  }

  /// Asks the server where this session now stands.
  ///
  /// Not inferred from the write: disabling marks every session verified, enabling leaves
  /// the current one exactly as it was, and reproducing that rule here would be a second
  /// copy of it to keep in step.
  Future<void> _reread() async {
    state = await AsyncValue.guard<MfaStatus>(
      () => ref.read(mfaClientProvider).status(),
    );
  }

  /// Re-reads after a challenge is resolved elsewhere, so the card stops saying a verified
  /// session still needs verifying.
  void refresh() => ref.invalidateSelf();
}
