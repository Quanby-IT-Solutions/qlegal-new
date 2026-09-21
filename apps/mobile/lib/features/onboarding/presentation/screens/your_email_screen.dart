import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/domain/email_validation.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A screen 5 — Enter email (FR-ON-05, SF-19).
///
/// Email is the account anchor, so this screen has one job beyond collecting it: **a
/// duplicate address must be a door, not a wall.** AC 3 is explicit — "routed to sign-in
/// with the address pre-filled … never a bare error" — which is why an existing account is
/// modelled as an *outcome* rather than a failure. Putting it on the error surface would
/// make the commonest reason a returning user gets stuck look like something they did
/// wrong.
class YourEmailScreen extends StatefulWidget {
  const YourEmailScreen({
    super.key,
    required this.onSubmit,
    required this.onBack,
    required this.onAdvance,
    required this.onSignInWith,
    this.initialEmail = '',
    this.onChanged,
    this.onUseGoogle,
    this.isGoogleBusy = false,
  });

  /// Submits the address. ONB-5 owns the outcome; the transport is AUTH-1's.
  final Future<EmailSubmission> Function(String email, String password)
  onSubmit;

  final VoidCallback onBack;

  /// A new address was accepted and verification triggered — go to ONB-6.
  final VoidCallback onAdvance;

  /// The address already has an account — go to sign-in, pre-filled.
  final ValueChanged<String> onSignInWith;

  final String initialEmail;
  final void Function(String email)? onChanged;

  /// Signs in with Google instead of typing an address (`WN-093`).
  ///
  /// **Offered here as well as on screen 4** because a user who scrolled past it there has
  /// no other chance to take it, and this is the screen where the cost of not taking it —
  /// typing an address, then waiting for a code — is about to be paid.
  ///
  /// Null when the build has no Google client, and then nothing is drawn.
  final VoidCallback? onUseGoogle;

  /// Whether the Google exchange is in flight.
  final bool isGoogleBusy;

  /// Where Annex A puts Qee with an envelope. Reserved and empty until #13 (`WN-025`).
  static const double mascotHeight = 190;

  @override
  State<YourEmailScreen> createState() => _YourEmailScreenState();
}

class _YourEmailScreenState extends State<YourEmailScreen> {
  late final TextEditingController _email = TextEditingController(
    text: widget.initialEmail,
  );
  final FocusNode _focus = FocusNode();

  late final TextEditingController _password = TextEditingController();
  bool _obscure = true;
  PasswordProblem? _passwordProblem;

  EmailProblem? _problem;
  QFailure? _failure;
  String? _duplicateOf;
  bool _submitted = false;
  bool _busy = false;

  /// Anchors the failure card so it can be scrolled to when it appears.
  ///
  /// `QFormLayout` scrolls its children above a pinned action, and on a phone the card
  /// lands below the fold — the user taps Continue, nothing visibly changes, and the
  /// explanation is off-screen. `QErrorView` is already a live region, so a screen-reader
  /// user hears it; this is the sighted half of the same guarantee (SF-26, SF-30).
  final GlobalKey _failureAnchor = GlobalKey();

  @override
  void initState() {
    super.initState();
    _email.addListener(() => widget.onChanged?.call(_email.text));
  }

  @override
  void dispose() {
    _email.dispose();
    _focus.dispose();
    super.dispose();
  }

  String? get _message {
    if (!_submitted || _problem == null) return null;
    return switch (_problem!) {
      EmailProblem.empty => context.l10n.onbEmailErrorEmpty,
      EmailProblem.incomplete => context.l10n.onbEmailErrorIncomplete,
    };
  }

