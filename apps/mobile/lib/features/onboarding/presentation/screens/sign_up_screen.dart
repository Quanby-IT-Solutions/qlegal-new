import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/auth/presentation/widgets/auth_form_parts.dart';
import 'package:mobile/features/auth/presentation/widgets/auth_hero.dart';
import 'package:mobile/features/auth/presentation/widgets/login_problem.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/domain/email_validation.dart';
import 'package:mobile/features/onboarding/domain/name_validation.dart';
import 'package:mobile/features/onboarding/domain/password_policy.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/features/onboarding/domain/sign_up_password_rules.dart';

/// The fields of the single sign-up page, in reading order.
enum SignUpField {
  firstName,
  middleName,
  lastName,
  suffix,
  email,
  password,
  confirmPassword;

  bool get isRequired =>
      this != SignUpField.middleName && this != SignUpField.suffix;

  /// The widget key and the semantics identifier stem.
  String get id => switch (this) {
    SignUpField.firstName => 'sign-up-first-name',
    SignUpField.middleName => 'sign-up-middle-name',
    SignUpField.lastName => 'sign-up-last-name',
    SignUpField.suffix => 'sign-up-suffix',
    SignUpField.email => 'sign-up-email',
    SignUpField.password => 'sign-up-password',
    SignUpField.confirmPassword => 'sign-up-confirm-password',
  };
}

/// Sign up, on one page: the chooser and the stepper are gone (auth redesign).
///
/// Validation:
/// * On Create account only, every empty required field turns red, shakes once and
///   says it is required; an unticked Terms box turns red and shakes, with no helper.
/// * As the user types: the email shape, the password rules one at a time (see
///   [SignUpPasswordRules]) and whether the confirmation matches.
class SignUpScreen extends StatefulWidget {
  const SignUpScreen({
    super.key,
    required this.onSubmit,
    required this.onAdvance,
    required this.onSignInWith,
    required this.onLogin,
    required this.onGoogle,
    required this.onOpenTerms,
    required this.onOpenPrivacy,
    this.isGoogleBusy = false,
    this.onEmailChanged,
    this.initialEmail = '',
  });

  final Future<EmailSubmission> Function(
    RegistrationDetails details,
    String password,
  )
  onSubmit;
  final VoidCallback onAdvance;
  final ValueChanged<String> onSignInWith;
  final VoidCallback onLogin;

  /// Null in a build without a Google client id: the option is then not drawn.
  final VoidCallback? onGoogle;
  final VoidCallback onOpenTerms;
  final VoidCallback onOpenPrivacy;
  final bool isGoogleBusy;
  final ValueChanged<String>? onEmailChanged;

  /// The address kept from an earlier attempt ("Change email" comes back here).
  final String initialEmail;

  @override
  State<SignUpScreen> createState() => _SignUpScreenState();
}

class _SignUpScreenState extends State<SignUpScreen> {
  final Map<SignUpField, TextEditingController> _controllers =
      <SignUpField, TextEditingController>{
        for (final SignUpField f in SignUpField.values)
          f: TextEditingController(),
      };
  final Map<SignUpField, FocusNode> _focus = <SignUpField, FocusNode>{
    for (final SignUpField f in SignUpField.values) f: FocusNode(),
  };

  /// Required fields found empty at the last submit; a field leaves the set when edited.
  final Set<SignUpField> _requiredShown = <SignUpField>{};
  final Map<SignUpField, int> _shake = <SignUpField, int>{};
  int _termsShake = 0;
  bool _termsError = false;
  bool _agreed = false;
  bool _obscurePassword = true;
  bool _obscureConfirm = true;
  bool _busy = false;
  String? _duplicateOf;
  QFailure? _failure;

  @override
  void initState() {
    super.initState();
    _controllers[SignUpField.email]!.text = widget.initialEmail;
  }

