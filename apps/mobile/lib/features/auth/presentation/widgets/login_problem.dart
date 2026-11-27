import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// A persistent, screen-reader-announced explanation for a refused sign-in.
///
/// **It brings itself into view when it appears** (MQA-13 F). At 200% text on a small
/// phone it is drawn below the fold, so a refusal sent from the keyboard left the screen
/// looking unchanged. Each attempt clears the reason first, so every refusal mounts a
/// fresh card and scrolls again.
class LoginProblem extends StatefulWidget {
  const LoginProblem({super.key, required this.title, required this.body});

  final String title;
  final String body;

  @override
  State<LoginProblem> createState() => _LoginProblemState();
}

class _LoginProblemState extends State<LoginProblem> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _bringIntoView());
  }

  /// Brings the whole card up from below the fold, then makes sure its title is not
  /// pushed off the top: a card taller than the space left keeps its first line, which
  /// names the problem. When the card already fits, neither step moves the page.
  Future<void> _bringIntoView() async {
    if (!mounted) return;
    final Duration duration = MediaQuery.of(context).disableAnimations
        ? Duration.zero
        : const Duration(milliseconds: 250);
    for (final ScrollPositionAlignmentPolicy policy
        in <ScrollPositionAlignmentPolicy>[
          ScrollPositionAlignmentPolicy.keepVisibleAtEnd,
          ScrollPositionAlignmentPolicy.keepVisibleAtStart,
        ]) {
      if (!mounted) return;
      await Scrollable.ensureVisible(
        context,
        alignmentPolicy: policy,
        duration: duration,
        curve: Curves.easeOut,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final String title = widget.title;
    final String body = widget.body;
    final ThemeData theme = Theme.of(context);
    final ColorScheme colors = theme.colorScheme;
    return Semantics(
      liveRegion: true,
      container: true,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(AppSpacing.md),
        decoration: BoxDecoration(
          color: colors.errorContainer,
          borderRadius: AppRadius.mdAll,
          border: Border.all(color: colors.error, width: AppSizing.borderWidth),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(title, style: theme.textTheme.titleSmall),
            const SizedBox(height: AppSpacing.xxs),
            Text(body, style: theme.textTheme.bodySmall),
          ],
        ),
      ),
    );
  }
}