  Future<void> _submit() async {
    final EmailProblem? problem = EmailValidator.validate(_email.text);
    // **The password is checked here, for the same reason the address is** (`QA-ONB-2`).
    //
    // It was asked for and then never validated: `_submit` posted whatever `_password`
    // held, and `_passwordProblem` — the state `_passwordMessage` reads to build the
    // field's own words — was declared, read, and never assigned. An empty or short
    // password therefore cost a round trip and came back as the shared failure card,
    // "Some details need another look" over a support reference, naming no field. The
    // screen already owns "Please choose a password." and the one that counts the
    // characters; nothing was missing except the call.
    final PasswordProblem? passwordProblem = PasswordValidator.validate(
      _password.text,
    );
    setState(() {
      _submitted = true;
      _problem = problem;
      _passwordProblem = passwordProblem;
      _failure = null;
      _duplicateOf = null;
    });

    if (problem != null) {
      _focus.requestFocus();
      QSemantics.announce(context, _message!);
      return;
    }

    // After the address, because that is the order they are read in — a user told about
    // the second field while the first is still wrong fixes one thing and submits again.
    if (passwordProblem != null) {
      QSemantics.announce(context, _passwordMessage(context.l10n)!);
      return;
    }

    setState(() => _busy = true);
    final EmailSubmission result = await widget.onSubmit(
      EmailValidator.normalise(_email.text),
      _password.text,
    );
    if (!mounted) return;
    setState(() => _busy = false);

    switch (result) {
      case EmailAccepted():
        widget.onAdvance();
      case EmailAlreadyRegistered(:final String email):
        // Not an error state. The screen changes shape to offer the other door.
        setState(() => _duplicateOf = email);
        QSemantics.announce(
          context,
          context.l10n.onbEmailAlreadyRegisteredBody,
        );
      case EmailSubmissionFailed(:final QFailure failure):
        setState(() => _failure = failure);
        _revealFailure();
    }
  }

  /// Brings the failure card into view on the frame after it is built.
  ///
  /// Scheduled rather than called inline: the card does not exist until `setState` has
  /// rebuilt, so its context has no render object to scroll to yet.
  void _revealFailure() {
    WidgetsBinding.instance.addPostFrameCallback((Duration _) {
      final BuildContext? anchor = _failureAnchor.currentContext;
      if (anchor == null || !mounted) return;
      Scrollable.ensureVisible(
        anchor,
        alignment: 0.5,
        duration: const Duration(milliseconds: 200),
        curve: Curves.easeOut,
      );
    });
  }