  @override
  void dispose() {
    for (final TextEditingController c in _controllers.values) {
      c.dispose();
    }
    for (final FocusNode f in _focus.values) {
      f.dispose();
    }
    super.dispose();
  }

  String _text(SignUpField f) => _controllers[f]!.text;

  String? _errorFor(SignUpField f, AppL10n l10n) {
    final String value = _text(f);
    if (value.trim().isEmpty) {
      if (!_requiredShown.contains(f)) return null;
      return switch (f) {
        SignUpField.firstName => l10n.authFirstNameRequired,
        SignUpField.lastName => l10n.authLastNameRequired,
        SignUpField.email => l10n.authEmailRequired,
        SignUpField.password => l10n.authPasswordRequired,
        SignUpField.confirmPassword => l10n.authConfirmPasswordRequired,
        SignUpField.middleName || SignUpField.suffix => null,
      };
    }
    switch (f) {
      case SignUpField.firstName ||
          SignUpField.middleName ||
          SignUpField.lastName ||
          SignUpField.suffix:
        final int max = f == SignUpField.suffix
            ? OptionalNameValidator.suffixMaxLength
            : NameValidator.maxLength;
        if (value.trim().length > max) return l10n.onbNameErrorTooLong;
        return NameValidator.validate(value) == NameProblem.disallowedCharacters
            ? l10n.onbNameErrorCharacters
            : null;
      case SignUpField.email:
        return EmailValidator.validate(value) == null
            ? null
            : l10n.authEmailInvalid;
      case SignUpField.password:
        if (value.length > PasswordPolicy.maxLength) {
          return l10n.onbPasswordTooLong(PasswordPolicy.maxLength);
        }
        return switch (SignUpPasswordRules.firstUnmet(value)) {
          null => null,
          PasswordRequirement.length => l10n.authPasswordMinLength(
            PasswordPolicy.minLength,
          ),
          PasswordRequirement.lowercase => l10n.authPasswordAddLowercase,
          PasswordRequirement.uppercase => l10n.authPasswordAddUppercase,
          PasswordRequirement.number => l10n.authPasswordAddNumber,
          PasswordRequirement.symbol => l10n.authPasswordAddSpecial,
        };
      case SignUpField.confirmPassword:
        return value == _text(SignUpField.password)
            ? null
            : l10n.authPasswordsDontMatch;
    }
  }

  void _edited(SignUpField f) {
    setState(() {
      _requiredShown.remove(f);
      // A server refusal is about what was sent; an edit makes it stale.
      _failure = null;
      if (f == SignUpField.email) {
        _duplicateOf = null;
        widget.onEmailChanged?.call(_text(f));
      }
    });
  }

  Future<void> _submit() async {
    final AppL10n l10n = context.l10n;
    FocusScope.of(context).unfocus();
    setState(() {
      _failure = null;
      _duplicateOf = null;
      _requiredShown
        ..clear()
        ..addAll(<SignUpField>[
          for (final SignUpField f in SignUpField.values)
            if (f.isRequired && _text(f).trim().isEmpty) f,
        ]);
    });
    final List<SignUpField> inError = <SignUpField>[
      for (final SignUpField f in SignUpField.values)
        if (_errorFor(f, l10n) != null) f,
    ];
    setState(() {
      for (final SignUpField f in inError) {
        _shake[f] = (_shake[f] ?? 0) + 1;
      }
      _termsError = !_agreed;
      if (!_agreed) _termsShake++;
    });
    if (inError.isNotEmpty) {
      QSemantics.announce(context, _errorFor(inError.first, l10n)!);
      return;
    }
    if (!_agreed) {
      QSemantics.announce(context, l10n.authTermsRequiredAnnouncement);
      return;
    }

    setState(() => _busy = true);
    final EmailSubmission result = await widget.onSubmit(
      RegistrationDetails(
        firstName: _text(SignUpField.firstName).trim(),
        middleName: _text(SignUpField.middleName).trim(),
        lastName: _text(SignUpField.lastName).trim(),
        suffix: _text(SignUpField.suffix).trim(),
        email: EmailValidator.normalise(_text(SignUpField.email)),
      ),
      _text(SignUpField.password),
    );
    if (!mounted) return;
    setState(() => _busy = false);
    switch (result) {
      case EmailAccepted():
        widget.onAdvance();
      case EmailAlreadyRegistered(:final String email):
        setState(() => _duplicateOf = email);
        QSemantics.announce(context, l10n.onbEmailAlreadyRegisteredBody);
      case EmailSubmissionFailed(:final QFailure failure):
        setState(() => _failure = failure);
    }
  }

