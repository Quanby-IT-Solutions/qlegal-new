import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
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
///
/// **Four fields, where the reference draws two — and the four stay.** The board asks only
/// for a first and a last name, and dropping the other two is what would make this screen
/// fit a phone without scrolling. It is still the wrong trade: middle name and suffix are
/// here because the Client asked for them (`WN-100`) and the product owner signed the
/// deviation off on 2026-08-31 (`WN-137`), on the grounds that `apps/web` collects both and
/// the two clients were otherwise filing different records for the same person — on a flow
/// that goes on to check a government ID, where a Philippine middle name is part of the
/// legal name. A signed-off requirement outranks a board's composition, so **this screen
/// scrolls a little where the others do not.**
class YourNameScreen extends StatefulWidget {
  const YourNameScreen({
    super.key,
    required this.onContinue,
    required this.onBack,
    this.onSignIn,
    this.initialFirstName = '',
    this.initialMiddleName = '',
    this.initialLastName = '',
    this.initialSuffix = '',
    this.onChanged,
    this.onUseGoogle,
    this.isGoogleBusy = false,
    this.onUseApple,
    this.isAppleBusy = false,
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

  /// The subordinate sign-in entry the reference draws under the primary action.
  final VoidCallback? onSignIn;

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

  /// Takes the Sign in with Apple shortcut. Null where Apple sign-in is not offered
  /// (anything but iOS with Google configured), and then nothing is drawn.
  final VoidCallback? onUseApple;

  /// Whether the Apple exchange is in flight.
  final bool isAppleBusy;

  /// The first screen of the create-your-account phase. See [QStepDots] on why the header
  /// counts four while the funnel counts ten.
  ///
  /// **Four, not three.** The board writes "1 of 3" here, "2 of 4" on screen 5 and "4 of 4"
  /// on screen 7; two of the three agree on four, and four is the number of screens the
  /// phase actually has — name, email, verify, identity. The odd one out is this screen.
  static const int phaseStep = 1;
  static const int phaseLength = 4;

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
  late final TextEditingController _last = TextEditingController(
    text: widget.initialLastName,
  );
  late final TextEditingController _suffix = TextEditingController(
    text: widget.initialSuffix,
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
    _first.addListener(_onEdit);
    _middle.addListener(_onEdit);
    _last.addListener(_onEdit);
    _suffix.addListener(_onEdit);
  }

  /// Rebuilds as well as reports, because the readiness line below the fields is a
  /// function of what is in them.
  ///
  /// Once the user has pressed Continue, the four problems are recomputed on every edit
  /// with the validators [_submit] uses, so a message disappears the moment its field is
  /// fixed and returns if the field is emptied again (MQA-1 F1). Before the first
  /// Continue nothing is recomputed, so nothing is shown as wrong (AC 3).
  void _onEdit() {
    setState(() {
      if (_submitted) _revalidate();
    });
    widget.onChanged?.call(_first.text, _middle.text, _last.text, _suffix.text);
  }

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

  /// Whether both required fields hold a name the contract will accept.
  ///
  /// **Reports, never predicts.** It is the same validator the submit path runs, so the
  /// line under the fields cannot say "completed" about something that would then be
  /// refused.
  bool get _isReady =>
      NameValidator.validate(_first.text) == null &&
      NameValidator.validate(_last.text) == null;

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

  /// Runs every validator against the current text and stores the results. One place, so
  /// the submit path and the live re-check cannot disagree.
  void _revalidate() {
    _firstProblem = NameValidator.validate(_first.text);
    _lastProblem = NameValidator.validate(_last.text);
    // Optional, but not unchecked — `apps/web` holds these to the same letters-only rule
    // and caps a suffix at 32 (`WN-114`).
    _middleProblem = OptionalNameValidator.validate(_middle.text);
    _suffixProblem = OptionalNameValidator.validate(
      _suffix.text,
      maxLength: OptionalNameValidator.suffixMaxLength,
    );
  }

  void _submit() {
    setState(() {
      _submitted = true;
      _revalidate();
    });
    final NameProblem? first = _firstProblem;
    final NameProblem? last = _lastProblem;
    final NameProblem? middle = _middleProblem;
    final NameProblem? suffix = _suffixProblem;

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
      key: const Key('your-name-screen'),
      flow: 'onboarding',
      step: 'your_name',
      index: 4,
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
                          SizedBox(
                            width: double.infinity,
                            child: Wrap(
                              key: const Key('your-name-header'),
                              alignment: WrapAlignment.spaceBetween,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              runSpacing: AppSpacing.xs,
                              children: <Widget>[
                                Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: <Widget>[
                                    QBackControl(
                                      label: l10n.commonBack,
                                      onPressed: widget.onBack,
                                      showLabel: false,
                                    ),
                                    const SizedBox(width: AppSpacing.xxs),
                                    QBrandLockup(
                                      height: AppSizing.brandLockupHeight,
                                      semantics: QImageSemantics.informative(
                                        l10n.appTitle,
                                      ),
                                    ),
                                  ],
                                ),
                                QStepDots(
                                  currentStep: YourNameScreen.phaseStep,
                                  totalSteps: YourNameScreen.phaseLength,
                                  label: l10n.onbAccountPhase(
                                    YourNameScreen.phaseStep,
                                    YourNameScreen.phaseLength,
                                  ),
                                  semanticLabel: l10n.onbAccountPhaseSpoken(
                                    YourNameScreen.phaseStep,
                                    YourNameScreen.phaseLength,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: AppSpacing.md),
                          // Sentence case, not the letter-spaced eyebrow (`NPH-OB-1` AC8): it
                          // names the phase the counter is counting, and that is all.
                          Text(
                            l10n.onbCreateAccountEyebrow,
                            style: theme.textTheme.labelLarge?.copyWith(
                              color: theme.colorScheme.primary,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xxs),
                          Text(
                            key: const Key('your-name-title'),
                            l10n.onbYourNameHeadline,
                            style: theme.textTheme.displayLarge,
                          ),
                          const SizedBox(height: AppSpacing.sm),
                          Text(
                            l10n.onbYourNameBody,
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xl),
                          // **Google first, then "or"** (`NPH-OB-3` AC5, Miguel 2026-09-25).
                          // It skips this screen, the email, the password and the code, the
                          // hardest part of the flow for the users most likely to be here, so
                          // it leads. Offered here only: the email step no longer repeats it.
                          if (widget.onUseGoogle != null) ...<Widget>[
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
                            if (widget.onUseApple != null) ...<Widget>[
                              const SizedBox(height: AppSpacing.xs),
                              Center(
                                child: AppleSignInButton(
                                  onPressed: widget.isAppleBusy
                                      ? null
                                      : widget.onUseApple,
                                  isLoading: widget.isAppleBusy,
                                  label: l10n.signInWithApple,
                                  loadingLabel: l10n.shellLoadingLabel,
                                ),
                              ),
                            ],
                            const SizedBox(height: AppSpacing.xs),
                            // SF-19: say what will be taken and what is gained, before
                            // they commit.
                            Text(
                              l10n.onbUseGoogleHint,
                              style: theme.textTheme.bodySmall,
                              textAlign: TextAlign.center,
                            ),
                            const SizedBox(height: AppSpacing.md),
                            QOrDivider(
                              key: const Key('your-name-or'),
                              label: l10n.signInOrDivider.toUpperCase(),
                            ),
                            const SizedBox(height: AppSpacing.md),
                          ],
                          // **Before the fields, not after** (`NPH-OB-3` AC4): the rule for
                          // what to type is read before typing, not discovered once done.
                          QGuidanceSlot(
                            key: const Key('your-name-id-note'),
                            message: l10n.onbNameLegalNote,
                            tone: QCardTone.tinted,
                          ),
                          const SizedBox(height: AppSpacing.md),
                          QTextField(
                            label: l10n.onbFirstNameLabel,
                            hintText: l10n.onbFirstNameHint,
                            controller: _first,
                            focusNode: _firstFocus,
                            errorText: _messageFor(
                              _firstProblem,
                              isFirst: true,
                            ),
                            keyboardType: TextInputType.name,
                            textCapitalization: TextCapitalization.words,
                            autocorrect: false,
                            textInputAction: TextInputAction.next,
                            autofillHints: const <String>[
                              AutofillHints.givenName,
                            ],
                            onSubmitted: (_) => _lastFocus.requestFocus(),
                          ),
                          const SizedBox(height: AppSpacing.md),
                          QTextField(
                            label: l10n.onbMiddleNameLabel,
                            hintText: l10n.onbMiddleNameHint,
                            controller: _middle,
                            errorText: _optionalMessage(_middleProblem),
                            keyboardType: TextInputType.name,
                            textCapitalization: TextCapitalization.words,
                            autocorrect: false,
                            textInputAction: TextInputAction.next,
                            autofillHints: const <String>[
                              AutofillHints.middleName,
                            ],
                          ),
                          const SizedBox(height: AppSpacing.md),
                          QTextField(
                            label: l10n.onbLastNameLabel,
                            hintText: l10n.onbLastNameHint,
                            controller: _last,
                            focusNode: _lastFocus,
                            errorText: _messageFor(
                              _lastProblem,
                              isFirst: false,
                            ),
                            keyboardType: TextInputType.name,
                            textCapitalization: TextCapitalization.words,
                            autocorrect: false,
                            textInputAction: TextInputAction.done,
                            autofillHints: const <String>[
                              AutofillHints.familyName,
                            ],
                            onSubmitted: (_) => _submit(),
                          ),
                          const SizedBox(height: AppSpacing.md),
                          QTextField(
                            key: const Key('your-name-last-content'),
                            label: l10n.onbSuffixLabel,
                            hintText: l10n.onbSuffixHint,
                            controller: _suffix,
                            errorText: _optionalMessage(_suffixProblem),
                            keyboardType: TextInputType.name,
                            textCapitalization: TextCapitalization.words,
                            autocorrect: false,
                            textInputAction: TextInputAction.done,
                            autofillHints: const <String>[
                              AutofillHints.nameSuffix,
                            ],
                            onSubmitted: (_) => _submit(),
                          ),
                          if (_isReady) ...<Widget>[
                            const SizedBox(height: AppSpacing.md),
                            _ReadyLine(message: l10n.onbYourNameReady),
                          ],
                          const SizedBox(height: AppSpacing.xl),
                          QButton.primary(
                            key: const Key('your-name-primary'),
                            label: l10n.onbContinueAction,
                            onPressed: _submit,
                            icon: Icons.arrow_forward,
                            iconAlignment: IconAlignment.end,
                            analyticsAction: 'continue_from_your_name',
                          ),
                          if (widget.onSignIn != null) ...<Widget>[
                            const SizedBox(height: AppSpacing.xs),
                            Center(
                              child: QPromptLine(
                                key: const Key('your-name-sign-in'),
                                prompt: l10n.onbHaveAccountPrompt,
                                actionLabel: l10n.onbWelcomeSignInAction,
                                onPressed: widget.onSignIn!,
                                analyticsAction: 'sign_in_from_your_name',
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

/// "Required fields completed", with the tick the reference draws beside it.
///
/// **A live region, and one node.** It appears when the form becomes submittable, which is
/// a state change a screen-reader user has no other way to notice — and read as two nodes
/// it would announce a tick and then a sentence.
class _ReadyLine extends StatelessWidget {
  const _ReadyLine({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final QSemanticColors semantic = context.semanticColors;

    return Semantics(
      liveRegion: true,
      label: message,
      excludeSemantics: true,
      child: Row(
        children: <Widget>[
          Icon(
            Icons.check_circle,
            size: AppSizing.iconMd,
            color: semantic.success,
          ),
          const SizedBox(width: AppSpacing.xs),
          Flexible(
            child: Text(
              message,
              style: theme.textTheme.labelMedium?.copyWith(
                color: semantic.success,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
