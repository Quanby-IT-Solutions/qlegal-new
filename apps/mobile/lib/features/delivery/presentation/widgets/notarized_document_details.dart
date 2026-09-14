import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class NotarizedDocumentDetails extends StatelessWidget {
  const NotarizedDocumentDetails({super.key, required this.document});

  final NotarizedDocument document;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return _DocumentSection(
      title: l10n.delDetailsHeading,
      lines: <(String, String)>[
        if (document.notaryName != null)
          (l10n.delDetailNotary, document.notaryName!),
        if (document.notarizedAt != null)
          (l10n.delDetailDate, PhFormats.dateLong(document.notarizedAt!)),
        if (document.actNumber != null)
          (l10n.delDetailActNumber, document.actNumber!),
      ],
    );
  }
}

class NotarizedRegisterDetails extends StatelessWidget {
  const NotarizedRegisterDetails({super.key, required this.entry});

  final NotarialRegisterEntry entry;

  @override
  Widget build(BuildContext context) => _DocumentSection(
    title: context.l10n.delRegisterHeading,
    lines: entry.linesOf(context.l10n),
  );
}

class _DocumentSection extends StatelessWidget {
  const _DocumentSection({required this.title, required this.lines});

  final String title;
  final List<(String, String)> lines;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    if (lines.isEmpty) return const SizedBox.shrink();
    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Semantics(
            header: true,
            child: Text(title, style: theme.textTheme.titleMedium),
          ),
          const SizedBox(height: AppSpacing.xs),
          for (final (String label, String value) in lines)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: Semantics(
                label: '$label. $value',
                excludeSemantics: true,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      label,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    Text(value, style: theme.textTheme.bodyMedium),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
