import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/domain/email_validation.dart';
import 'package:mobile/features/onboarding/domain/password_policy.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/shared/widgets/widgets.dart';

part 'your_email_screen_support.dart';

/// Annex A screen 5 — Enter email (FR-ON-05, SF-19).
///
/// **Every rule the account system enforces is drawn, live** (MQA-1 F3). The card lists
/// the five requirements of [PasswordPolicy] — length, a number, a symbol, a capital and a
/// small letter — beside the confirmation match, and Continue refuses until all are met.
/// The card used to show length alone ("eight", from an older web schema), so a user could
/// satisfy it and be refused by the server under a generic message. The policy is the
/// server's (`packages/auth/src/password-policy.ts`), which `apps/web` registration uses
/// too, so the two clients accept the same passwords for the same account.
///
/// **The password is typed twice.** The reference adds a confirm field and it earns its
/// place: this screen never shows the password back, so a typo is not a mistake the user
/// can see — it is one they discover at the sign-in screen with no way back in.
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

  @override
  State<YourEmailScreen> createState() => _YourEmailScreenState();
}

class _YourEmailScreenState extends State<YourEmailScreen> {
  late final TextEditingController _email = TextEditingController(
    text: widget.initialEmail,
  );
  final FocusNode _focus = FocusNode();

  late final TextEditingController _password = TextEditingController();
  late final TextEditingController _confirm = TextEditingController();
  bool _obscure = true;
  bool _obscureConfirm = true;
  QFailure? _failure;
  String? _duplicateOf;
  bool _submitted = false;

