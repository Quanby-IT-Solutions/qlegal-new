import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/auth/otp.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';
import 'package:mobile/features/onboarding/presentation/widgets/verify_email_content.dart';

/// Annex A screen 6 — Verify email (FR-ON-06, SF-22, SF-23, SF-26).
///
/// **The highest-abandonment step**, and the ticket says so. Everything here is aimed at
/// the moment a non-technical user is standing between their inbox and this app:
///
/// * The **exact address** is shown, so nobody has to remember what they typed.
/// * The app **notices by itself** — it polls, so verifying on a laptop advances the phone
///   without the user knowing they were supposed to come back (AC 2).
/// * **Resend and Change email** are both on screen from the start, not hidden behind a
///   failure. Someone whose mail is slow should not have to fail first to find help.
/// * An expired code **offers a new one in one tap** and never dead-ends (SF-26).
///
/// **This screen verifies by code, not by link** — the backend issues a six-digit OTP and
/// no link exists to send. The divergence from Annex A screen 6 is recorded as `WN-029`;
/// everything the annex draws that survives the change is kept, including the sentence
/// shape, the emphasis on the address and the two recovery links.
class VerifyEmailScreen extends StatefulWidget {
  const VerifyEmailScreen({
    super.key,
    required this.email,
    required this.verifier,
    required this.onVerified,
    required this.onBack,
    this.onChangeEmail,
    this.onVerifyLater,
    this.requestOnEntry = false,
    this.onOpenEmailApp,
    this.pollInterval = const Duration(seconds: 5),
    this.clock,
  });

  /// The address the code went to. Shown verbatim (AC 1).
  final String email;

  final EmailVerifier verifier;

  /// AUTH-1 issues the session; ONB-7 is where this leads.
  final VoidCallback onVerified;

  /// Reopens screen 5 with the value editable and prior data intact (AC 4). Null leaves
  /// the link off: a signed-in user confirming an address from Home has no sign-up form to
  /// go back to (PAL-111).
  final VoidCallback? onChangeEmail;

  /// "Verify later" (PAL-111): leaves the address unconfirmed and carries on to a limited
  /// Home. Null leaves it off, which is right once the user is already inside the app.
  final VoidCallback? onVerifyLater;

  /// Sends a code when the screen opens and none is known to exist (PAL-111).
  ///
  /// A phone sign-up leaves the address unconfirmed **without sending anything**, so
  /// nothing else would. Skipped when the address is already confirmed, and when the server
  /// reports a live code, so reopening the screen does not email a second one. The
  /// `_codeSent` rule from `CON-DEV-10` is untouched: until a code is known, the screen
  /// never says "expired".
  final bool requestOnEntry;

  final VoidCallback onBack;

  /// Opens the user's mail app. Injected so the intent is assertable without a device.
  final Future<void> Function()? onOpenEmailApp;

  /// SUP-1's help centre — the row the reference puts under the recovery actions.

  /// How often the app checks for itself (AC 2).
  ///
  /// Five seconds, not one: this runs while the user is in another app, and a poll every
  /// second is a radio wake every second (PERF-08). It stops the moment the screen leaves.
  final Duration pollInterval;

  final DateTime Function()? clock;

  @override
  State<VerifyEmailScreen> createState() => _VerifyEmailScreenState();
}

class _VerifyEmailScreenState extends State<VerifyEmailScreen> {
  final TextEditingController _code = TextEditingController();
  final FocusNode _codeFocus = FocusNode();

  Timer? _poll;
  Timer? _tick;
  EmailVerificationStatus? _status;
  String? _codeError;
  bool _busy = false;
  bool _expired = false;

  /// Whether a code is known to exist: this screen sent one, or the server reported an
  /// expiry. The server answers "no expiry" both before any code and after one lapses
  /// (`EmailVerificationStatus.expiresAt`), so without this a fresh screen read "That code
  /// has expired" before anything had been sent (CON-DEV-10).
  bool _codeSent = false;

  DateTime get _now => (widget.clock ?? DateTime.now)();

