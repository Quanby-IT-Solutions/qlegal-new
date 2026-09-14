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

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(
      AppSpacing.sm,
      AppSpacing.xs,
      AppSpacing.xl,
      0,
    ),
    child: Row(
      children: <Widget>[
        QBackControl(label: context.l10n.commonBack, onPressed: onBack),
        const SizedBox(width: AppSpacing.xs),
        Expanded(
          child: QStepProgressBar(
            currentStep: 5,
            totalSteps: 10,
            stepLabel: context.l10n.onbStepYourEmail,
            showStepLabel: false,
          ),
        ),
      ],
    ),
  );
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