  /// Whether the password was already acceptable at the last submit. An empty confirm box
  /// is called out only then: a submit made before the password was chosen (the email
  /// field's Next key submits) must not scold the box the user has not reached yet.
  bool _passwordOkAtSubmit = false;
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
    // The rules card and the readiness banner are functions of what is in the fields, so
    // every keystroke rebuilds them. They *report* — nothing turns red until submit.
    _email.addListener(_rebuild);
    _email.addListener(_forgetDuplicate);
    _password.addListener(_rebuild);
    _password.addListener(_forgetPolicyRefusal);
    _confirm.addListener(_rebuild);
  }

  void _rebuild() {
    if (!mounted) return;
    setState(() {});
    _announceReadiness();
  }

  bool _wasReady = false;

  /// Says "Your account details are valid!" once, when the form becomes submittable.
  ///
  /// **Announced, no longer drawn** (`NPH-UI-5`, Miguel 2026-09-25). A green card said it
  /// on screen, right under the rules card whose two ticks already say it, so sighted
  /// users read it twice. The state change still has to reach a screen-reader user, who
  /// has no ticks to see.
  void _announceReadiness() {
    final bool ready = _isReady;
    if (ready && !_wasReady) {
      final AppL10n l10n = context.l10n;
      QSemantics.announce(
        context,
        '${l10n.onbAccountValidTitle} ${l10n.onbAccountValidBody}',
      );
    }
    _wasReady = ready;
  }

  /// Drops the server's password-policy sentence once the password is edited, so a
  /// refusal about the old password does not sit beside the new one.
  void _forgetPolicyRefusal() {
    if (_failure?.serverMessage != null) setState(() => _failure = null);
  }

  /// Brings the form back once the address is no longer the registered one.
  ///
  /// The duplicate card hides the password fields and Continue (`NPH-OB-3` AC7), so a
  /// typo in the address must not be a dead end: changing it is the way back.
  void _forgetDuplicate() {
    final String? duplicate = _duplicateOf;
    if (duplicate == null) return;
    if (EmailValidator.normalise(_email.text) != duplicate) {
      setState(() => _duplicateOf = null);
    }
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _confirm.dispose();
    _focus.dispose();
    super.dispose();
  }

  /// Whether the password meets every rule the account system enforces.
  bool get _passwordAccepted =>
      PasswordValidator.validate(_password.text) == null;

  /// Whether both boxes hold the same thing, once there is something to compare.
  bool get _confirmMatches =>
      _password.text.isNotEmpty && _confirm.text == _password.text;

  /// Whether every field would be accepted as it stands.
  bool get _isReady =>
      EmailValidator.validate(_email.text) == null &&
      _passwordAccepted &&
      _confirmMatches;

  /// **After a submit, the messages follow the fields** (2026-11-02). They were frozen at
  /// the submit, so a field filled in afterwards kept its refusal: "Please choose a
  /// password." stayed red beside a valid password with every rule ticked.
  String? get _message {
    final EmailProblem? problem = EmailValidator.validate(_email.text);
    if (!_submitted || problem == null) return null;
    return switch (problem) {
      EmailProblem.empty => context.l10n.onbEmailErrorEmpty,
      EmailProblem.incomplete => context.l10n.onbEmailErrorIncomplete,
    };
  }

  Future<void> _submit() async {
    final EmailProblem? problem = EmailValidator.validate(_email.text);
    final PasswordProblem? passwordProblem = PasswordValidator.validate(
      _password.text,
    );
    setState(() {
      _submitted = true;
      _passwordOkAtSubmit = passwordProblem == null;
      _failure = null;
      _duplicateOf = null;
    });

    if (problem != null) {
      _focus.requestFocus();
      QSemantics.announce(context, _message!);
      return;
    }
    if (passwordProblem != null) {
      QSemantics.announce(context, _passwordMessage(context.l10n)!);
      return;
    }
    if (_confirm.text != _password.text) {
      QSemantics.announce(context, context.l10n.onbPasswordMismatch);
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
        duration: AppMotion.standard,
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
    return switch (PasswordValidator.validate(_password.text)) {
      // A refusal the server made about the password itself: its own sentence, beside
      // the field it is about, in place of the generic card (MQA-1 F3).
      null => _failure?.serverMessage,
      PasswordProblem.empty => l10n.onbPasswordRequired,
      PasswordProblem.requirementsUnmet => l10n.onbPasswordRulesUnmet,
      PasswordProblem.tooLong => l10n.onbPasswordTooLong(
        PasswordPolicy.maxLength,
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
        // The campaign band is pinned below the scroll view so FND-4's pill always floats
        // over it rather than over a control. See [QTrustFooter].
        body: Column(
          children: <Widget>[
            Expanded(
              // Inside the safe area, so scrolled content stops below the clock
              // (`NPH-OB-3` AC8).
              child: SafeArea(
                bottom: false,
                child: SingleChildScrollView(
                  child: QReadableWidth(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(
                        AppLayout.pageGutter,
                        AppSpacing.xxs,
                        AppLayout.pageGutter,
                        AppSpacing.md,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          _YourEmailHeader(onBack: widget.onBack),
                          const SizedBox(height: AppSpacing.md),
                          // Sentence case, not the letter-spaced eyebrow (`NPH-OB-1` AC8).
                          Text(
                            l10n.onbCreateAccountEyebrow,
                            style: theme.textTheme.labelLarge?.copyWith(
                              color: theme.colorScheme.primary,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xxs),
                          Text(
                            key: const Key('your-email-title'),
                            l10n.onbYourEmailHeadline,
                            style: theme.textTheme.displayLarge,
                          ),
                          const SizedBox(height: AppSpacing.sm),
                          Text(
                            l10n.onbYourEmailBody,
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xl),

                          // No Google button here (`NPH-OB-3` AC5): it is offered once, first,
                          // on Your name.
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

                          // **An address that already has an account is one message and one
                          // action** (`NPH-OB-3` AC7, Miguel 2026-09-25). The password fields,
                          // the rules, the "details are valid" line and Continue all stood
                          // beside the card, so the screen said "ready" and "sign in instead"
                          // at once. Editing the address brings the form back.
                          if (duplicate != null) ...<Widget>[
                            const SizedBox(height: AppSpacing.md),
                            _AlreadyRegistered(
                              email: duplicate,
                              onSignIn: () => widget.onSignInWith(duplicate),
                            ),
                          ] else ...<Widget>[
                            const SizedBox(height: AppSpacing.md),
                            // **The account needs a password, because it is the same account
                            // `apps/web` makes** (`WN-100`). Registering without one produced an
                            // account with no credential, which the web app — offering only
                            // password and Google sign-in — could not let the user into at all.
                            QTextField(
                              key: const Key('your-email-last-content'),
                              label: l10n.onbPasswordLabel,
                              hintText: l10n.onbPasswordHint,
                              controller: _password,
                              obscureText: _obscure,
                              suffixIcon: _PasswordVisibilityControl(
                                obscure: _obscure,
                                onPressed: () =>
                                    setState(() => _obscure = !_obscure),
                              ),
                              errorText: _passwordMessage(l10n),
                              textInputAction: TextInputAction.done,
                              // A password manager should offer to save this, which is the safe
                              // place for it: FR-AU-08 forbids *the app* keeping a credential, not
                              // the platform's own vault.
                              autofillHints: const <String>[
                                AutofillHints.newPassword,
                              ],
                              onSubmitted: (_) => _submit(),
                            ),
                            const SizedBox(height: AppSpacing.md),

                            QTextField(
                              label: l10n.onbConfirmPasswordLabel,
                              hintText: l10n.onbConfirmPasswordHint,
                              controller: _confirm,
                              obscureText: _obscureConfirm,
                              suffixIcon: _PasswordVisibilityControl(
                                obscure: _obscureConfirm,
                                onPressed: () => setState(
                                  () => _obscureConfirm = !_obscureConfirm,
                                ),
                              ),
                              errorText:
                                  _submitted &&
                                      _passwordAccepted &&
                                      _confirm.text != _password.text &&
                                      (_confirm.text.isNotEmpty ||
                                          _passwordOkAtSubmit)
                                  ? l10n.onbPasswordMismatch
                                  : null,
                              textInputAction: TextInputAction.done,
                              autofillHints: const <String>[
                                AutofillHints.newPassword,
                              ],
                              onSubmitted: (_) => _submit(),
                            ),
                            const SizedBox(height: AppSpacing.md),

                            _PasswordRules(
                              unmet: PasswordPolicy.unmet(_password.text),
                              matches: _confirmMatches,
                            ),
                            if (_failure != null &&
                                _failure!.serverMessage == null) ...<Widget>[
                              const SizedBox(height: AppSpacing.md),
                              QErrorView(
                                key: _failureAnchor,
                                failure: _failure!,
                                onRetry: _submit,
                                // SF-26: offline, validation, conflict, not-found and
                                // unauthorized all recover by "an alternative", which
                                // must be named. This screen's other door is sign-in,
                                // the same action as the prompt below; Try again stays
                                // as the second button. Without it the panel failed its
                                // assertion (debug) and force-unwrapped a null label
                                // (release) on a refused sign-up.
                                alternativeLabel: l10n.onbWelcomeSignInAction,
                                onAlternative: () =>
                                    widget.onSignInWith(_email.text.trim()),
                              ),
                            ],
                            const SizedBox(height: AppSpacing.xl),
                            QButton.primary(
                              key: const Key('your-email-primary'),
                              label: l10n.onbContinueAction,
                              onPressed: _busy ? null : _submit,
                              icon: Icons.arrow_forward,
                              iconAlignment: IconAlignment.end,
                              isLoading: _busy,
                              loadingLabel: l10n.shellLoadingLabel,
                              disabledReason: _busy
                                  ? l10n.shellLoadingBody
                                  : null,
                              analyticsAction: 'continue_from_your_email',
                            ),
                            const SizedBox(height: AppSpacing.xs),
                            Center(
                              child: QPromptLine(
                                key: const Key('your-email-sign-in'),
                                prompt: l10n.onbHaveAccountPrompt,
                                actionLabel: l10n.onbWelcomeSignInAction,
                                onPressed: () =>
                                    widget.onSignInWith(_email.text.trim()),
                                analyticsAction: 'sign_in_from_your_email',
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
            const QTrustFooter(),
          ],
        ),
      ),
    );
  }
}
