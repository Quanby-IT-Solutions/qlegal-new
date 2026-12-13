import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// How many people sign, whether the client is one of them, and the session length the
/// client asks for (web's upload form). The notary names the other signers on the quote.
class RequestSigningOptions extends StatelessWidget {
  const RequestSigningOptions({
    super.key,
    required this.draft,
    required this.onChanged,
    required this.asksSessionLength,
  });

  final RequestDraft draft;
  final ValueChanged<RequestDraft> onChanged;

  /// Only a video session has a length to ask for.
  final bool asksSessionLength;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final int count = draft.signerCount;
    final int minutes =
        draft.sessionMinutes ?? RequestDraft.defaultSessionMinutes;

    return QCard(
      tone: QCardTone.tinted,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text(l10n.reqSignersTitle, style: theme.textTheme.titleSmall),
          const SizedBox(height: AppSpacing.xxs),
          Text(l10n.reqSignersHelp, style: theme.textTheme.bodySmall),
          Row(
            children: <Widget>[
              IconButton(
                key: const Key('request-signers-less'),
                tooltip: l10n.reqSignersFewer,
                onPressed: count > 1
                    ? () => onChanged(draft.copyWith(signerCount: count - 1))
                    : null,
                icon: const Icon(Icons.remove),
              ),
              Expanded(
                child: Text(
                  l10n.reqSignersCount(count),
                  key: const Key('request-signers-count'),
                  textAlign: TextAlign.center,
                ),
              ),
              IconButton(
                key: const Key('request-signers-more'),
                tooltip: l10n.reqSignersMore,
                onPressed: count < RequestDraft.maxSigners
                    ? () => onChanged(draft.copyWith(signerCount: count + 1))
                    : null,
                icon: const Icon(Icons.add),
              ),
            ],
          ),
          // The tile paints its ink on the nearest Material, which the tinted card hides.
          Material(
            type: MaterialType.transparency,
            child: CheckboxListTile(
              key: const Key('request-signers-not-me'),
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              title: Text(
                l10n.reqSignersNotMe,
                style: theme.textTheme.bodyMedium,
              ),
              value: draft.requesterNotSigner,
              onChanged: (bool? value) =>
                  onChanged(draft.copyWith(requesterNotSigner: value ?? false)),
            ),
          ),
          if (asksSessionLength) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Text(l10n.reqSessionLengthTitle, style: theme.textTheme.titleSmall),
            const SizedBox(height: AppSpacing.xxs),
            Wrap(
              spacing: AppSpacing.sm,
              runSpacing: AppSpacing.xs,
              children: <Widget>[
                for (final int option in RequestDraft.sessionMinuteOptions)
                  ChoiceChip(
                    key: Key('request-session-$option'),
                    label: Text(l10n.reqSessionLengthOption(option)),
                    selected: minutes == option,
                    onSelected: (_) =>
                        onChanged(draft.copyWith(sessionMinutes: option)),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
