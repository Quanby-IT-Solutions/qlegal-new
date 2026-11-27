import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_button.dart';
import 'package:mobile/shared/widgets/q_card.dart';

/// The password that opens the sealed notarized PDF (`WN-244`, FR-DEL-02).
///
/// **A sealed document nobody can open is not delivered.** DocOnChain locks the notarised
/// PDF, so the viewer the system sheet opens asks for a password — and the only place it
/// appeared was the notary's registry on the web, which a client has no route to.
///
/// **Built once, consumed twice.** Both places a client meets the sealed file need it: the
/// document preview reached from the list, and the live session, where the act finishes and
/// the signer asks for their document without leaving. Two panels would be two chances for
/// the copy and the behaviour to drift, which is the rule D-02 §2 already states.
///
/// `SelectableText` as well as a copy button, the pairing the verification reference
/// settled on: a password read aloud or typed into a second device is not always heading
/// for a paste.
class QDocumentPasswordPanel extends StatelessWidget {
  const QDocumentPasswordPanel({
    required this.password,
    required this.copied,
    required this.onCopy,
    super.key,
  });

  /// The password itself. Callers pass only a non-blank one.
  final String password;

  /// Whether it is already on the clipboard, which changes what the panel says next.
  final bool copied;

  final Future<void> Function() onCopy;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Semantics(
            header: true,
            child: Text(
              l10n.docPreviewPasswordHeading,
              style: theme.textTheme.titleMedium,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          SelectableText(password, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xs),
          Text(
            copied
                ? l10n.docPreviewPasswordCopied
                : l10n.docPreviewPasswordBody,
            style: theme.textTheme.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.md),
          QButton.secondary(
            label: l10n.docPreviewPasswordCopy,
            icon: Icons.copy_outlined,
            onPressed: onCopy,
            analyticsAction: 'preview_copy_password',
          ),
        ],
      ),
    );
  }
}
