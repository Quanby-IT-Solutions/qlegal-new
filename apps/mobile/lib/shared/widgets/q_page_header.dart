import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_back_control.dart';
import 'package:mobile/shared/widgets/q_screen_header.dart';
import 'package:mobile/shared/widgets/q_single_tap.dart';
import 'package:mobile/shared/widgets/q_tap_target.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';

/// Clean-layout header patterns (spec §1.6): H1 brand, H2 tab title, H3 pushed.
///
/// Prefer these over per-screen header rows so every ENP (and client) page shares one
/// look. Builds on [QScreenHeader] for H1; H2/H3 are the tab and pushed variants.
class QPageHeader extends StatelessWidget {
  const QPageHeader._({
    super.key,
    required this.pattern,
    this.title,
    this.onBack,
    this.backKey,
    this.backLabel,
    this.actions = const <Widget>[],
    this.trailing,
    this.onOpenQchat,
    this.qchatUnread = 0,
    this.onOpenNotifications,
    this.unread = 0,
    this.stepDots,
  });

  /// H1 brand bar — notario.ph lockup + optional QChat / bell (Home).
  factory QPageHeader.brand({
    Key? key,
    QAction? onOpenQchat,
    int qchatUnread = 0,
    QAction? onOpenNotifications,
    int unread = 0,
  }) => QPageHeader._(
    key: key,
    pattern: QPageHeaderPattern.brand,
    onOpenQchat: onOpenQchat,
    qchatUnread: qchatUnread,
    onOpenNotifications: onOpenNotifications,
    unread: unread,
  );

  /// H2 tab-root title — large title left; up to two round 48 dp actions right.
  factory QPageHeader.tab({
    Key? key,
    required String title,
    List<Widget> actions = const <Widget>[],
  }) => QPageHeader._(
    key: key,
    pattern: QPageHeaderPattern.tab,
    title: title,
    actions: actions,
  );

  /// H3 pushed / form — [QBackControl] + 20/600 title; one trailing control (⋯) at most.
  ///
  /// Pass [backKey] when a widget test (or finder) must target the back control
  /// (e.g. `Key('tpl-fill-back')`).
  factory QPageHeader.pushed({
    Key? key,
    required String title,
    required VoidCallback onBack,
    Key? backKey,
    String? backLabel,
    Widget? trailing,
    Widget? stepDots,
  }) => QPageHeader._(
    key: key,
    pattern: QPageHeaderPattern.pushed,
    title: title,
    onBack: onBack,
    backKey: backKey,
    backLabel: backLabel,
    trailing: trailing,
    stepDots: stepDots,
  );

  final QPageHeaderPattern pattern;
  final String? title;
  final VoidCallback? onBack;
  final Key? backKey;
  final String? backLabel;
  final List<Widget> actions;
  final Widget? trailing;
  final QAction? onOpenQchat;
  final int qchatUnread;
  final QAction? onOpenNotifications;
  final int unread;
  final Widget? stepDots;

  @override
  Widget build(BuildContext context) {
    switch (pattern) {
      case QPageHeaderPattern.brand:
        return QScreenHeader(
          onOpenQchat: onOpenQchat,
          qchatUnread: qchatUnread,
          onOpenNotifications: onOpenNotifications,
          unread: unread,
        );
      case QPageHeaderPattern.tab:
        return _TabHeader(title: title!, actions: actions);
      case QPageHeaderPattern.pushed:
        return _PushedHeader(
          title: title!,
          onBack: onBack!,
          backKey: backKey,
          backLabel: backLabel ?? context.l10n.commonBack,
          trailing: trailing,
          stepDots: stepDots,
        );
    }
  }
}

enum QPageHeaderPattern { brand, tab, pushed }

/// Round 48 dp grey icon button used in H2 / H3 headers.
class QHeaderIconButton extends StatelessWidget {
  const QHeaderIconButton({
    super.key,
    required this.icon,
    required this.tooltip,
    required this.onPressed,
    this.selected = false,
  });

  final IconData icon;
  final String tooltip;
  final VoidCallback? onPressed;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    final ColorScheme scheme = Theme.of(context).colorScheme;
    return Semantics(
      button: true,
      label: tooltip,
      excludeSemantics: true,
      child: Material(
        color: selected ? scheme.primaryContainer : scheme.surfaceContainer,
        shape: const CircleBorder(),
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: onPressed,
          child: SizedBox.square(
            dimension: AppSizing.minTouchTarget,
            child: Icon(
              icon,
              color: selected ? scheme.primary : AppPalette.navy,
            ),
          ),
        ),
      ),
    );
  }
}

