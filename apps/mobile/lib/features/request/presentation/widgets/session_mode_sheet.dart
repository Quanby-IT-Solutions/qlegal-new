import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';

/// VD-29 B — "Choose your session mode", drawn in the same top sheet as the service picker.
class SessionModeSheetContent extends ConsumerWidget {
  const SessionModeSheetContent({
    super.key,
    required this.topInset,
    required this.onBack,
    required this.onClose,
    required this.onContinue,
  });

  final double topInset;
  final VoidCallback onBack;
  final VoidCallback onClose;
  final VoidCallback onContinue;

  static const double sheetFraction = 0.63;

  /// The gap under the sheet (40) plus the Continue pill (56).
  static const double belowSheetHeight = 96;

  Future<void> _choose(WidgetRef ref, SessionMode mode) async {
    final RequestDraft draft = await ref.read(
      requestDraftControllerProvider.future,
    );
    // The same record the wizard's mode step writes.
    await ref
        .read(requestDraftControllerProvider.notifier)
        .record(draft.copyWith(mode: mode));
  }

  Future<void> _continue(WidgetRef ref) async {
    final RequestDraft draft = await ref.read(
      requestDraftControllerProvider.future,
    );
    // As the wizard's mode step: continuing turns "not asked" into a declined recording.
    if (draft.effectivePurpose.asksRecordingFor(draft.mode) &&
        draft.clientRecordingRequested == null) {
      await ref
          .read(requestDraftControllerProvider.notifier)
          .record(draft.copyWith(clientRecordingRequested: false));
    }
    onContinue();
  }

