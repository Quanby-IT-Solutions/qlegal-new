import 'dart:async';

import 'package:flutter/material.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/auth/otp.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/auth/presentation/widgets/otp_challenge_content.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex-adjacent screen — the OTP challenge (AUTH-2, FR-AU-02, FR-AU-03).
///
/// **Proposed design, not an approved one.** `mock_otp.png` "extends the approved
/// language" and awaits DSG-1 Client approval (DES-02), so the layout follows the mock and
/// every string is Developer-authored pending the Copy Deck.
///
/// **Both clocks come from the server, and they are different clocks.** The code lives
/// five minutes (`expiresAt`) and a new one may be requested after 60 seconds
/// (`resendAvailableAt`); the first used to equal the second (`WN-038`) and no longer does.
/// The screen shows "Code expires in" counting to `expiresAt` and, separately, "Resend in"
/// counting to `resendAvailableAt`, as the web's `auth-otp-card` does. Counting down from a
/// guess would enable a button the server then refuses with `429`.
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
      if (_resendWait == Duration.zero && _codeLife == Duration.zero) {
        _ticker?.cancel();
        _ticker = null;
      }
    });
  }

  Duration get _codeLife =>
      _challenge?.remainingLifeFrom(_now) ?? Duration.zero;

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
  static String formatCountdown(Duration remaining) =>
      OneTimeCode.formatCountdown(remaining);

  @override
  Widget build(BuildContext context) {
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
          bottom: false,
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppLayout.pageGutter,
                  AppSpacing.xxs,
                  AppLayout.pageGutter,
                  0,
                ),
                child: Row(
                  key: const Key('otp-header'),
                  children: <Widget>[
                    QBackControl(
                      label: l10n.commonBack,
                      onPressed: widget.onBack,
                      showLabel: false,
                    ),
                    // Centred on the page rather than on what is left of it, so the back
                    // control's width is held again on the far side.
                    Expanded(
                      child: Center(
                        child: QBrandLockup(
                          height: AppSizing.brandLockupHeight,
                          semantics: QImageSemantics.informative(l10n.appTitle),
                        ),
                      ),
                    ),
                    const SizedBox(width: AppSizing.minTouchTarget),
                  ],
                ),
              ),
              // **The pill's gutter is the band's, not the form's** (MQA-13). `QFormLayout`
              // reserves the bottom inset under its pinned action (PAL-85), and the band
              // below is that same gutter; taking both left an empty strip under Verify
              // that cut the card and the wrong-code message off. The band still sits
              // under the pill, so the form is handed no bottom inset.
              // **The `MediaQuery` inside the `Scaffold`, not this State's** (2026-11-02).
              // The `Scaffold` strips the keyboard inset from its body because it has
              // already shrunk the body above the keyboard. Rebuilding from this State's
              // `context`, which sits above the `Scaffold`, handed the inset back, so the
              // form lifted Verify by a second keyboard height and squeezed the code
              // boxes to slivers.
              Expanded(
                child: Builder(
                  builder: (BuildContext body) => MediaQuery.removePadding(
                    context: body,
                    removeBottom: true,
                    child: widget.isAvailable
                        ? _challengeBody(l10n)
                        : OtpUnavailableContent(onBack: widget.onBack),
                  ),
                ),
              ),
              // The campaign band is pinned below everything so FND-4's pill floats over
              // artwork rather than over the primary action. See [QTrustFooter].
              // Not while the keyboard is up: on a 375x667 phone the band took 96 points
              // between Verify and the keyboard, room the code and its button need. This
              // State's `context` is above the `Scaffold`, so it still sees the keyboard.
              if (MediaQuery.viewInsetsOf(context).bottom == 0)
                const QTrustFooter(),
            ],
          ),
        ),
      ),
    );
  }

  Widget _challengeBody(AppL10n l10n) {
    final String? error = _errorText(l10n);
    final Duration wait = _resendWait;
    final bool expired = _challenge?.hasExpiredAt(_now) ?? false;
    final bool canResend = wait == Duration.zero && !_resending && !_busy;

    return OtpChallengeContent(
      email: widget.email,
      controller: _code,
      error: error,
      isBusy: _busy,
      // The code's own clock: a countdown while it is alive, a sentence once it is not
      // (a 0:00 timer says nothing about what to do next).
      expiryLabel: expired
          ? l10n.mfaErrorExpired
          : l10n.mfaCodeExpiresIn(formatCountdown(_codeLife)),
      // The resend clock: the wait, then the offer.
      resendLabel: canResend
          ? l10n.mfaResendNow
          : l10n.mfaResendIn(formatCountdown(wait)),
      onSubmit: _submit,
      onResend: canResend ? _resend : null,
    );
  }
}