/// Overflow ⋯ as a round header control wrapping a [PopupMenuButton].
class QHeaderOverflowButton extends StatelessWidget {
  const QHeaderOverflowButton({
    super.key,
    required this.tooltip,
    required this.itemBuilder,
    required this.onSelected,
  });

  final String tooltip;
  final List<PopupMenuEntry<String>> Function(BuildContext) itemBuilder;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    final ColorScheme scheme = Theme.of(context).colorScheme;
    return Material(
      color: scheme.surfaceContainer,
      shape: const CircleBorder(),
      child: QTapTarget(
        child: PopupMenuButton<String>(
          tooltip: tooltip,
          icon: const Icon(Icons.more_horiz, color: AppPalette.navy),
          constraints: const BoxConstraints(
            minWidth: AppSizing.minTouchTarget,
            minHeight: AppSizing.minTouchTarget,
          ),
          onSelected: onSelected,
          itemBuilder: itemBuilder,
        ),
      ),
    );
  }
}

class _TabHeader extends StatelessWidget {
  const _TabHeader({required this.title, required this.actions});

  final String title;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    assert(
      actions.length <= 2,
      'H2 allows at most two round header actions (spec §1.6).',
    );
    final ThemeData theme = Theme.of(context);
    return Row(
      children: <Widget>[
        Expanded(
          child: Semantics(
            header: true,
            child: QWordSafeText(
              title,
              style: theme.textTheme.headlineMedium?.copyWith(
                fontWeight: FontWeight.w700,
                color: AppPalette.navy,
              ),
            ),
          ),
        ),
        for (final (int i, Widget action) in actions.indexed) ...<Widget>[
          if (i > 0) const SizedBox(width: AppSpacing.xs),
          action,
        ],
      ],
    );
  }
}

class _PushedHeader extends StatelessWidget {
  const _PushedHeader({
    required this.title,
    required this.onBack,
    required this.backLabel,
    this.backKey,
    this.trailing,
    this.stepDots,
  });

  final String title;
  final VoidCallback onBack;
  final Key? backKey;
  final String backLabel;
  final Widget? trailing;
  final Widget? stepDots;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      child: Row(
        children: <Widget>[
          QBackControl(
            key: backKey,
            label: backLabel,
            onPressed: onBack,
            showLabel: false,
          ),
          Expanded(
            child: Semantics(
              header: true,
              child: QWordSafeText(
                title,
                maxLines: 2,
                style: theme.textTheme.titleMedium?.copyWith(
                  fontSize: 20,
                  fontWeight: FontWeight.w600,
                  color: AppPalette.navy,
                ),
              ),
            ),
          ),
          if (stepDots != null) ...<Widget>[
            const SizedBox(width: AppSpacing.xs),
            stepDots!,
          ],
          if (trailing != null) ...<Widget>[
            const SizedBox(width: AppSpacing.xs),
            trailing!,
          ],
        ],
      ),
    );
  }
}

/// Day / group kicker above a [QSoftGroup] ("TODAY · 16 DEC").
class QDayKicker extends StatelessWidget {
  const QDayKicker(this.label, {super.key});

  final String label;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(
        top: AppSpacing.md,
        bottom: AppSpacing.xs,
        left: AppSpacing.xs,
      ),
      child: Semantics(
        header: true,
        child: Text(
          label.toUpperCase(),
          style: theme.textTheme.labelMedium?.copyWith(
            color: AppSemanticColors.textSecondary,
            fontWeight: FontWeight.w600,
            letterSpacing: 0.66,
            fontSize: 11,
          ),
        ),
      ),
    );
  }
}

/// Plain section heading on a white detail / form page (spec §1.5 / §2.3).
class QDetailSectionTitle extends StatelessWidget {
  const QDetailSectionTitle(this.title, {super.key});

  final String title;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.xl, bottom: AppSpacing.xs),
      child: Semantics(
        header: true,
        child: Text(
          title,
          style: theme.textTheme.titleMedium?.copyWith(
            color: AppPalette.navy,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
    );
  }
}