  Widget _circleButton({
    required Key key,
    required IconData icon,
    required String label,
    required VoidCallback onTap,
  }) {
    return Semantics(
      button: true,
      label: label,
      child: Material(
        color: AppPalette.white.withValues(alpha: 0.85),
        shape: const CircleBorder(),
        child: InkWell(
          key: key,
          customBorder: const CircleBorder(),
          onTap: onTap,
          child: SizedBox(
            width: 40,
            height: 40,
            child: Icon(icon, color: AppPalette.navy),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color brand = theme.colorScheme.primary;
    final double screenHeight = MediaQuery.sizeOf(context).height;
    final RequestDraft draft =
        ref.watch(requestDraftControllerProvider).value ?? const RequestDraft();
    final SessionMode? selected = draft.mode;
    final bool canContinue =
        selected != null &&
        draft.effectivePurpose.selectableModes.contains(selected);

    // The keyboard shrinks the area under the sheet, so the sheet gives up height
    // rather than pushing the Continue button past the bottom (VD-29 keyboard fix).
    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints constraints) {
        final double preferred = screenHeight * sheetFraction;
        final double room = constraints.maxHeight.isFinite
            ? constraints.maxHeight - belowSheetHeight
            : preferred;
        final double sheetHeight = math.max(0, math.min(preferred, room));
        return Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Container(
              key: const Key('session-mode-sheet'),
              height: sheetHeight,
              width: double.infinity,
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: <Color>[
                    brand,
                    AppPalette.white,
                    const Color(0xFFDCEBFF),
                  ],
                  stops: const <double>[0, 0.5, 1],
                ),
                borderRadius: const BorderRadius.vertical(
                  bottom: Radius.circular(28),
                ),
                boxShadow: <BoxShadow>[
                  BoxShadow(
                    color: AppPalette.navy.withValues(alpha: 0.12),
                    blurRadius: 24,
                    offset: const Offset(0, 8),
                  ),
                ],
              ),
              child: Padding(
                padding: EdgeInsets.fromLTRB(20, topInset + 8, 20, 24),
                // When the keyboard shortens the sheet, lay the content out at its
                // normal height and scale it down to fit, so nothing overflows.
                child: LayoutBuilder(
                  builder: (BuildContext context, BoxConstraints inner) {
                    final double design = preferred - (topInset + 8) - 24;
                    final double contentHeight = inner.maxHeight.isFinite
                        ? math.max(inner.maxHeight, design)
                        : design;
                    return FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: Alignment.topCenter,
                      child: SizedBox(
                        width: inner.maxWidth,
                        height: contentHeight,
                        child: Column(
                          children: <Widget>[
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: <Widget>[
                                _circleButton(
                                  key: const Key('session-mode-back'),
                                  icon: Icons.arrow_back,
                                  label: l10n.commonBack,
                                  onTap: onBack,
                                ),
                                _circleButton(
                                  key: const Key('session-mode-close'),
                                  icon: Icons.close,
                                  label: l10n.serviceSelectClose,
                                  onTap: onClose,
                                ),
                              ],
                            ),
                            const Spacer(),
                            Semantics(
                              header: true,
                              child: Column(
                                key: const Key('session-mode-heading'),
                                children: <Widget>[
                                  Text(
                                    l10n.sessionModeTitleLine1,
                                    textAlign: TextAlign.center,
                                    style: theme.textTheme.headlineLarge
                                        ?.copyWith(
                                          color: AppPalette.navy,
                                          fontWeight: FontWeight.w700,
                                        ),
                                  ),
                                  Text(
                                    l10n.sessionModeTitleLine2,
                                    textAlign: TextAlign.center,
                                    style: theme.textTheme.headlineLarge
                                        ?.copyWith(
                                          color: AppPalette.navy.withValues(
                                            alpha: 0.6,
                                          ),
                                          fontWeight: FontWeight.w400,
                                        ),
                                  ),
                                ],
                              ),
                            ),
                            const Spacer(),
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                for (final SessionMode mode
                                    in SessionMode
                                        .principalSelectable) ...<Widget>[
                                  if (mode !=
                                      SessionMode.principalSelectable.first)
                                    const SizedBox(width: 12),
                                  Expanded(
                                    child: _ModeCard(
                                      mode: mode,
                                      selected: selected == mode,
                                      onTap: () =>
                                          unawaited(_choose(ref, mode)),
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
              ),
            ),
            const SizedBox(height: 40),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 24),
              child: SizedBox(
                width: double.infinity,
                height: 56,
                child: FilledButton(
                  key: const Key('session-mode-continue'),
                  onPressed: canContinue
                      ? () => unawaited(_continue(ref))
                      : null,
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
        );
      },
    );
  }
}

class _ModeCard extends StatelessWidget {
  const _ModeCard({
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
        ? Icons.location_on_outlined
        : Icons.videocam_outlined;
    final String subtitle = inPerson
        ? l10n.sessionModeInPersonSubtitle
        : l10n.sessionModeOnlineSubtitle;

    return Semantics(
      button: true,
      selected: selected,
      child: AspectRatio(
        aspectRatio: 1 / 1.1,
        child: Material(
          color: AppPalette.white.withValues(alpha: 0.72),
          borderRadius: BorderRadius.circular(16),
          child: InkWell(
            key: Key('session-mode-card-${mode.name}'),
            borderRadius: BorderRadius.circular(16),
            onTap: onTap,
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 150),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: selected ? brand : AppSemanticColors.borderSubtle,
                  width: selected ? 2 : 1,
                ),
              ),
              // The test font is wider than the app's, so scale the card content down
              // only when it would not fit; on a device it stays at full size.
              child: LayoutBuilder(
                builder: (BuildContext context, BoxConstraints constraints) =>
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: Alignment.centerLeft,
                      child: SizedBox(
                        width: constraints.maxWidth,
                        child: ConstrainedBox(
                          constraints: BoxConstraints(
                            minHeight: constraints.maxHeight,
                          ),
                          child: IntrinsicHeight(
                            child: Stack(
                              children: <Widget>[
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: <Widget>[
                                    Icon(
                                      icon,
                                      size: 28,
                                      color: AppPalette.navy,
                                    ),
                                    const SizedBox(height: 24),
                                    Text(
                                      mode.labelOf(l10n),
                                      style: theme.textTheme.titleMedium
                                          ?.copyWith(
                                            color: AppPalette.navy,
                                            fontWeight: FontWeight.w700,
                                          ),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      subtitle,
                                      style: theme.textTheme.bodyMedium
                                          ?.copyWith(
                                            color: AppPalette.darkGray
                                                .withValues(alpha: 0.75),
                                          ),
                                    ),
                                  ],
                                ),
                                if (selected)
                                  Positioned(
                                    top: 0,
                                    right: 0,
                                    child: Container(
                                      key: Key(
                                        'session-mode-check-${mode.name}',
                                      ),
                                      width: 28,
                                      height: 28,
                                      decoration: BoxDecoration(
                                        color: brand,
                                        shape: BoxShape.circle,
                                      ),
                                      child: const Icon(
                                        Icons.check,
                                        size: 18,
                                        color: AppPalette.white,
                                      ),
                                    ),
                                  )
                                else if (inPerson)
                                  const Positioned(
                                    top: 0,
                                    right: 0,
                                    child: Icon(
                                      Icons.person_outline,
                                      size: 24,
                                      color: AppPalette.navy,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
