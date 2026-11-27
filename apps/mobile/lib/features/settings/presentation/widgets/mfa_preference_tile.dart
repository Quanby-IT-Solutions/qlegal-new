import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/auth/mfa_preference.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_group.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The email-MFA switch (SET-1, FR-AU-03) — web's Settings → Security card.
///
/// **There was nowhere on a phone to turn this off.** The transport was complete and
/// unreachable: `HttpMfaClient.setPreference` shipped, `mfaClientProvider` served the real
/// client, and the only callers were two tests. A user who had MFA on could be challenged
/// at every sign-in with no control anywhere in the app to stop it.
class MfaPreferenceTile extends ConsumerStatefulWidget {
  const MfaPreferenceTile({super.key});

  @override
  ConsumerState<MfaPreferenceTile> createState() => _MfaPreferenceTileState();
}

class _MfaPreferenceTileState extends ConsumerState<MfaPreferenceTile> {
  /// True while a write is in flight.
  ///
  /// **Not merely cosmetic.** `SettingsSwitchRow` takes a non-nullable `onChanged`, so the
  /// switch stays live during the round trip; two quick taps would send two writes whose
  /// order the server decides, and the slower one wins. The guard makes the second a no-op
  /// rather than a race.
  bool _writing = false;

  /// Whether the last change was refused (MQA-9). Said under the switch rather than in a
  /// snackbar: Settings has no Scaffold of its own, so a snackbar raised there is drawn on
  /// the hidden screen underneath and the switch simply flipped back without a word.
  bool _failed = false;

  /// The position the user last asked for, while a write is in flight.
  ///
  /// **The last tap wins** (MQA-13, 11/6 iOS walk). A tap during a write used to return
  /// at once: the switch had already flipped (the controller is optimistic) and the
  /// write and its re-read were still running, so turning it straight back off did
  /// nothing until a second tap. Now the tap is kept, shown, and sent when the write in
  /// flight returns.
  bool? _wanted;

  Future<void> _set({required bool enabled}) async {
    setState(() => _wanted = enabled);
    if (_writing) return;
    final AppL10n l10n = context.l10n;
    setState(() {
      _writing = true;
      _failed = false;
    });
    try {
      bool? sent;
      while (mounted && _wanted != null && _wanted != sent) {
        final bool next = _wanted!;
        await ref
            .read(mfaPreferenceControllerProvider.notifier)
            .setEnabled(enabled: next);
        sent = next;
      }
      if (!mounted || sent == null) return;
      _say(sent ? l10n.setMfaTurnedOn : l10n.setMfaTurnedOff);
    } on Object {
      // The controller has already put the switch back where the server still holds it;
      // this only explains why it moved.
      if (mounted) setState(() => _failed = true);
    } finally {
      if (mounted) {
        setState(() {
          _writing = false;
          _wanted = null;
        });
      }
    }
  }

  void _say(String message) {
    ScaffoldMessenger.maybeOf(
      context,
    )?.showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final AsyncValue<MfaStatus> state = ref.watch(
      mfaPreferenceControllerProvider,
    );

    // **No switch until its position is known.** A control drawn at a guessed value is one
    // whose first tap does something the user did not ask for — and the safe-looking guess
    // (off) is the one that invites someone to "enable" protection they already have.
    final MfaStatus? status = state.value;
    if (status == null) {
      return _Notice(
        key: const Key('settings-row-mfa-unavailable'),
        message: state.hasError ? l10n.setMfaUnavailable : l10n.setMfaChecking,
        onRetry: state.hasError
            ? () => ref.invalidate(mfaPreferenceControllerProvider)
            : null,
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        SettingsSwitchRow(
          key: const Key('settings-row-mfa'),
          icon: QIcons.privacy,
          title: l10n.setMfaTitle,
          subtitle: status.enabled ? l10n.setMfaOn : l10n.setMfaOff,
          value: _wanted ?? status.enabled,
          // **A switch, so deliberately `unawaited`.** A guard that refuses the second
          // activation would leave someone who turned this on unable to turn it off
          // until the write returned — the same reasoning as the request flow's
          // recording checkbox. A tap during a write is kept and sent next ([_wanted]).
          onChanged: (bool next) => unawaited(_set(enabled: next)),
        ),
        // Where this sign-in stands, which is a different fact from whether the setting is
        // on. Web draws it as a badge beside the switch; the same sentence reads better in
        // a settings list than a badge would.
        if (_failed)
          Padding(
            padding: const EdgeInsets.only(
              left: AppSpacing.md,
              right: AppSpacing.md,
              bottom: AppSpacing.sm,
            ),
            child: Text(
              key: const Key('settings-row-mfa-failed'),
              l10n.setMfaChangeFailed,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.error,
              ),
            ),
          ),
        if (status.enabled)
          Padding(
            padding: const EdgeInsets.only(
              left: AppSpacing.md,
              right: AppSpacing.md,
              bottom: AppSpacing.sm,
            ),
            child: Text(
              key: const Key('settings-row-mfa-session'),
              status.mfaVerified
                  ? l10n.setMfaVerifiedNow
                  : l10n.setMfaVerifyNeeded,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
      ],
    );
  }
}

/// The row's stand-in while the setting is unknown.
///
/// **Neither of web's two extra buttons is here.** "Send verification code" and "Open MFA
/// page" exist there because the browser reaches `/mfa` by navigation; mobile raises its
/// challenge from `MfaChallengeInterceptor` — a `403` on any request sets
/// `mfaChallengeProvider` and the router sends the user to `/login/verify`, which requests
/// its own code on arrival. A button here would duplicate a path the app already takes by
/// itself, and the status line says so instead.
class _Notice extends StatelessWidget {
  const _Notice({super.key, required this.message, this.onRetry});

  final String message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Padding(
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Row(
        children: <Widget>[
          SettingsRowIcon(QIcons.privacy),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(l10n.setMfaTitle, style: theme.textTheme.titleMedium),
                const SizedBox(height: AppSpacing.xxs),
                Text(
                  message,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          if (onRetry case final VoidCallback retry?) ...<Widget>[
            const SizedBox(width: AppSpacing.sm),
            QButton.tertiary(
              key: const Key('settings-row-mfa-retry'),
              label: l10n.shellRetryAction,
              onPressed: retry,
              analyticsAction: 'settings_mfa_retry',
            ),
          ],
        ],
      ),
    );
  }
}
