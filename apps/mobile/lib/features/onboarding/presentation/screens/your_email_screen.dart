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
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/shared/widgets/widgets.dart';

part 'your_email_screen_support.dart';

/// Annex A screen 5 — Enter email (FR-ON-05, SF-19).
///
/// **One rule is drawn, where the reference draws five.** The board's card lists an upper
/// case letter, a lower case letter, a number and a symbol alongside the length. None of
/// them is enforced: `apps/web` registers the same account with
/// `password: z.string().min(8)` and nothing more. Drawing the other four would either be
/// a lie — a password the system accepts shown as failing — or, if this screen enforced
/// them itself, would refuse passwords the web app accepts for the same account, which is
/// the cross-client divergence `WN-100` and `WN-114` exist to stop. So the card shows the
/// length rule and the confirmation match, both live. If the Client wants the stronger
/// policy it belongs in `register.schema.ts` and Better Auth first, and this screen
/// follows.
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
  PasswordProblem? _passwordProblem;
  bool _mismatch = false;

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
    // The rules card and the readiness banner are functions of what is in the fields, so
    // every keystroke rebuilds them. They *report* — nothing turns red until submit.
    _email.addListener(_rebuild);
    _password.addListener(_rebuild);
    _confirm.addListener(_rebuild);
  }

  void _rebuild() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _confirm.dispose();
    _focus.dispose();
    super.dispose();
  }

  /// Whether the password is long enough for the account system to accept it.
  bool get _isLongEnough => PasswordValidator.validate(_password.text) == null;

  /// Whether both boxes hold the same thing, once there is something to compare.
  bool get _confirmMatches =>
      _password.text.isNotEmpty && _confirm.text == _password.text;

  /// Whether every field would be accepted as it stands.
  bool get _isReady =>
      EmailValidator.validate(_email.text) == null &&
      _isLongEnough &&
      _confirmMatches;

  String? get _message {
    if (!_submitted || _problem == null) return null;
    return switch (_problem!) {
      EmailProblem.empty => context.l10n.onbEmailErrorEmpty,
      EmailProblem.incomplete => context.l10n.onbEmailErrorIncomplete,
    };
  }

  Future<void> _submit() async {
    final EmailProblem? problem = EmailValidator.validate(_email.text);
    final PasswordProblem? passwordProblem = PasswordValidator.validate(
      _password.text,
    );
    final bool mismatch =
        passwordProblem == null && _confirm.text != _password.text;
    setState(() {
      _submitted = true;
      _problem = problem;
      _passwordProblem = passwordProblem;
      _mismatch = mismatch;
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
    if (mismatch) {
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
        // The campaign band is pinned below the scroll view so FND-4's pill always floats
        // over it rather than over a control. See [QCampaignFooter].
        body: Column(
          children: <Widget>[
            Expanded(
              child: SingleChildScrollView(
                child: QReadableWidth(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(
                      AppLayout.pageGutter,
                      MediaQuery.paddingOf(context).top + AppSpacing.xxs,
                      AppLayout.pageGutter,
                      0,
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        _YourEmailHeader(onBack: widget.onBack),
                        const SizedBox(height: AppSpacing.md),
                        Text(
                          l10n.onbCreateAccountEyebrow.toUpperCase(),
                          style: theme
                              .extension<QTypography>()!
                              .eyebrow
                              .copyWith(color: theme.colorScheme.primary),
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
                        const SizedBox(height: AppSpacing.md),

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
                        const SizedBox(height: AppSpacing.xs),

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
                        const SizedBox(height: AppSpacing.sm),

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
                          errorText: _submitted && _mismatch
                              ? l10n.onbPasswordMismatch
                              : null,
                          textInputAction: TextInputAction.done,
                          autofillHints: const <String>[
                            AutofillHints.newPassword,
                          ],
                          onSubmitted: (_) => _submit(),
                        ),
                        const SizedBox(height: AppSpacing.sm),

                        _PasswordRules(
                          isLongEnough: _isLongEnough,
                          matches: _confirmMatches,
                        ),

                        if (_isReady) ...<Widget>[
                          const SizedBox(height: AppSpacing.sm),
                          const _AccountReady(),
                        ],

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
                          ),
                        ],

                        const SizedBox(height: AppSpacing.md),
                        QButton.primary(
                          key: const Key('your-email-primary'),
                          label: l10n.onbContinueAction,
                          onPressed: _busy ? null : _submit,
                          icon: Icons.arrow_forward,
                          iconAlignment: IconAlignment.end,
                          isLoading: _busy,
                          loadingLabel: l10n.shellLoadingLabel,
                          disabledReason: _busy ? l10n.shellLoadingBody : null,
                          analyticsAction: 'continue_from_your_email',
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        DecoratedBox(
                          decoration: BoxDecoration(
                            color: theme.colorScheme.primaryContainer,
                            borderRadius: AppRadius.controlAll,
                          ),
                          child: QButton.tertiary(
                            label: l10n.onbWelcomeSignInAction,
                            onPressed: () =>
                                widget.onSignInWith(_email.text.trim()),
                            fullWidth: true,
                            analyticsAction: 'sign_in_from_your_email',
                          ),
                        ),
                        const SizedBox(height: AppSpacing.xs),
                      ],
                    ),
                  ),
                ),
              ),
            ),
            const QCampaignFooter(),
          ],
        ),
      ),
    );
  }
}
