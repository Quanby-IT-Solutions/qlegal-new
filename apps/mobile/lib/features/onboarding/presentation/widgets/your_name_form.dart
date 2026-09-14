import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

typedef YourNameFields = ({
  TextEditingController first,
  TextEditingController middle,
  TextEditingController last,
  TextEditingController suffix,
  FocusNode firstFocus,
  FocusNode lastFocus,
});

typedef YourNameErrors = ({
  String? first,
  String? middle,
  String? last,
  String? suffix,
});

class YourNameForm extends StatelessWidget {
  const YourNameForm({
    super.key,
    required this.fields,
    required this.errors,
    required this.onSubmit,
    required this.onUseGoogle,
    required this.isGoogleBusy,
  });

  final YourNameFields fields;
  final YourNameErrors errors;
  final VoidCallback onSubmit;
  final VoidCallback? onUseGoogle;
  final bool isGoogleBusy;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return QFormLayout(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.xl,
        AppSpacing.xs,
        AppSpacing.xl,
        AppSpacing.xl,
      ),
      primaryAction: QButton.primary(
        key: const Key('your-name-primary'),
        label: l10n.onbContinueAction,
        onPressed: onSubmit,
        icon: Icons.arrow_forward,
        analyticsAction: 'continue_from_your_name',
      ),
      children: <Widget>[
        Text(
          key: const Key('your-name-title'),
          l10n.onbYourNameTitle,
          style: theme.textTheme.headlineSmall,
        ),
        const SizedBox(height: AppSpacing.sm),
        Text(l10n.onbYourNameIntro, style: theme.textTheme.bodyMedium),
        const SizedBox(height: AppSpacing.lg),
        if (onUseGoogle != null) ...<Widget>[
          Center(
            child: GoogleSignInButton(
              onPressed: isGoogleBusy ? null : onUseGoogle,
              isLoading: isGoogleBusy,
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
          label: l10n.onbFirstNameLabel,
          hintText: l10n.onbFirstNameHint,
          controller: fields.first,
          focusNode: fields.firstFocus,
          errorText: errors.first,
          keyboardType: TextInputType.name,
          textCapitalization: TextCapitalization.words,
          autocorrect: false,
          textInputAction: TextInputAction.next,
          autofillHints: const <String>[AutofillHints.givenName],
          onSubmitted: (_) => fields.lastFocus.requestFocus(),
        ),
        const SizedBox.shrink(),
        QTextField(
          label: l10n.onbMiddleNameLabel,
          hintText: l10n.onbMiddleNameHint,
          controller: fields.middle,
          errorText: errors.middle,
          keyboardType: TextInputType.name,
          textCapitalization: TextCapitalization.words,
          autocorrect: false,
          textInputAction: TextInputAction.next,
          autofillHints: const <String>[AutofillHints.middleName],
        ),
        const SizedBox.shrink(),
        QTextField(
          label: l10n.onbLastNameLabel,
          hintText: l10n.onbLastNameHint,
          controller: fields.last,
          focusNode: fields.lastFocus,
          errorText: errors.last,
          keyboardType: TextInputType.name,
          textCapitalization: TextCapitalization.words,
          autocorrect: false,
          textInputAction: TextInputAction.done,
          autofillHints: const <String>[AutofillHints.familyName],
          onSubmitted: (_) => onSubmit(),
        ),
        const SizedBox.shrink(),
        QTextField(
          label: l10n.onbSuffixLabel,
          hintText: l10n.onbSuffixHint,
          controller: fields.suffix,
          errorText: errors.suffix,
          keyboardType: TextInputType.name,
          textCapitalization: TextCapitalization.words,
          autocorrect: false,
          textInputAction: TextInputAction.done,
          autofillHints: const <String>[AutofillHints.nameSuffix],
          onSubmitted: (_) => onSubmit(),
        ),
        const SizedBox.shrink(),
        QGuidanceSlot(
          key: const Key('your-name-last-content'),
          message: l10n.onbNameLegalNote,
          tone: QCardTone.tinted,
        ),
        const SizedBox(height: AppSpacing.sm),
      ],
    );
  }
}