  Widget _field(
    SignUpField f,
    AppL10n l10n, {
    required String hint,
    IconData? icon,
    TextInputType? keyboardType,
    Iterable<String>? autofillHints,
    bool? obscure,
    VoidCallback? onToggle,
    TextCapitalization capitalization = TextCapitalization.none,
    bool fitHint = false,
  }) {
    final SignUpField? next = f.index + 1 < SignUpField.values.length
        ? SignUpField.values[f.index + 1]
        : null;
    final String? error = _errorFor(f, l10n);
    return AuthPillField(
      key: Key(f.id),
      controller: _controllers[f]!,
      focusNode: _focus[f],
      semanticsIdentifier: '${f.id}-input',
      hint: hint,
      icon: icon,
      error: error,
      shakeTrigger: _shake[f] ?? 0,
      obscureText: obscure ?? false,
      onToggleObscure: onToggle,
      fitHint: fitHint,
      showTooltip: l10n.onbPasswordShow,
      hideTooltip: l10n.onbPasswordHide,
      keyboardType: keyboardType,
      autofillHints: autofillHints,
      textCapitalization: capitalization,
      textInputAction: next == null
          ? TextInputAction.done
          : TextInputAction.next,
      onChanged: (_) => _edited(f),
      onSubmitted: (_) =>
          next == null ? _submit() : _focus[next]!.requestFocus(),
    );
  }

