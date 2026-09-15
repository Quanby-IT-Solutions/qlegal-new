import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/domain/name_validation.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A screen 4 — Enter name (FR-ON-04, FR-ON-RES-02, SF-06, SF-07, SF-13, SF-19).
///
/// The first screen that collects anything, so it is the first that can lose something.
/// Three obligations follow from that and none of them is optional:
///
/// * **Validate on submit, never per keystroke** (technical note, AC 3). A field that
///   turns red while someone is still typing their own name is telling them they are
///   wrong before they have finished being right.
/// * **Errors are icon *and* text** (SF-06, SF-07) — `QTextField` carries that, so the
///   screen supplies words and not a colour.
/// * **Entered values persist across back** (FR-ON-RES-02), through FND-6's `DraftStore`.
///
/// The name rules are mirrored from the published `/api/v1` contract rather than invented
/// — see [NameValidator], and the reason it matters.
class YourNameScreen extends StatefulWidget {
  const YourNameScreen({
    super.key,
    required this.onContinue,
    required this.onBack,
    this.initialFirstName = '',
    this.initialMiddleName = '',
    this.initialLastName = '',
    this.initialSuffix = '',
    this.onChanged,
    this.onUseGoogle,
    this.isGoogleBusy = false,
  });

  /// Called with the validated names.
  final void Function(
    String firstName,
    String middleName,
    String lastName,
    String suffix,
  )
  onContinue;

  final VoidCallback onBack;

  /// Restored from the draft store (FR-ON-RES-02).
  final String initialFirstName;
  final String initialMiddleName;
  final String initialLastName;
  final String initialSuffix;

  /// Reports every edit so the caller can persist it. Called on change rather than on
  /// leave: "back" is not the only way off a screen — the app can be killed.
  final void Function(
    String firstName,
    String middleName,
    String lastName,
    String suffix,
  )?
  onChanged;

  /// Takes the shortcut: sign in with Google instead of typing any of this.
  ///
  /// **Null when the build has no Google client**, and then nothing is drawn — the same
  /// gate the sign-in screen uses. An offer that cannot be taken is worse than no offer
  /// (`WN-089`).
  final VoidCallback? onUseGoogle;

  /// Whether the Google exchange is in flight.
  final bool isGoogleBusy;

  /// Where Annex A puts Qee writing. Reserved and empty until open item #13 (`WN-025`).
  static const double mascotHeight = 190;

  @override
  State<YourNameScreen> createState() => _YourNameScreenState();
}

class _YourNameScreenState extends State<YourNameScreen> {
  late final TextEditingController _first = TextEditingController(
    text: widget.initialFirstName,
  );
  late final TextEditingController _middle = TextEditingController(
    text: widget.initialMiddleName,
  );
  late final TextEditingController _suffix = TextEditingController(
    text: widget.initialSuffix,
  );
  late final TextEditingController _last = TextEditingController(
    text: widget.initialLastName,
  );
  final FocusNode _firstFocus = FocusNode();
  final FocusNode _lastFocus = FocusNode();

  NameProblem? _firstProblem;
  NameProblem? _lastProblem;
  NameProblem? _middleProblem;
  NameProblem? _suffixProblem;

  /// Nothing is shown as wrong until the user has said they are finished (AC 3).
  bool _submitted = false;

  @override
  void initState() {
    super.initState();
    _first.addListener(_report);
    _middle.addListener(_report);
    _last.addListener(_report);
    _suffix.addListener(_report);
  }

  void _report() => widget.onChanged?.call(
    _first.text,
    _middle.text,
    _last.text,
    _suffix.text,
  );

  @override
  void dispose() {
    _first.dispose();
    _middle.dispose();
    _last.dispose();
    _suffix.dispose();
    _firstFocus.dispose();
    _lastFocus.dispose();
    super.dispose();
  }

  /// An optional field's message. It is never [NameProblem.empty] — that is what optional
  /// means — so the two remaining cases are the same words the required fields use.
  String? _optionalMessage(NameProblem? problem) {
    if (!_submitted || problem == null) return null;
    final AppL10n l10n = context.l10n;
    return switch (problem) {
      NameProblem.empty => null,
      NameProblem.disallowedCharacters => l10n.onbNameErrorCharacters,
      NameProblem.tooLong => l10n.onbNameErrorTooLong,
    };
  }

  String? _messageFor(NameProblem? problem, {required bool isFirst}) {
    if (!_submitted || problem == null) return null;
    final AppL10n l10n = context.l10n;
    return switch (problem) {
      NameProblem.empty =>
        isFirst ? l10n.onbNameErrorEmptyFirst : l10n.onbNameErrorEmptyLast,
      NameProblem.disallowedCharacters => l10n.onbNameErrorCharacters,
      NameProblem.tooLong => l10n.onbNameErrorTooLong,
    };
  }

