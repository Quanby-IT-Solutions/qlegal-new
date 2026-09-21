import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'package:mobile/core/auth/otp.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';
import 'package:mobile/shared/widgets/widgets.dart';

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
    required this.onChangeEmail,
    required this.onBack,
    this.onOpenEmailApp,
    this.pollInterval = const Duration(seconds: 5),
    this.clock,
  });

  /// The address the code went to. Shown verbatim (AC 1).
  final String email;

  final EmailVerifier verifier;

  /// AUTH-1 issues the session; ONB-7 is where this leads.
  final VoidCallback onVerified;

  /// Reopens screen 5 with the value editable and prior data intact (AC 4).
  final VoidCallback onChangeEmail;

  final VoidCallback onBack;

  /// Opens the user's mail app. Injected so the intent is assertable without a device.
  final Future<void> Function()? onOpenEmailApp;

  /// How often the app checks for itself (AC 2).
  ///
  /// Five seconds, not one: this runs while the user is in another app, and a poll every
  /// second is a radio wake every second (PERF-08). It stops the moment the screen leaves.
  final Duration pollInterval;

  final DateTime Function()? clock;

  /// Where Annex A puts the sent-state illustration. Reserved until #13 (`WN-025`).
  static const double mascotHeight = 160;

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

  /// Whether this screen has already asked for the code it says it sent.
  ///
  /// **Nothing else sends one.** Sign-up posts to `/auth/sign-up/email` and stops; the only
  /// other caller of `requestCode` is the Resend button on this screen. So a user arriving
  /// here had been sent nothing at all, while the screen said "We sent a verification code
  /// to <address>" and then, one poll later, that the code had expired. The only way
  /// forward was to tap "Send me a new code", which sent the first one.
  ///
  /// Guarded rather than relying on `initState` running once: the server allows five sends
  /// a minute, and a second send would spend one of them and invalidate the code the user
  /// is already reading.
  bool _requestedFirstCode = false;

  DateTime get _now => (widget.clock ?? DateTime.now)();

  @override
  void initState() {
    super.initState();
    _sendFirstCode();
    _refresh();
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

  /// Sends the code this screen already claims to have sent.
  ///
  /// Deliberately not [_resend]: that one announces "A new code is on its way", which is
  /// wrong for the first one and would talk over a screen reader the moment the screen
  /// opens. A failure is left to the existing recovery — Resend is on screen from the
  /// start, so there is no dead end to fall into.
  Future<void> _sendFirstCode() async {
    if (_requestedFirstCode) return;
    _requestedFirstCode = true;
    try {
      final EmailVerificationStatus status = await widget.verifier
          .requestCode();
      if (!mounted) return;
      setState(() {
        _status = status;
        _expired = false;
      });
    } on Object {
      // Left to the screen's existing recovery rather than a banner of its own.
    }
  }

  Future<void> _refresh() async {
    try {
      final EmailVerificationStatus status = await widget.verifier.status();
      if (!mounted) return;
      setState(() {
        _status = status;
        _expired = status.isExpiredAt(_now);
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

  Future<void> _resend() async {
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
        _expired = false;
      });
      QSemantics.announce(context, context.l10n.onbVerifyResendAnnouncement);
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
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Duration wait = _resendWait;
    final bool canResend = wait == Duration.zero && !_busy;

    return QAnalyticsStep(
      flow: 'onboarding',
      step: 'verify_email',
      index: 6,
      count: 10,
      child: Scaffold(
        body: SafeArea(
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  AppSpacing.md,
                  AppSpacing.lg,
                  0,
                ),
                child: QStepProgressBar(
                  currentStep: 6,
                  totalSteps: 10,
                  stepLabel: l10n.onbStepVerifyEmail,
                  showStepLabel: false,
                ),
              ),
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
                child: QFormLayout(
                  primaryAction: QButton.primary(
                    label: l10n.onbVerifySubmitCode,
                    onPressed: _busy ? null : _submit,
                    isLoading: _busy,
                    loadingLabel: l10n.shellLoadingLabel,
                    disabledReason: _busy ? l10n.shellLoadingBody : null,
                    analyticsAction: 'submit_verification_code',
                  ),
                  secondaryAction: QButton.secondary(
                    label: l10n.onbVerifyOpenEmail,
                    onPressed: widget.onOpenEmailApp == null
                        ? null
                        : () => widget.onOpenEmailApp!(),
                    icon: Icons.open_in_new,
                    disabledReason: widget.onOpenEmailApp == null
                        ? l10n.onbVerifyInstruction
                        : null,
                    analyticsAction: 'open_email_app',
                  ),
                  children: <Widget>[
                    Text(
                      l10n.onbVerifyEmailTitle,
                      style: theme.textTheme.headlineSmall,
                    ),
                    const SizedBox(height: AppSpacing.lg),
                    const Center(
                      child: QMascotSlot(
                        pose: QeePose.sent,
                        height: VerifyEmailScreen.mascotHeight,
                        semantics: QImageSemantics.decorative(),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.lg),

                    // AC 1 — the exact address, announced with its sentence so a screen
                    // reader says "We sent a verification code to juan@example.ph"
                    // rather than reading a bare address after a pause.
                    Semantics(
                      container: true,
                      label: '${l10n.onbVerifySentTo} ${widget.email}',
                      excludeSemantics: true,
                      child: Column(
                        children: <Widget>[
                          Text(
                            l10n.onbVerifySentTo,
                            style: theme.textTheme.bodyMedium,
                            textAlign: TextAlign.center,
                          ),
                          Text(
                            widget.email,
                            style: theme.textTheme.titleMedium?.copyWith(
                              color: theme.colorScheme.primary,
                            ),
                            textAlign: TextAlign.center,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),

                    // **The field goes directly under the address, above the guidance**
                    // (`QA-ONB-2` F7). It used to sit after the guidance card, and
                    // `QFormLayout` scrolls its children while pinning the actions beneath
                    // them — so on a handset the title, the mascot, the address block and
                    // the card filled the viewport and the field fell below the fold, with
                    // "Verify my email" pinned directly under the card. The screen read as
                    // having no input at all, on the step the ticket calls the
                    // highest-abandonment one.
                    //
                    // Reordering rather than shrinking the mascot or autofocusing, because
                    // those hold only at one screen height: this order puts the field above
                    // the card at every size and text scale.
                    //
                    // The field keeps one position whether or not the code has expired. If
                    // the expired card kept its place above it, the field would jump the
                    // moment the code lapsed, which is the one instant the user is already
                    // re-reading the screen.
                    QTextField(
                      label: l10n.onbVerifyCodeLabel,
                      hintText: l10n.onbVerifyCodeHint,
                      controller: _code,
                      focusNode: _codeFocus,
                      errorText: _codeError,
                      keyboardType: TextInputType.number,
                      textCapitalization: TextCapitalization.none,
                      autocorrect: false,
                      autofillHints: const <String>[AutofillHints.oneTimeCode],
                      textInputAction: TextInputAction.done,
                      // Digits only, and the length the server generates. A leading zero
                      // is part of the code — `004821` is not `4821` — so it is never
                      // parsed as a number.
                      inputFormatters: <TextInputFormatter>[
                        FilteringTextInputFormatter.digitsOnly,
                        LengthLimitingTextInputFormatter(
                          VerificationCode.length,
                        ),
                      ],
                      onSubmitted: (_) => _submit(),
                    ),
                    const SizedBox(height: AppSpacing.md),

                    // Moved below the field rather than removed. AC 5 lives here: an
                    // expired code offers a new one in one tap and never dead-ends, and
                    // `_ExpiredCode` is a live region so a screen reader hears it arrive
                    // wherever it sits.
                    if (_expired)
                      _ExpiredCode(onSendNew: canResend ? _resend : null)
                    else
                      QGuidanceSlot(
                        message:
                            '${l10n.onbVerifyInstruction}\n\n${l10n.onbVerifySpamReminder}',
                        tone: QCardTone.tinted,
                      ),
                    const SizedBox(height: AppSpacing.lg),

                    Text(
                      l10n.onbVerifyNotReceived,
                      style: theme.textTheme.bodySmall,
                      textAlign: TextAlign.center,
                    ),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: <Widget>[
                        Flexible(
                          child: QButton.tertiary(
                            label: canResend
                                ? l10n.onbVerifyResend
                                : l10n.onbVerifyResendIn(wait.inSeconds),
                            onPressed: canResend ? _resend : null,
                            disabledReason: canResend
                                ? null
                                : l10n.onbVerifyResendIn(wait.inSeconds),
                            analyticsAction: 'resend_verification_code',
                          ),
                        ),
                        Flexible(
                          child: QButton.tertiary(
                            label: l10n.onbVerifyChangeEmail,
                            onPressed: widget.onChangeEmail,
                            analyticsAction: 'change_email_from_verify',
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.lg),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// AC 5 — an expired code offers a new one in one tap, and never dead-ends.
class _ExpiredCode extends StatelessWidget {
  const _ExpiredCode({required this.onSendNew});

  final VoidCallback? onSendNew;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Semantics(
      container: true,
      liveRegion: true,
      explicitChildNodes: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(
              l10n.onbVerifyExpiredTitle,
              style: theme.textTheme.titleMedium,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(l10n.onbVerifyExpiredBody, style: theme.textTheme.bodyMedium),
            const SizedBox(height: AppSpacing.md),
            QButton.primary(
              label: l10n.onbVerifySendNewCode,
              onPressed: onSendNew,
              disabledReason: onSendNew == null ? l10n.shellLoadingBody : null,
              analyticsAction: 'send_new_code_after_expiry',
            ),
          ],
        ),
      ),
    );
  }
}
