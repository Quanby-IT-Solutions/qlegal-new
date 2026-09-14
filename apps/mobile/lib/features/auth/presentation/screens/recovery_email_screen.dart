import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/auth/recovery.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/domain/email_validation.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Reset by email — ask, send, confirm (AUTH-3, FR-AU-07, SF-26).
///
/// **Two states in one screen, not two screens.** The user has already chosen a route;
/// pushing another screen to say "we sent it" adds a back stack they have no reason to
/// walk. The sent state replaces the form in place.
class RecoveryEmailScreen extends StatefulWidget {
  const RecoveryEmailScreen({
    super.key,
    required this.onSend,
    required this.onBack,
    required this.onTryAnotherWay,
    this.initialEmail = '',
  });

  /// Requests the link. Never reports whether the address has an account — see
  /// [ResetEmailOutcome].
  final Future<ResetEmailOutcome> Function(String email) onSend;

  final VoidCallback onBack;

  /// Returns to the three routes. **The forward path that makes the sent state safe**
  /// (SF-26): resend alone would strand a user whose address was simply wrong.
  final VoidCallback onTryAnotherWay;

  final String initialEmail;

  @override
  State<RecoveryEmailScreen> createState() => _RecoveryEmailScreenState();
}

class _RecoveryEmailScreenState extends State<RecoveryEmailScreen> {
  late final TextEditingController _email = TextEditingController(
    text: widget.initialEmail,
  );
  bool _busy = false;
  bool _sent = false;
  String? _error;
  String _sentTo = '';

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final String value = EmailValidator.normalise(_email.text);
    final AppL10n l10n = context.l10n;

    // Checked here so a typo is a hint rather than a link quietly sent nowhere — the
    // server accepts any address and answers the same way, so it will never tell us.
    if (EmailValidator.validate(value) != null) {
      setState(() => _error = l10n.recoveryEmailInvalid);
      return;
    }

    setState(() {
      _busy = true;
      _error = null;
    });
    final ResetEmailOutcome outcome = await widget.onSend(value);
    if (!mounted) return;

    setState(() {
      _busy = false;
      switch (outcome) {
        case ResetEmailOutcome.sent:
          _sent = true;
          _sentTo = value;
        case ResetEmailOutcome.throttled:
          _error = l10n.recoveryErrorThrottled;
        case ResetEmailOutcome.failed:
          _error = l10n.recoveryErrorFailed;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'auth',
      step: _sent ? 'recovery_email_sent' : 'recovery_email',
      index: 2,
      count: 2,
      child: Scaffold(
        body: SafeArea(
          child: Column(
            children: <Widget>[
              Align(
                alignment: Alignment.centerLeft,
                child: Padding(
                  padding: const EdgeInsets.only(left: AppSpacing.sm),
                  child: QBackControl(
                    label: l10n.commonBack,
                    onPressed: widget.onBack,
                  ),
                ),
              ),
              Expanded(child: _sent ? _sentBody(l10n) : _formBody(l10n)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _formBody(AppL10n l10n) {
    final ThemeData theme = Theme.of(context);

    return QFormLayout(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.xl,
        AppSpacing.sm,
        AppSpacing.xl,
        AppSpacing.xl,
      ),
      primaryAction: QButton.primary(
        key: const Key('recovery-email-primary'),
        label: l10n.recoveryEmailAction,
        onPressed: _busy ? null : _send,
        isLoading: _busy,
        loadingLabel: l10n.recoveryEmailSending,
        disabledReason: _busy ? l10n.recoveryEmailSending : null,
        analyticsAction: 'send_recovery_link',
      ),
      children: <Widget>[
        Text(
          key: const Key('recovery-email-title'),
          l10n.recoveryEmailPromptTitle,
          style: theme.textTheme.headlineSmall,
        ),
        const SizedBox(height: AppSpacing.xs),
        Text(l10n.recoveryEmailPromptBody, style: theme.textTheme.bodyLarge),
        const SizedBox(height: AppSpacing.xl),

        QTextField(
          label: l10n.recoveryEmailFieldLabel,
          controller: _email,
          keyboardType: TextInputType.emailAddress,
          textCapitalization: TextCapitalization.none,
          autocorrect: false,
          autofillHints: const <String>[AutofillHints.email],
          errorText: _error,
          enabled: !_busy,
          onChanged: (String _) {
            if (_error != null) setState(() => _error = null);
          },
        ),

        const SizedBox(height: AppSpacing.lg),
        // Said before the user commits, not after. Finding a tablet signed out afterwards
        // reads as something having gone wrong.
        QGuidanceSlot(
          key: const Key('recovery-email-last-content'),
          message: l10n.recoverySignOutWarning,
          tone: QCardTone.tinted,
        ),
      ],
    );
  }

  Widget _sentBody(AppL10n l10n) {
    final ThemeData theme = Theme.of(context);

    return QFormLayout(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.xl,
        AppSpacing.sm,
        AppSpacing.xl,
        AppSpacing.xl,
      ),
      // The primary action out of the sent state is **not** resend. A user whose link is
      // simply late would tap it repeatedly and hit the throttle; the one who needs help
      // is the one whose address was wrong, and only the other routes help them.
      primaryAction: QButton.primary(
        label: l10n.recoverySentOtherWays,
        onPressed: widget.onTryAnotherWay,
        analyticsAction: 'recovery_try_another_way',
      ),
      // Same defect the support chat's send button had: nulling `onPressed` leaves the
      // control disabled with no reason given, which `QButton` asserts against (SF-08) —
      // a red screen on the next build, on the screen someone reaches when they are
      // already locked out. `isLoading` disables it *and* says why.
      secondaryAction: QButton.secondary(
        label: l10n.recoverySentResend,
        isLoading: _busy,
        loadingLabel: l10n.shellLoadingLabel,
        onPressed: () {
          setState(() => _sent = false);
          _send();
        },
        analyticsAction: 'recovery_resend_link',
      ),
      children: <Widget>[
        Text(l10n.recoverySentTitle, style: theme.textTheme.headlineSmall),
        const SizedBox(height: AppSpacing.sm),
        Text(l10n.recoverySentBody(_sentTo), style: theme.textTheme.bodyLarge),
        const SizedBox(height: AppSpacing.lg),
        Text(l10n.recoverySentNotArrived, style: theme.textTheme.titleMedium),
      ],
    );
  }
}
