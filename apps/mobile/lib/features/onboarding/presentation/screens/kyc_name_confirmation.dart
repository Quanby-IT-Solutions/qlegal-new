import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Confirms the name read from the ID, before the terms step (FLOW-9).
///
/// On `dev`, an account's first passed identity check sets `kycNameReviewRequired`; web
/// shows a dialog that cannot be dismissed, and the platform guard lets exactly one write
/// through before terms: `PUT /profile/me` with the name, which clears the flag. Miguel's
/// call: a screen of its own, like the mobile-number screen (FLOW-1).
///
/// **Saved, then the profile is read again**; the terms route's own check decides what
/// comes next. While the ID's name is still being read (`kycNameCaptureSettled` false)
/// there is nothing to confirm yet, so the screen says so and offers a check.
class KycNameConfirmation extends ConsumerStatefulWidget {
  const KycNameConfirmation({
    super.key,
    required this.profile,
    required this.onSignOut,
  });

  final UserProfile profile;
  final VoidCallback onSignOut;

  @override
  ConsumerState<KycNameConfirmation> createState() =>
      _KycNameConfirmationState();
}

class _KycNameConfirmationState extends ConsumerState<KycNameConfirmation> {
  late final TextEditingController _first = TextEditingController(
    text: widget.profile.firstName ?? '',
  );
  late final TextEditingController _middle = TextEditingController(
    text: widget.profile.middleName ?? '',
  );
  late final TextEditingController _last = TextEditingController(
    text: widget.profile.lastName ?? '',
  );
  String? _firstError;
  String? _lastError;
  String? _error;
  bool _saving = false;

  @override
  void dispose() {
    _first.dispose();
    _middle.dispose();
    _last.dispose();
    super.dispose();
  }

  Future<void> _confirm() async {
    final AppL10n l10n = context.l10n;
    final String first = _first.text.trim();
    final String last = _last.text.trim();
    setState(() {
      _firstError = first.isEmpty ? l10n.kycNameFirstNeeded : null;
      _lastError = last.isEmpty ? l10n.kycNameLastNeeded : null;
      _error = null;
    });
    if (first.isEmpty || last.isEmpty) return;

    setState(() => _saving = true);
    try {
      await ref
          .read(profileClientProvider)
          .updateNameParts(
            firstName: first,
            middleName: _middle.text.trim(),
            lastName: last,
          );
      ref.invalidate(currentProfileProvider);
    } on Object catch (error) {
      if (!mounted) return;
      setState(
        () => _error = FailureCopy.of(l10n, FailureMapper.map(error)).body,
      );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool reading = !widget.profile.kycNameCaptureSettled;

    return Scaffold(
      body: SafeArea(
        child: QFormLayout(
          primaryAction: reading
              ? QButton.primary(
                  key: const Key('kyc-name-check-again'),
                  label: l10n.kycNameCheckAgain,
                  onPressed: () => ref.invalidate(currentProfileProvider),
                  analyticsAction: 'kyc_name_check_again',
                )
              : QButton.primary(
                  key: const Key('kyc-name-confirm'),
                  label: l10n.kycNameConfirm,
                  isLoading: _saving,
                  onPressed: _saving ? null : _confirm,
                  analyticsAction: 'kyc_name_confirm',
                ),
          secondaryAction: QButton.tertiary(
            key: const Key('kyc-name-sign-out'),
            label: l10n.setSignOut,
            // Always available, as on the review screen (MQA-2 F1): leaving is never
            // blocked by a save in flight.
            onPressed: widget.onSignOut,
            fullWidth: true,
            analyticsAction: 'kyc_name_sign_out',
          ),
          children: <Widget>[
            Semantics(
              header: true,
              child: Text(
                reading ? l10n.kycNameReadingTitle : l10n.kycNameTitle,
                key: const Key('kyc-name-title'),
                style: theme.textTheme.headlineMedium,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              reading ? l10n.kycNameReadingBody : l10n.kycNameBody,
              style: theme.textTheme.bodyMedium,
            ),
            if (!reading) ...<Widget>[
              const SizedBox(height: AppSpacing.lg),
              QTextField(
                key: const Key('kyc-name-first'),
                label: l10n.kycNameFirstLabel,
                controller: _first,
                errorText: _firstError,
                textCapitalization: TextCapitalization.words,
                autocorrect: false,
                autofillHints: const <String>[AutofillHints.givenName],
              ),
              const SizedBox(height: AppSpacing.md),
              QTextField(
                key: const Key('kyc-name-middle'),
                label: l10n.kycNameMiddleLabel,
                controller: _middle,
                textCapitalization: TextCapitalization.words,
                autocorrect: false,
                autofillHints: const <String>[AutofillHints.middleName],
              ),
              const SizedBox(height: AppSpacing.md),
              QTextField(
                key: const Key('kyc-name-last'),
                label: l10n.kycNameLastLabel,
                controller: _last,
                errorText: _lastError,
                textCapitalization: TextCapitalization.words,
                autocorrect: false,
                autofillHints: const <String>[AutofillHints.familyName],
              ),
              if (_error case final String message) ...<Widget>[
                const SizedBox(height: AppSpacing.md),
                Text(
                  message,
                  key: const Key('kyc-name-error'),
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.error,
                  ),
                ),
              ],
            ],
          ],
        ),
      ),
    );
  }
}
