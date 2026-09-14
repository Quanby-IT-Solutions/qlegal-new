import 'dart:async';

import 'package:flutter/material.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/auth/otp.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex-adjacent screen — the OTP challenge (AUTH-2, FR-AU-02, FR-AU-03).
///
/// **Proposed design, not an approved one.** `mock_otp.png` "extends the approved
/// language" and awaits DSG-1 Client approval (DES-02), so the layout follows the mock and
/// every string is Developer-authored pending the Copy Deck.
///
/// **The countdown comes from the server, not from SF-22.** `email-mfa.service.ts` sets
/// `resendAvailableAt = expiresAt` — five minutes, five times SF-22's ceiling. Counting
/// down from 60 seconds would enable a button that the server then refuses with `429`,
/// which is worse than showing the truth: the user would tap something that had just told
/// them it was ready. `WN-038`.
class OtpScreen extends StatefulWidget {
  const OtpScreen({
    super.key,
    required this.onSubmit,
    required this.onResend,
    required this.onBack,
    this.email,
    this.challenge,
    this.isAvailable = true,
    this.clock,
  });

  /// Verifies the code. Returns `null` on success, or why it failed.
  ///
  /// A failure is a **value** here, not an exception: mistyping a digit is the ordinary
  /// path through this screen, and routing it to FND-6's error surface would give someone
  /// who fat-fingered a 3 the same treatment as a server outage.
  final Future<MfaFailure?> Function(String code) onSubmit;

  /// Requests a new code, returning the new challenge.
  final Future<MfaChallenge> Function() onResend;

  final VoidCallback onBack;

  /// The address the code went to. Omitted rather than guessed — showing the wrong
  /// address is worse than showing none.
  final String? email;

  final MfaChallenge? challenge;

  /// Whether the MFA transport exists (`R-01`). False draws the honest unavailable state
  /// rather than a code field that can never succeed.
  final bool isAvailable;

  final DateTime Function()? clock;

  @override
  State<OtpScreen> createState() => OtpScreenState();
}

/// Public only so the countdown formatter can be tested directly — the format is
/// `0:42`, copied from the mock, and getting it wrong is a silent cosmetic bug.
class OtpScreenState extends State<OtpScreen> {
  final TextEditingController _code = TextEditingController();
  Timer? _ticker;
  MfaChallenge? _challenge;
  MfaFailure? _failure;
  String? _localError;
  bool _busy = false;
  bool _resending = false;

  DateTime get _now => (widget.clock ?? DateTime.now)();

  @override
  void initState() {
    super.initState();
    _challenge = widget.challenge;
    _code.addListener(_onCodeChanged);
    _startTicker();
  }

  @override
  void didUpdateWidget(covariant OtpScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    final MfaChallenge? oldChallenge = oldWidget.challenge;
    final MfaChallenge? nextChallenge = widget.challenge;
    final bool challengeChanged =
        oldChallenge?.expiresAt != nextChallenge?.expiresAt ||
        oldChallenge?.resendAvailableAt != nextChallenge?.resendAvailableAt;
    if (oldWidget.email == widget.email && !challengeChanged) return;

    // A route host may replace login-code with MFA in the same element position. The
    // challenge owns the digits; carrying the old controller, error, or scroll/focus
    // state into the new challenge both leaks the prior value and displaced the first
    // integrated capture.
    _code.removeListener(_onCodeChanged);
    _code.clear();
    _code.addListener(_onCodeChanged);
    _challenge = nextChallenge;
    _failure = null;
    _localError = null;
    _busy = false;
    _resending = false;
    _startTicker();
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _code.removeListener(_onCodeChanged);
    _code.dispose();
    super.dispose();
  }

  void _startTicker() {
    _ticker?.cancel();
    if (_challenge == null) return;
    // One second, because the mock shows `0:42`. Stopped as soon as the wait is over
    // rather than left running: a timer that outlives its purpose is a wake-up every
    // second for nothing (PERF-08).
    _ticker = Timer.periodic(const Duration(seconds: 1), (Timer _) {
      if (!mounted) return;
      setState(() {});
      if (_resendWait == Duration.zero) {
        _ticker?.cancel();
        _ticker = null;
      }
    });
  }

  Duration get _resendWait => _challenge?.resendWaitFrom(_now) ?? Duration.zero;

  void _onCodeChanged() {
    // Clearing the error as soon as the user edits is the difference between "we are
    // watching you fail" and "have another go" — the message stays until they act, and
    // goes the moment they do.
    if (_failure != null || _localError != null) {
      setState(() {
        _failure = null;
        _localError = null;
      });
    } else {
      setState(() {});
    }
  }

  Future<void> _submit() async {
    final String code = _code.text.trim();
    final AppL10n l10n = context.l10n;

    // Checked here first, so a short code is a hint rather than a round trip that comes
    // back as a failure — and so the server's "OTP must be 6 digits." is unreachable.
    if (!OneTimeCode.isWellFormed(code)) {
      setState(() => _localError = l10n.mfaCodeIncomplete);
      return;
    }

    setState(() => _busy = true);
    final MfaFailure? failure = await widget.onSubmit(code);
    if (!mounted) return;
    setState(() {
      _busy = false;
      _failure = failure?.displayAs;
    });
  }

  Future<void> _resend() async {
    setState(() => _resending = true);
    final MfaChallenge challenge = await widget.onResend();
    if (!mounted) return;
    setState(() {
      _resending = false;
      _challenge = challenge;
      _failure = null;
      _localError = null;
      _code.clear();
    });
    _startTicker();
    // A countdown restarting is a silent change; a screen reader user would have no way
    // to know the tap did anything (SF-30).
    QSemantics.announce(context, context.l10n.mfaResendAnnouncement);
  }

