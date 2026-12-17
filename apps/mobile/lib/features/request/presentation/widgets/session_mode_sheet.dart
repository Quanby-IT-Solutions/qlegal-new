import 'dart:async';

import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';

/// VD-29 — the "Choose your session mode" bottom sheet, opened right after
/// Notarization is tapped on the service sheet. Answers the chosen mode, or null
/// when it is closed by an outside tap, a swipe down or system Back.
///
/// With [enp] (an ENP chosen by scanning their invite QR) the sheet shows who the client is
/// booking with, and closing it is never silent: an outside tap, a swipe down, Back or
/// Android's system back asks "Cancel this upload?" first. "Keep going" stays on the sheet;
/// "Cancel upload" answers null, and the caller drops the ENP.
Future<SessionMode?> showSessionModeSheet(
  BuildContext context, {
  SessionModeEnp? enp,
}) {
  return showModalBottomSheet<SessionMode>(
    context: context,
    isScrollControlled: true,
    // The sheet's own drag is replaced by one that asks first (see [SessionModeSheet]):
    // the modal route's drag-to-close pops without consulting PopScope.
    enableDrag: enp == null,
    useRootNavigator: true,
    useSafeArea: true,
    backgroundColor: AppPalette.white,
    barrierColor: Colors.black.withValues(alpha: 0.45),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => SessionModeSheet(enp: enp),
  );
}

/// The ENP a session mode sheet is already booking with.
@immutable
class SessionModeEnp {
  const SessionModeEnp({
    required this.name,
    this.photoUrl,
    this.isLawyer = false,
  });

  final String name;
  final String? photoUrl;
  final bool isLawyer;
}

class SessionModeSheet extends ConsumerStatefulWidget {
  const SessionModeSheet({super.key, this.enp});

  /// Who the client is booking with, when already chosen. Null keeps the plain sheet.
  final SessionModeEnp? enp;

  @override
  ConsumerState<SessionModeSheet> createState() => _SessionModeSheetState();
}

class _SessionModeSheetState extends ConsumerState<SessionModeSheet> {
  /// No preselection: nothing is chosen until the client picks an option.
  SessionMode? _selected;
  bool _saving = false;

  /// How far the sheet has been dragged down, with an [SessionModeSheet.enp].
  double _drag = 0;
  bool _dragging = false;
  bool _confirming = false;

  static const double _dragToAsk = 80;
  static const double _flingToAsk = 700;

  void _onDragUpdate(DragUpdateDetails details) {
    setState(() {
      _dragging = true;
      _drag = (_drag + details.delta.dy).clamp(0, double.infinity);
    });
  }

  void _onDragEnd(DragEndDetails details) {
    final bool ask =
        _drag > _dragToAsk || (details.primaryVelocity ?? 0) > _flingToAsk;
    setState(() {
      _dragging = false;
      _drag = 0;
    });
    if (ask) unawaited(_confirmLeave());
  }

  /// "Cancel this upload?". Keep going stays; Cancel upload closes the sheet with null.
  Future<void> _confirmLeave() async {
    final SessionModeEnp? enp = widget.enp;
    if (enp == null || _confirming || _saving) return;
    _confirming = true;
    final AppL10n l10n = context.l10n;
    final bool? cancel = await showCupertinoModalPopup<bool>(
      context: context,
      builder: (BuildContext popup) => CupertinoActionSheet(
        key: const Key('session-mode-cancel-sheet'),
        title: Text(l10n.enpInviteCancelTitle),
        message: Text(l10n.enpInviteCancelMessage(enp.name)),
        actions: <Widget>[
          CupertinoActionSheetAction(
            key: const Key('session-mode-keep-going'),
            isDefaultAction: true,
            onPressed: () => Navigator.of(popup).pop(false),
            child: Text(l10n.enpInviteKeepGoing),
          ),
          CupertinoActionSheetAction(
            key: const Key('session-mode-cancel-upload'),
            isDestructiveAction: true,
            onPressed: () => Navigator.of(popup).pop(true),
            child: Text(l10n.enpInviteCancelUpload),
          ),
        ],
      ),
    );
    _confirming = false;
    if (cancel == true && mounted) Navigator.of(context).pop();
  }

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
    final SessionModeEnp? enp = widget.enp;

    final Widget sheet = ConstrainedBox(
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
          if (enp != null) _EnpHeader(enp: enp),
          Flexible(
            child: SingleChildScrollView(
              physics: enp == null ? null : const ClampingScrollPhysics(),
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
    if (enp == null) return sheet;

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (bool didPop, Object? _) {
        if (!didPop) unawaited(_confirmLeave());
      },
      child: GestureDetector(
        key: const Key('session-mode-drag'),
        behavior: HitTestBehavior.translucent,
        onVerticalDragUpdate: _onDragUpdate,
        onVerticalDragEnd: _onDragEnd,
        child: AnimatedContainer(
          duration: _dragging
              ? Duration.zero
              : const Duration(milliseconds: 200),
          curve: Curves.easeOut,
          transform: Matrix4.translationValues(0, _drag, 0),
          child: sheet,
        ),
      ),
    );
  }
}

/// "Booking with" the chosen ENP: a small photo tile (or the blue placeholder), the bold
/// name and the role pill.
class _EnpHeader extends StatelessWidget {
  const _EnpHeader({required this.enp});

  final SessionModeEnp enp;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
      child: Row(
        key: const Key('session-mode-enp-header'),
        children: <Widget>[
          ClipRRect(
            key: const Key('session-mode-enp-avatar'),
            borderRadius: BorderRadius.circular(12),
            child: SizedBox.square(
              dimension: 44,
              child: DirectoryPhotoFill(url: enp.photoUrl),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Text(
                  l10n.sessionModeBookingWith,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: AppPalette.darkGray.withValues(alpha: 0.7),
                  ),
                ),
                const SizedBox(height: 2),
                Row(
                  children: <Widget>[
                    Flexible(
                      child: Text(
                        enp.name,
                        key: const Key('session-mode-enp-name'),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    DirectoryRolePill(isLawyer: enp.isLawyer),
                  ],
                ),
              ],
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