  @override
  void initState() {
    super.initState();
    _start();
    _poll = Timer.periodic(widget.pollInterval, (_) => _refresh());
    // A second timer only for the countdown label, so the poll interval and the
    // once-a-second redraw are not forced to be the same number.
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _poll?.cancel();
    _tick?.cancel();
    _code.dispose();
    _codeFocus.dispose();
    super.dispose();
  }

  Future<void> _start() async {
    await _refresh();
    if (!mounted || !widget.requestOnEntry) return;
    final EmailVerificationStatus? known = _status;
    // Unknown status (the first poll failed) is not a reason to send: the user can still
    // press "Send a new code", and a duplicate email is worse than one more tap.
    if (known == null || known.isVerified || known.expiresAt != null) return;
    await _resend(announce: false);
  }

  Future<void> _refresh() async {
    try {
      final EmailVerificationStatus status = await widget.verifier.status();
      if (!mounted) return;
      setState(() {
        _status = status;
        if (status.expiresAt != null) _codeSent = true;
        _expired = _codeSent && status.isExpiredAt(_now);
      });
      if (status.isVerified) {
        _poll?.cancel();
        widget.onVerified();
      }
    } on Object {
      // A failed poll is not worth telling the user about: the next one is five seconds
      // away, and an error banner that appears and disappears on a timer is noise. The
      // code field is still the way through.
    }
  }

  Future<void> _resend({bool announce = true}) async {
    setState(() {
      _busy = true;
      _codeError = null;
    });
    try {
      final EmailVerificationStatus status = await widget.verifier
          .requestCode();
      if (!mounted) return;
      setState(() {
        _status = status;
        _codeSent = true;
        _expired = false;
      });
      if (announce) {
        QSemantics.announce(context, context.l10n.onbVerifyResendAnnouncement);
      }
    } on Object {
      // Left to the countdown to explain: the commonest cause is asking too soon, and
      // the label already says when it will be allowed.
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submit() async {
    final String value = _code.text.trim();
    if (!VerificationCode.isWellFormed(value)) {
      setState(() => _codeError = context.l10n.onbVerifyCodeMalformed);
      _codeFocus.requestFocus();
      QSemantics.announce(context, _codeError!);
      return;
    }

    setState(() {
      _busy = true;
      _codeError = null;
    });
    bool ok = false;
    try {
      ok = await widget.verifier.submitCode(value);
    } on Object {
      ok = false;
    }
    if (!mounted) return;
    setState(() => _busy = false);

    if (ok) {
      _poll?.cancel();
      widget.onVerified();
      return;
    }
    setState(() => _codeError = context.l10n.onbVerifyCodeWrong);
    _codeFocus.requestFocus();
    QSemantics.announce(context, _codeError!);
  }

  Duration get _resendWait => _status?.resendWaitAt(_now) ?? Duration.zero;

  @override
  Widget build(BuildContext context) {
    final Duration wait = _resendWait;
    final bool canResend = wait == Duration.zero && !_busy;

    return QAnalyticsStep(
      key: const Key('verify-email-screen'),
      flow: 'onboarding',
      step: 'verify_email',
      index: 6,
      count: 10,
      child: Scaffold(
        // No `SafeArea`: the content pads itself clear of the status bar and the campaign
        // band takes the bottom, so FND-4's pill floats over artwork rather than a
        // control. See [QTrustFooter].
        body: VerifyEmailContent(
          data: VerifyEmailContentData(
            email: widget.email,
            codeError: _codeError,
            isExpired: _expired,
            isBusy: _busy,
            resendWait: wait,
          ),
          actions: VerifyEmailActions(
            onBack: widget.onBack,
            onChangeEmail: widget.onChangeEmail,
            onVerifyLater: widget.onVerifyLater,
            onOpenEmailApp: widget.onOpenEmailApp == null
                ? null
                : () => widget.onOpenEmailApp!(),
            onResend: canResend ? _resend : null,
            onSubmit: _submit,
          ),
          controller: _code,
          focusNode: _codeFocus,
        ),
      ),
    );
  }
}