  void _submit() {
    final NameProblem? first = NameValidator.validate(_first.text);
    final NameProblem? last = NameValidator.validate(_last.text);
    // Optional, but not unchecked — `apps/web` holds these to the same letters-only rule
    // and caps a suffix at 32 (`WN-114`).
    final NameProblem? middle = OptionalNameValidator.validate(_middle.text);
    final NameProblem? suffix = OptionalNameValidator.validate(
      _suffix.text,
      maxLength: OptionalNameValidator.suffixMaxLength,
    );

    setState(() {
      _submitted = true;
      _firstProblem = first;
      _lastProblem = last;
      _middleProblem = middle;
      _suffixProblem = suffix;
    });

    if (first != null) {
      // Focus follows the first problem, so a screen-reader user is taken to the field
      // the message is about rather than told that something, somewhere, is wrong.
      _firstFocus.requestFocus();
      QSemantics.announce(context, _messageFor(first, isFirst: true)!);
      return;
    }
    if (last != null) {
      _lastFocus.requestFocus();
      QSemantics.announce(context, _messageFor(last, isFirst: false)!);
      return;
    }
    // Announced in the order they are read, so the message names the field above it.
    if (middle != null) {
      QSemantics.announce(context, _optionalMessage(middle)!);
      return;
    }
    if (suffix != null) {
      QSemantics.announce(context, _optionalMessage(suffix)!);
      return;
    }

    widget.onContinue(
      _first.text.trim(),
      _middle.text.trim(),
      _last.text.trim(),
      _suffix.text.trim(),
    );
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'onboarding',
      step: 'your_name',
      index: 4,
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
                  currentStep: 4,
                  totalSteps: 10,
                  stepLabel: l10n.onbStepYourName,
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
                    onPressed: _submit,
                    icon: Icons.arrow_forward,
                    analyticsAction: 'continue_from_your_name',
                  ),
                  children: <Widget>[
                    Text(
                      l10n.onbYourNameTitle,
                      style: theme.textTheme.headlineSmall,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      l10n.onbYourNameIntro,
                      style: theme.textTheme.bodyMedium,
                    ),
                    const SizedBox(height: AppSpacing.lg),
                    const Center(
                      child: QMascotSlot(
                        pose: QeePose.writing,
                        height: YourNameScreen.mascotHeight,
                        semantics: QImageSemantics.decorative(),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.lg),

                    // **The shortcut, offered before the work.** A user whose account is
                    // on Google has already told Google their name and proved their
                    // address, so taking it here skips this screen, ONB-5 and ONB-6 rather
                    // than asking them to type what the app is about to be handed.
                    //
                    // Above the fields, not below: an offer to avoid a form is only useful
                    // before the form has been filled in.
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

                    // Single column (DES-22, SF-12). Names are not a two-column form.
                    QTextField(
                      label: l10n.onbFirstNameLabel,
                      hintText: l10n.onbFirstNameHint,
                      controller: _first,
                      focusNode: _firstFocus,
                      errorText: _messageFor(_firstProblem, isFirst: true),
                      // **`TextInputType.name` is the wrong type on iOS, and it takes the
                      // line below down with it.** Flutter maps it to
                      // `UIKeyboardType.namePhonePad` — a digits-first pad meant for a
                      // contact's name *or phone number* — so all four name fields opened
                      // on a number pad. The SDK also states that type "does not support
                      // auto-capitalization", which silently voids the
                      // `TextCapitalization.words` directly beneath it.
                      //
                      // Android was fine, which is why it survived review: there the same
                      // constant maps to `TYPE_TEXT_VARIATION_PERSON_NAME`. Observed on an
                      // iOS 26.5 simulator while walking `QA-ONB-2`; the screen belongs to
                      // `QA-ONB-1`. `.text` costs only Android's person-name hint.
                      keyboardType: TextInputType.text,
                      textCapitalization: TextCapitalization.words,
                      // Autocorrect rewrites surnames it does not recognise, and this one
                      // goes on a notarial record (AC 2).
                      autocorrect: false,
                      textInputAction: TextInputAction.next,
                      autofillHints: const <String>[AutofillHints.givenName],
                      onSubmitted: (_) => _lastFocus.requestFocus(),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    // **Optional, and the web app asks for it** (`WN-100`). A middle name
                    // is part of a Philippine legal name and appears on the ID this flow
                    // goes on to check, so collecting it on one client and not the other
                    // produced two different records for the same person.
                    QTextField(
                      label: l10n.onbMiddleNameLabel,
                      hintText: l10n.onbMiddleNameHint,
                      controller: _middle,
                      errorText: _optionalMessage(_middleProblem),
                      keyboardType: TextInputType.text,
                      textCapitalization: TextCapitalization.words,
                      autocorrect: false,
                      textInputAction: TextInputAction.next,
                      autofillHints: const <String>[AutofillHints.middleName],
                    ),
                    const SizedBox(height: AppSpacing.md),
                    QTextField(
                      label: l10n.onbLastNameLabel,
                      hintText: l10n.onbLastNameHint,
                      controller: _last,
                      focusNode: _lastFocus,
                      errorText: _messageFor(_lastProblem, isFirst: false),
                      keyboardType: TextInputType.text,
                      textCapitalization: TextCapitalization.words,
                      autocorrect: false,
                      textInputAction: TextInputAction.done,
                      autofillHints: const <String>[AutofillHints.familyName],
                      onSubmitted: (_) => _submit(),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    QTextField(
                      label: l10n.onbSuffixLabel,
                      hintText: l10n.onbSuffixHint,
                      controller: _suffix,
                      errorText: _optionalMessage(_suffixProblem),
                      keyboardType: TextInputType.text,
                      textCapitalization: TextCapitalization.words,
                      autocorrect: false,
                      textInputAction: TextInputAction.done,
                      autofillHints: const <String>[AutofillHints.nameSuffix],
                      onSubmitted: (_) => _submit(),
                    ),
                    const SizedBox(height: AppSpacing.md),

                    // AC 5 — said before the user is asked to prove it, not after.
                    QGuidanceSlot(
                      message: l10n.onbNameLegalNote,
                      tone: QCardTone.tinted,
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
