import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/domain/philippine_mobile.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Asks for a mobile number before the request wizard (FLOW-1).
///
/// Since 10/23 the server refuses to create a client's request without a Philippine mobile
/// number on the profile (`resolveClientUploadPhone`), and nothing in the app asked for one:
/// a client without a number filled every step and was refused at Send with no way to fix
/// it. Web gates its upload form the same way (`ClientUploadPhoneGate`). Miguel's call: a
/// screen of its own before step 1, so nobody fills the wizard and then hits a wall.
///
/// **Saved, then the profile is read again**, and the route's own check decides what comes
/// next: the gate never tells the wizard to open on its own say-so.
class RequestPhoneGate extends ConsumerStatefulWidget {
  const RequestPhoneGate({super.key});

  @override
  ConsumerState<RequestPhoneGate> createState() => _RequestPhoneGateState();
}

class _RequestPhoneGateState extends ConsumerState<RequestPhoneGate> {
  final TextEditingController _number = TextEditingController();
  String? _error;
  bool _saving = false;

  @override
  void dispose() {
    _number.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final AppL10n l10n = context.l10n;
    final String typed = _number.text.trim();
    // The server's rule, applied here so a number it would refuse is never sent.
    final String? e164 = normalizePhilippineMobile(typed);
    if (e164 == null) {
      setState(
        () => _error = typed.isEmpty
            ? l10n.reqPhoneRequired
            : l10n.reqPhoneInvalid,
      );
      return;
    }

    setState(() {
      _error = null;
      _saving = true;
    });
    try {
      await ref.read(profileClientProvider).updatePhone(e164);
      ref.invalidate(currentProfileProvider);
    } on Object catch (error) {
      if (!mounted) return;
      final FailureCopy copy = FailureCopy.of(l10n, FailureMapper.map(error));
      setState(() => _error = copy.body);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Scaffold(
      body: SafeArea(
        child: QFormLayout(
          primaryAction: QButton.primary(
            key: const Key('request-phone-save'),
            label: l10n.reqPhoneSave,
            isLoading: _saving,
            onPressed: _saving ? null : _save,
            analyticsAction: 'request_phone_save',
          ),
          children: <Widget>[
            Align(
              alignment: Alignment.centerLeft,
              child: QBackControl(
                label: l10n.commonBack,
                onPressed: () => context.go(AppRoutes.home),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            Semantics(
              header: true,
              child: Text(
                l10n.reqPhoneTitle,
                key: const Key('request-phone-gate'),
                style: theme.textTheme.headlineMedium,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(l10n.reqPhoneBody, style: theme.textTheme.bodyMedium),
            const SizedBox(height: AppSpacing.lg),
            QTextField(
              key: const Key('request-phone-field'),
              label: l10n.reqPhoneLabel,
              controller: _number,
              hintText: l10n.reqPhoneHint,
              errorText: _error,
              keyboardType: TextInputType.phone,
              textInputAction: TextInputAction.done,
              autofillHints: const <String>[AutofillHints.telephoneNumber],
              autocorrect: false,
              inputFormatters: <TextInputFormatter>[
                FilteringTextInputFormatter.allow(RegExp(r'[\d\s\-()+]')),
                LengthLimitingTextInputFormatter(32),
              ],
              onChanged: (String _) {
                if (_error != null) setState(() => _error = null);
              },
              onSubmitted: (String _) => _save(),
            ),
          ],
        ),
      ),
    );
  }
}