  String? _errorText(AppL10n l10n) {
    if (_localError != null) return _localError;
    return switch (_failure) {
      MfaFailure.wrongCode || MfaFailure.unrecognised => l10n.mfaErrorWrongCode,
      MfaFailure.expired => l10n.mfaErrorExpired,
      MfaFailure.noChallenge => l10n.mfaErrorNoChallenge,
      // Unreachable: the client checks the shape before submitting. Mapped anyway, so a
      // future caller that skips the check still gets a sentence rather than silence.
      MfaFailure.malformed => l10n.mfaCodeIncomplete,
      null => null,
    };
  }

  /// `0:42` — minutes and zero-padded seconds, as the mock draws it.
  static String formatCountdown(Duration remaining) {
    final int total = remaining.inSeconds;
    final int minutes = total ~/ 60;
    final String seconds = (total % 60).toString().padLeft(2, '0');
    return '$minutes:$seconds';
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      // A newly issued challenge is a new form. Resetting the element here prevents the
      // previous code, focus, and scroll offset from being carried into it when a route
      // host updates this screen in place (the login-code → MFA hand-off does exactly
      // that in the reference-pack integration path).
      key: ValueKey<String?>(widget.email),
      flow: 'auth',
      step: 'mfa_otp',
      index: 1,
      count: 1,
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
              Expanded(
                child: widget.isAvailable
                    ? _challengeBody(theme, l10n)
                    : _unavailableBody(l10n),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _challengeBody(ThemeData theme, AppL10n l10n) {
    final String? error = _errorText(l10n);
    final Duration wait = _resendWait;
    final bool canResend = wait == Duration.zero && !_resending && !_busy;

    return QFormLayout(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.xl,
        AppSpacing.xl,
        AppSpacing.xl,
        AppSpacing.xxl,
      ),
      primaryAction: QButton.primary(
        key: const Key('otp-primary'),
        label: l10n.commonContinue,
        onPressed: _busy ? null : _submit,
        isLoading: _busy,
        loadingLabel: l10n.mfaSubmitting,
        disabledReason: _busy ? l10n.mfaSubmitting : null,
        analyticsAction: 'submit_mfa_code',
      ),
      children: <Widget>[
        Text(
          l10n.mfaTitle,
          key: const Key('otp-title'),
          style: theme.textTheme.headlineMedium,
        ),
        const SizedBox(height: AppSpacing.xs),
        Text(
          widget.email == null
              ? l10n.mfaSentToUnknown
              : l10n.mfaSentTo(widget.email!),
          style: theme.textTheme.bodyLarge?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: AppSpacing.xl),

        // The whole code is one control. See QOtpField for why six fields is the wrong
        // shape for every one of this ticket's criteria.
        Center(
          child: QOtpField(
            key: const Key('otp-code-field'),
            controller: _code,
            label: l10n.mfaCodeFieldLabel,
            hasError: error != null,
            enabled: !_busy,
            autofocus: false,
          ),
        ),

        if (error != null) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          _ErrorNotice(message: error),
        ],

        const SizedBox(height: AppSpacing.md),
        _ResendControl(
          label: canResend
              ? l10n.mfaResendNow
              : l10n.mfaResendIn(formatCountdown(wait)),
          onPressed: canResend ? _resend : null,
        ),

        const SizedBox(height: AppSpacing.xl),
        // SF-23's five-minute floor, said on the screen where a senior user is most
        // likely to feel hurried rather than only enforced in code.
        QGuidanceSlot(
          key: const Key('otp-last-content'),
          message: l10n.mfaReassurance,
          tone: QCardTone.tinted,
        ),
      ],
    );
  }

  Widget _unavailableBody(AppL10n l10n) => QFormLayout(
    // No primary action: there is nothing that could succeed. FND-4's support affordance
    // is inherited by every route and is the only useful thing to offer here.
    primaryAction: QButton.primary(
      label: l10n.commonBack,
      onPressed: widget.onBack,
      analyticsAction: 'leave_mfa_unavailable',
    ),
    children: <Widget>[
      Text(
        l10n.mfaUnavailableTitle,
        style: Theme.of(context).textTheme.headlineMedium,
      ),
      const SizedBox(height: AppSpacing.sm),
      Text(
        l10n.mfaUnavailableBody,
        style: Theme.of(context).textTheme.bodyLarge,
      ),
    ],
  );
}

/// The error, with an icon as well as colour (SF-06, DES-27).
class _ErrorNotice extends StatelessWidget {
  const _ErrorNotice({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      liveRegion: true,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(Icons.error_outline, color: theme.colorScheme.error, size: 20),
          const SizedBox(width: AppSpacing.xs),
          Expanded(
            child: Text(
              message,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.error,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// The resend line. A button once it is live, plain text while it is counting.
///
/// Not a disabled button: a disabled control is still a focus stop that announces itself
/// as unavailable every time a screen-reader user passes it, and "Resend in 0:42" read as
/// a dimmed button is a worse experience than the same words read as a sentence.
class _ResendControl extends StatelessWidget {
  const _ResendControl({required this.label, this.onPressed});

  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    if (onPressed == null) {
      return Semantics(
        liveRegion: true,
        child: Text(
          label,
          style: theme.textTheme.bodyMedium?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
      );
    }
    return Align(
      alignment: Alignment.centerLeft,
      child: QTapTarget(
        child: TextButton(
          onPressed: onPressed,
          child: Text(
            label,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.primary,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ),
    );
  }
}