  /// The password's message, or `null` while there is nothing to say.
  ///
  /// Only after a submission: telling someone their password is too short while they are
  /// still typing it is scolding them for not having finished — the same rule the email
  /// field above already follows.
  String? _passwordMessage(AppL10n l10n) {
    if (!_submitted) return null;
    return switch (_passwordProblem) {
      null => null,
      PasswordProblem.empty => l10n.onbPasswordRequired,
      PasswordProblem.tooShort => l10n.onbPasswordTooShort(
        PasswordValidator.minLength,
      ),
    };
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String? duplicate = _duplicateOf;

    return QAnalyticsStep(
      flow: 'onboarding',
      step: 'your_email',
      index: 5,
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
                  currentStep: 5,
                  totalSteps: 10,
                  stepLabel: l10n.onbStepYourEmail,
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
                    label: l10n.onbContinueAction,
                    onPressed: _busy ? null : _submit,
                    icon: Icons.arrow_forward,
                    isLoading: _busy,
                    loadingLabel: l10n.shellLoadingLabel,
                    disabledReason: _busy ? l10n.shellLoadingBody : null,
                    analyticsAction: 'continue_from_your_email',
                  ),
                  children: <Widget>[
                    Text(
                      l10n.onbYourEmailTitle,
                      style: theme.textTheme.headlineSmall,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      l10n.onbYourEmailIntro,
                      style: theme.textTheme.bodyMedium,
                    ),
                    const SizedBox(height: AppSpacing.lg),
                    const Center(
                      child: QMascotSlot(
                        pose: QeePose.envelope,
                        height: YourEmailScreen.mascotHeight,
                        semantics: QImageSemantics.decorative(),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.lg),

                    // The same shortcut screen 4 offers, offered again where its value is
                    // clearest: this is the screen whose cost — type an address, wait for a
                    // code, type that too — Google removes entirely (`WN-093`).
                    if (widget.onUseGoogle != null) ...<Widget>[
                      // Google's own button, used as supplied — see `GoogleSignInButton`.
                      Center(
                        child: GoogleSignInButton(
                          onPressed: widget.isGoogleBusy
                              ? null
                              : widget.onUseGoogle,
                          isLoading: widget.isGoogleBusy,
                          semanticLabel: l10n.onbUseGoogleAction,
                          loadingLabel: l10n.shellLoadingLabel,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Text(
                        l10n.onbUseGoogleHint,
                        style: theme.textTheme.bodySmall,
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: AppSpacing.lg),
                    ],

                    QTextField(
                      label: l10n.onbEmailLabel,
                      hintText: l10n.onbEmailHint,
                      controller: _email,
                      focusNode: _focus,
                      errorText: _message,
                      keyboardType: TextInputType.emailAddress,
                      // An address is not a sentence: capitalising it and correcting it
                      // are both ways of changing something the user typed correctly.
                      textCapitalization: TextCapitalization.none,
                      autocorrect: false,
                      autofillHints: const <String>[AutofillHints.email],
                      textInputAction: TextInputAction.next,
                      onSubmitted: (_) => _submit(),
                    ),
                    const SizedBox(height: AppSpacing.md),

                    // **The account needs a password, because it is the same account
                    // `apps/web` makes** (`WN-100`). Registering without one produced an
                    // account with no credential, which the web app — offering only
                    // password and Google sign-in — could not let the user into at all.
                    QTextField(
                      label: l10n.onbPasswordLabel,
                      hintText: l10n.onbPasswordHint,
                      controller: _password,
                      obscureText: _obscure,
                      errorText: _passwordMessage(l10n),
                      textInputAction: TextInputAction.done,
                      // A password manager should offer to save this, which is the safe
                      // place for it: FR-AU-08 forbids *the app* keeping a credential, not
                      // the platform's own vault.
                      autofillHints: const <String>[AutofillHints.newPassword],
                      onSubmitted: (_) => _submit(),
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Align(
                      alignment: AlignmentDirectional.centerEnd,
                      child: QButton.tertiary(
                        // SF-19: someone typing a password they cannot see on a phone
                        // keyboard is someone who mistypes it and cannot tell why.
                        label: _obscure
                            ? l10n.onbPasswordShow
                            : l10n.onbPasswordHide,
                        onPressed: () => setState(() => _obscure = !_obscure),
                        analyticsAction: 'toggle_password_visibility',
                      ),
                    ),

                    if (duplicate != null) ...<Widget>[
                      const SizedBox(height: AppSpacing.md),
                      _AlreadyRegistered(
                        email: duplicate,
                        onSignIn: () => widget.onSignInWith(duplicate),
                      ),
                    ],

                    if (_failure != null) ...<Widget>[
                      const SizedBox(height: AppSpacing.md),
                      QErrorView(
                        key: _failureAnchor,
                        failure: _failure!,
                        onRetry: _submit,
                        // SF-26: offline, validation, unauthorized, notFound and conflict
                        // all resolve to an `alternative` recovery, and QErrorView asserts
                        // rather than draw a dead end. Without these two the whole app went
                        // red on a sign-up that could not reach the server.
                        alternativeLabel: context.l10n.commonBack,
                        onAlternative: widget.onBack,
                      ),
                    ],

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

/// The other door (AC 3). Deliberately not an error surface.
class _AlreadyRegistered extends StatelessWidget {
  const _AlreadyRegistered({required this.email, required this.onSignIn});

  final String email;
  final VoidCallback onSignIn;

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
              l10n.onbEmailAlreadyRegisteredTitle,
              style: theme.textTheme.titleMedium,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              l10n.onbEmailAlreadyRegisteredBody,
              style: theme.textTheme.bodyMedium,
            ),
            const SizedBox(height: AppSpacing.md),
            QButton.primary(
              label: l10n.onbEmailSignInInstead,
              onPressed: onSignIn,
              analyticsAction: 'sign_in_after_duplicate_email',
            ),
          ],
        ),
      ),
    );
  }
}