  Widget _link(String label, VoidCallback onTap, Key key) => Semantics(
    button: true,
    child: InkWell(
      key: key,
      onTap: onTap,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 48, minWidth: 48),
        child: Align(
          widthFactor: 1,
          child: Text(
            label,
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: AuthPalette.action,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final TextStyle? body = theme.textTheme.bodyMedium?.copyWith(
      color: AuthPalette.ink,
    );
    const TextCapitalization words = TextCapitalization.words;
    final String? duplicate = _duplicateOf;
    final QFailure? failure = _failure;

    return AuthScaffold(
      hero: AuthHero(
        lineOne: l10n.authSignUpHeroLineOne,
        lineTwo: l10n.authSignUpHeroLineTwo,
        highlight: l10n.authSignUpHeroHighlight,
        heightFraction: 0.26,
        illustrationHeight: 96,
        illustrationBeside: true,
      ),
      sheet: AutofillGroup(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text(
              l10n.authSignUpTitle,
              key: const Key('sign-up-title'),
              style: theme.textTheme.headlineMedium?.copyWith(
                fontWeight: FontWeight.w800,
                color: AuthPalette.ink,
              ),
            ),
            const SizedBox(height: 4),
            AuthPromptLink(
              key: const Key('sign-up-login-link'),
              prompt: l10n.authHaveAccountPrompt,
              action: l10n.authLoginLink,
              onTap: widget.onLogin,
            ),
            const SizedBox(height: 20),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Expanded(
                  child: _field(
                    SignUpField.firstName,
                    l10n,
                    hint: l10n.authFirstNameHint,
                    autofillHints: const <String>[AutofillHints.givenName],
                    capitalization: words,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: _field(
                    SignUpField.middleName,
                    l10n,
                    hint: l10n.authMiddleNameHint,
                    autofillHints: const <String>[AutofillHints.middleName],
                    capitalization: words,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 4),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Expanded(
                  flex: 65,
                  child: _field(
                    SignUpField.lastName,
                    l10n,
                    hint: l10n.authLastNameHint,
                    autofillHints: const <String>[AutofillHints.familyName],
                    capitalization: words,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  flex: 35,
                  child: _field(
                    SignUpField.suffix,
                    l10n,
                    hint: l10n.authSuffixHint,
                    autofillHints: const <String>[AutofillHints.nameSuffix],
                    fitHint: true,
                    capitalization: words,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 4),
            _field(
              SignUpField.email,
              l10n,
              hint: l10n.authEmailHint,
              icon: Icons.mail_outline,
              keyboardType: TextInputType.emailAddress,
              autofillHints: const <String>[AutofillHints.email],
            ),
            const SizedBox(height: 4),
            _field(
              SignUpField.password,
              l10n,
              hint: l10n.authPasswordHint,
              icon: Icons.lock_outline,
              autofillHints: const <String>[AutofillHints.newPassword],
              obscure: _obscurePassword,
              onToggle: () =>
                  setState(() => _obscurePassword = !_obscurePassword),
            ),
            const SizedBox(height: 4),
            _field(
              SignUpField.confirmPassword,
              l10n,
              hint: l10n.authConfirmPasswordHint,
              icon: Icons.lock_outline,
              autofillHints: const <String>[AutofillHints.newPassword],
              obscure: _obscureConfirm,
              onToggle: () =>
                  setState(() => _obscureConfirm = !_obscureConfirm),
            ),
            AuthCheckbox(
              key: const Key('sign-up-terms'),
              value: _agreed,
              inError: _termsError,
              shakeTrigger: _termsShake,
              onChanged: (bool value) => setState(() {
                _agreed = value;
                if (value) _termsError = false;
              }),
              label: Wrap(
                crossAxisAlignment: WrapCrossAlignment.center,
                children: <Widget>[
                  Text('${l10n.authTermsPrefix} ', style: body),
                  _link(
                    l10n.authTermsLink,
                    widget.onOpenTerms,
                    const Key('sign-up-terms-link'),
                  ),
                  Text(' ${l10n.authTermsJoiner} ', style: body),
                  _link(
                    l10n.authPrivacyLink,
                    widget.onOpenPrivacy,
                    const Key('sign-up-privacy-link'),
                  ),
                ],
              ),
            ),
            if (duplicate != null) ...<Widget>[
              const SizedBox(height: 8),
              LoginProblem(
                title: l10n.onbEmailAlreadyRegisteredTitle,
                body: l10n.onbEmailAlreadyRegisteredBody,
              ),
              AuthPromptLink(
                key: const Key('sign-up-duplicate-sign-in'),
                prompt: duplicate,
                action: l10n.authLoginLink,
                onTap: () => widget.onSignInWith(duplicate),
              ),
            ],
            if (failure != null) ...<Widget>[
              const SizedBox(height: 8),
              Builder(
                builder: (BuildContext context) {
                  final FailureCopy copy = FailureCopy.of(l10n, failure);
                  return LoginProblem(
                    title: copy.title,
                    body: failure.serverMessage ?? copy.body,
                  );
                },
              ),
            ],
            const SizedBox(height: 12),
            AuthPrimaryButton(
              key: const Key('sign-up-primary'),
              label: l10n.authCreateAccountAction,
              onPressed: _submit,
              isBusy: _busy,
              busyLabel: l10n.shellLoadingLabel,
            ),
            if (widget.onGoogle != null) ...<Widget>[
              const SizedBox(height: 20),
              AuthOrDivider(label: l10n.authOrContinueWith),
              const SizedBox(height: 16),
              GoogleContinueButton(
                key: const Key('sign-up-google'),
                label: l10n.authContinueWithGoogle,
                onPressed: widget.onGoogle,
                isBusy: widget.isGoogleBusy,
              ),
            ],
            const SizedBox(height: 16),
          ],
        ),
      ),
    );
  }
}
