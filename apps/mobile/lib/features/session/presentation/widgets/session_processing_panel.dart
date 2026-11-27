import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Compact, honest progress for the server-owned work after a session ends.
class SessionProcessingPanel extends StatelessWidget {
  const SessionProcessingPanel({
    super.key,
    required this.signedLabel,
    required this.preparingLabel,
    required this.readyLabel,
    this.isDocumentReady = false,
  });

  final String signedLabel;
  final String preparingLabel;
  final String readyLabel;

  /// Whether the sealed document is already on the phone. Before 2026-11-02 the second
  /// row had no such state and spun "Getting your notarised document…" for as long as the
  /// screen stayed open, beside the View and Download it was waiting for.
  final bool isDocumentReady;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return QCard(
      key: const Key('session-processing-checklist'),
      child: Column(
        children: <Widget>[
          _ProcessingRow(
            key: const Key('session-processing-signed'),
            icon: QIcon(QIcons.success, color: context.semanticColors.success),
            label: signedLabel,
          ),
          Divider(color: theme.colorScheme.outlineVariant),
          if (isDocumentReady)
            _ProcessingRow(
              key: const Key('session-processing-ready'),
              icon: QIcon(
                QIcons.success,
                color: context.semanticColors.success,
              ),
              label: readyLabel,
            )
          else
            _ProcessingRow(
              key: const Key('session-processing-preparing'),
              icon: SizedBox.square(
                dimension: AppSizing.iconMd,
                child: CircularProgressIndicator(
                  strokeWidth: AppSizing.borderWidthSelected,
                  color: theme.colorScheme.primary,
                ),
              ),
              label: preparingLabel,
            ),
        ],
      ),
    );
  }
}

class _ProcessingRow extends StatelessWidget {
  const _ProcessingRow({super.key, required this.icon, required this.label});

  final Widget icon;
  final String label;

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          ExcludeSemantics(child: icon),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Text(label, style: Theme.of(context).textTheme.bodyMedium),
          ),
        ],
      ),
    ),
  );
}
