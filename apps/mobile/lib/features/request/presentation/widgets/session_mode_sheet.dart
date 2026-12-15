import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';

/// VD-29 — the "Choose your session mode" bottom sheet, opened right after
/// Notarization is tapped on the service sheet. Answers the chosen mode, or null
/// when it is closed by an outside tap, a swipe down or system Back.
Future<SessionMode?> showSessionModeSheet(BuildContext context) {
  return showModalBottomSheet<SessionMode>(
    context: context,
    isScrollControlled: true,
    useRootNavigator: true,
    useSafeArea: true,
    backgroundColor: AppPalette.white,
    barrierColor: Colors.black.withValues(alpha: 0.45),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => const SessionModeSheet(),
  );
}

class SessionModeSheet extends ConsumerStatefulWidget {
  const SessionModeSheet({super.key});

  @override
  ConsumerState<SessionModeSheet> createState() => _SessionModeSheetState();
}

class _SessionModeSheetState extends ConsumerState<SessionModeSheet> {
  /// No preselection: nothing is chosen until the client picks an option.
  SessionMode? _selected;
  bool _saving = false;

  Future<void> _continue() async {
    final SessionMode? mode = _selected;
    if (mode == null || _saving) return;
    _saving = true;
    final RequestDraft draft = await ref.read(
      requestDraftControllerProvider.future,
    );
    // The same record the old mode step wrote.
    RequestDraft next = draft.copyWith(mode: mode);
    // As the old mode step: continuing turns "not asked" into a declined recording.
    if (next.effectivePurpose.asksRecordingFor(mode) &&
        next.clientRecordingRequested == null) {
      next = next.copyWith(clientRecordingRequested: false);
    }
    await ref.read(requestDraftControllerProvider.notifier).record(next);
    if (mounted) Navigator.of(context).pop(mode);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color brand = theme.colorScheme.primary;

    return ConstrainedBox(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.sizeOf(context).height * 0.92,
      ),
      child: Column(
        key: const Key('session-mode-sheet'),
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          const SizedBox(height: 8),
          Container(
            width: 40,
            height: 4,
            decoration: BoxDecoration(
              color: AppSemanticColors.borderSubtle,
              borderRadius: BorderRadius.circular(2),
            ),
          ),
          Flexible(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  Text(
                    l10n.sessionModeTitle,
                    key: const Key('session-mode-heading'),
                    textAlign: TextAlign.center,
                    style: theme.textTheme.titleLarge?.copyWith(
                      color: AppPalette.navy,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 16),
                  for (final SessionMode mode
                      in SessionMode.principalSelectable) ...<Widget>[
                    if (mode != SessionMode.principalSelectable.first)
                      const SizedBox(height: 12),
                    _ModeOption(
                      mode: mode,
                      selected: _selected == mode,
                      onTap: () => setState(() => _selected = mode),
                    ),
                  ],
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
            child: SizedBox(
              height: 56,
              width: double.infinity,
              child: FilledButton(
                key: const Key('session-mode-continue'),
                onPressed: _selected == null
                    ? null
                    : () => unawaited(_continue()),
                style: FilledButton.styleFrom(
                  backgroundColor: brand,
                  foregroundColor: AppPalette.white,
                  disabledBackgroundColor: brand.withValues(alpha: 0.45),
                  disabledForegroundColor: AppPalette.white,
                  shape: const StadiumBorder(),
                  textStyle: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
                ),
                child: Text(l10n.commonContinue),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ModeOption extends StatelessWidget {
  const _ModeOption({
    required this.mode,
    required this.selected,
    required this.onTap,
  });

  final SessionMode mode;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color brand = theme.colorScheme.primary;
    final bool inPerson = mode == SessionMode.inPerson;
    final IconData icon = inPerson
        ? Icons.apartment_outlined
        : Icons.videocam_outlined;
    final String subtitle = inPerson
        ? l10n.sessionModeInPersonSubtitle
        : l10n.sessionModeOnlineSubtitle;

    return Semantics(
      inMutuallyExclusiveGroup: true,
      checked: selected,
      button: true,
      child: Material(
        color: AppPalette.white,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          key: Key('session-mode-card-${mode.name}'),
          borderRadius: BorderRadius.circular(16),
          onTap: onTap,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 150),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: selected ? brand : AppSemanticColors.borderSubtle,
                width: selected ? 2 : 1,
              ),
            ),
            child: Row(
              children: <Widget>[
                Icon(icon, size: 28, color: AppPalette.navy),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        mode.labelOf(l10n),
                        style: theme.textTheme.titleMedium?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        subtitle,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: AppPalette.darkGray.withValues(alpha: 0.75),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                Container(
                  key: Key('session-mode-radio-${mode.name}'),
                  width: 24,
                  height: 24,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    border: Border.all(
                      color: selected ? brand : AppSemanticColors.borderSubtle,
                      width: 2,
                    ),
                  ),
                  child: selected
                      ? Center(
                          child: Container(
                            width: 12,
                            height: 12,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: brand,
                            ),
                          ),
                        )
                      : null,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
