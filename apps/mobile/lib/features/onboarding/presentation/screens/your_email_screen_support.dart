part of 'your_email_screen.dart';

class _PasswordVisibilityControl extends StatelessWidget {
  const _PasswordVisibilityControl({
    required this.obscure,
    required this.onPressed,
  });

  final bool obscure;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final String label = obscure
        ? context.l10n.onbPasswordShow
        : context.l10n.onbPasswordHide;
    return Semantics(
      container: true,
      button: true,
      label: label,
      onTap: onPressed,
      excludeSemantics: true,
      child: IconButton(
        tooltip: label,
        icon: Icon(obscure ? Icons.visibility_off : Icons.visibility),
        onPressed: onPressed,
      ),
    );
  }
}

class _YourEmailHeader extends StatelessWidget {
  const _YourEmailHeader({required this.onBack});

  final VoidCallback onBack;

  /// The second screen of the create-your-account phase. See [QStepDots] on why the header
  /// counts four while the funnel counts ten.
  static const int phaseStep = 2;
  static const int phaseLength = 4;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    return SizedBox(
      width: double.infinity,
      child: Wrap(
        alignment: WrapAlignment.spaceBetween,
        crossAxisAlignment: WrapCrossAlignment.center,
        runSpacing: AppSpacing.xs,
        children: <Widget>[
          Row(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              QBackControl(
                label: l10n.commonBack,
                onPressed: onBack,
                showLabel: false,
              ),
              const SizedBox(width: AppSpacing.xxs),
              QBrandLockup(
                height: AppSizing.brandLockupHeight,
                semantics: QImageSemantics.informative(l10n.appTitle),
              ),
            ],
          ),
          QStepDots(
            currentStep: phaseStep,
            totalSteps: phaseLength,
            label: l10n.onbAccountPhase(phaseStep, phaseLength),
            semanticLabel: l10n.onbAccountPhaseSpoken(phaseStep, phaseLength),
          ),
        ],
      ),
    );
  }
}

class _AlreadyRegistered extends StatelessWidget {
  const _AlreadyRegistered({required this.email, required this.onSignIn});

  final String email;
  final VoidCallback onSignIn;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QReadableWidth(
      child: Semantics(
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
      ),
    );
  }
}

/// The live password rules card the reference draws under the fields.
///
/// **Two rules, not the reference's five.** See [YourEmailScreen] for why: the other four
/// are not enforced by the account system, and a card that marks a usable password as
/// failing is worse than no card.
///
/// **It reports, it does not scold.** Every line is a fact about what is in the boxes right
/// now, so it updates as the user types — unlike the error text below a field, which waits
/// for them to say they are finished.
class _PasswordRules extends StatelessWidget {
  const _PasswordRules({required this.isLongEnough, required this.matches});

  final bool isLongEnough;
  final bool matches;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QCard(
      tone: QCardTone.tinted,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Text(
            l10n.onbPasswordRulesTitle,
            style: theme.textTheme.labelLarge?.copyWith(
              color: theme.colorScheme.secondary,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          _Rule(
            met: isLongEnough,
            text: l10n.onbPasswordRuleLength(PasswordValidator.minLength),
          ),
          const SizedBox(height: AppSpacing.xxs),
          _Rule(met: matches, text: l10n.onbPasswordRuleMatch),
        ],
      ),
    );
  }
}

/// One line of [_PasswordRules].
///
/// **The icon changes shape, not only colour** (SF-07): a tick when met and an outline
/// when not, so the state survives a greyscale render. The spoken label says which it is
/// in words, because a screen reader cannot see either.
class _Rule extends StatelessWidget {
  const _Rule({required this.met, required this.text});

  final bool met;
  final String text;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final QSemanticColors semantic = context.semanticColors;
    final String spoken = met
        ? context.l10n.onbPasswordRuleMetSpoken(text)
        : context.l10n.onbPasswordRuleUnmetSpoken(text);

    return Semantics(
      label: spoken,
      excludeSemantics: true,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(
            met ? Icons.check_circle : Icons.circle_outlined,
            size: AppSizing.iconSm,
            color: met ? semantic.success : theme.colorScheme.onSurfaceVariant,
          ),
          const SizedBox(width: AppSpacing.xs),
          Flexible(
            child: Text(
              text,
              style: theme.textTheme.bodySmall?.copyWith(
                color: met ? semantic.success : theme.colorScheme.onSurface,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// "Your account details are valid!" — the reference's green confirmation.
///
/// A live region: it appears when the form becomes submittable, which is a state change a
/// screen-reader user has no other way to notice.
class _AccountReady extends StatelessWidget {
  const _AccountReady();

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final QSemanticColors semantic = context.semanticColors;
    final AppL10n l10n = context.l10n;

    return Semantics(
      liveRegion: true,
      label: '${l10n.onbAccountValidTitle} ${l10n.onbAccountValidBody}',
      excludeSemantics: true,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: semantic.successContainer,
          borderRadius: AppRadius.cardAll,
          border: Border.all(color: semantic.success),
        ),
        child: Padding(
          padding: AppLayout.cardPadding,
          child: Row(
            children: <Widget>[
              Icon(
                Icons.check_circle,
                size: AppSizing.iconLg,
                color: semantic.success,
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    Text(
                      l10n.onbAccountValidTitle,
                      style: theme.textTheme.labelLarge?.copyWith(
                        color: semantic.success,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    Text(
                      l10n.onbAccountValidBody,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: semantic.success,
                      ),
                    ),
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
