import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/enp_theme.dart';

/// Stands where the actions of a Certified True Copy request would be. The phone has no
/// CTC flow, and the server refuses the ordinary quote and reject for these.
class EnpCtcNote extends StatelessWidget {
  const EnpCtcNote({super.key, this.heading});

  /// The request's reference and stage, when the record at hand carries them.
  final String? heading;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    margin: const EdgeInsets.only(bottom: AppSpacing.sm),
    padding: const EdgeInsets.all(AppSpacing.sm),
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.surfaceContainerLow,
      borderRadius: BorderRadius.circular(AppRadius.control),
      border: Border.all(color: EnpTheme.border),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (heading case final String text)
          Text(text, style: const TextStyle(fontWeight: FontWeight.w600)),
        Text(context.l10n.enpCtcHandledOnWeb),
      ],
    ),
  );
}
