import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_ien_links.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';

/// Shares a link through the system sheet. A provider so a test can assert the call
/// without a platform channel.
final ienLinkSharerProvider = Provider<Future<void> Function(String url)>(
  (ref) =>
      (url) => SharePlus.instance.share(ShareParams(text: url)),
);

/// The per-signer handoff (IEN-7, PAL-139): one signer at a time, a large QR of their
/// `…/ien-sign` link for the client to scan in the app, next and previous between signers,
/// and the link with copy and share **below** as a backup.
///
/// The notary is face to face with the client, so the QR is the main path. It is drawn black
/// on white at the full readable width regardless of theme, because a scanner needs the
/// contrast; the screen brightness is left alone.
class IenLinkHandoff extends ConsumerStatefulWidget {
  const IenLinkHandoff({
    super.key,
    required this.links,
    this.title,
    this.qrLabel,
    this.lockedText,
  });
  final List<IenSignerLink> links;

  /// Replaces the heading. The notarial-book handoff (IEN-8) reuses this widget with its own
  /// words rather than a second QR view.
  final String? title;

  /// Replaces the QR's spoken label, given the signer's name and role.
  final String Function(String name, String role)? qrLabel;

  /// Replaces the line shown for a signer whose turn has not come.
  final String? lockedText;

  @override
  ConsumerState<IenLinkHandoff> createState() => _IenLinkHandoffState();
}

class _IenLinkHandoffState extends ConsumerState<IenLinkHandoff> {
  int _index = 0;

  String _role(IenLinkRole role) => switch (role) {
    IenLinkRole.principal => context.l10n.enpIenHandoffRoleClient,
    IenLinkRole.witness => context.l10n.enpIenHandoffRoleWitness,
    IenLinkRole.enp => context.l10n.enpIenHandoffRoleNotary,
  };

  Future<void> _copy(String url) async {
    final l10n = context.l10n;
    final messenger = ScaffoldMessenger.maybeOf(context);
    await Clipboard.setData(ClipboardData(text: url));
    messenger
      ?..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(l10n.enpIenHandoffCopied)));
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final theme = Theme.of(context);
    final links = widget.links;
    if (links.isEmpty) return Text(l10n.enpIenHandoffNone);
    final index = _index.clamp(0, links.length - 1);
    final link = links[index];
    final role = _role(link.role);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          header: true,
          child: Text(
            widget.title ?? l10n.enpIenHandoffTitle,
            style: theme.textTheme.titleSmall,
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        Text(
          l10n.enpIenHandoffCount(index + 1, links.length),
          style: theme.textTheme.labelMedium,
        ),
        Text(link.name, style: theme.textTheme.titleMedium),
        Text(role, style: theme.textTheme.bodyMedium),
        const SizedBox(height: AppSpacing.sm),
        if (link.signed)
          Text(l10n.enpIenHandoffSigned(link.name))
        else if (link.locked)
          Text(widget.lockedText ?? l10n.enpIenHandoffLocked)
        else ...[
          LayoutBuilder(
            builder: (context, box) => Center(
              child: IenQrCode(
                key: const ValueKey('ienQr'),
                data: link.url,
                size: box.maxWidth,
                semanticsLabel:
                    widget.qrLabel?.call(link.name, role) ??
                    l10n.enpIenHandoffQrLabel(link.name, role),
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          Semantics(
            header: true,
            child: Text(
              l10n.enpIenHandoffBackup,
              style: theme.textTheme.labelLarge,
            ),
          ),
          SelectableText(link.url, style: theme.textTheme.bodySmall),
          const SizedBox(height: AppSpacing.xs),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () => _copy(link.url),
                  child: Text(l10n.enpIenHandoffCopy),
                ),
              ),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: OutlinedButton(
                  onPressed: () => ref.read(ienLinkSharerProvider)(link.url),
                  child: Text(l10n.enpIenHandoffShare),
                ),
              ),
            ],
          ),
        ],
        if (links.length > 1) ...[
          const SizedBox(height: AppSpacing.sm),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: index > 0
                      ? () => setState(() => _index = index - 1)
                      : null,
                  child: Text(l10n.enpIenHandoffPrevious),
                ),
              ),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: FilledButton(
                  onPressed: index < links.length - 1
                      ? () => setState(() => _index = index + 1)
                      : null,
                  child: Text(l10n.enpIenHandoffNext),
                ),
              ),
            ],
          ),
        ],
      ],
    );
  }
}

/// The QR itself. **Black on white whatever the theme**, because a scanner needs the
/// contrast and a dark-mode inversion would read as nothing. A wrapper rather than a bare
/// `QrImageView` so the encoded [data] is a public field a test can compare to the link.
class IenQrCode extends StatelessWidget {
  const IenQrCode({
    super.key,
    required this.data,
    required this.size,
    required this.semanticsLabel,
  });

  final String data;
  final double size;
  final String semanticsLabel;

  @override
  Widget build(BuildContext context) => Semantics(
    label: semanticsLabel,
    image: true,
    excludeSemantics: true,
    child: QrImageView(
      data: data,
      size: size,
      backgroundColor: AppPalette.white,
      eyeStyle: const QrEyeStyle(
        eyeShape: QrEyeShape.square,
        color: AppSemanticColors.scanInk,
      ),
      dataModuleStyle: const QrDataModuleStyle(
        dataModuleShape: QrDataModuleShape.square,
        color: AppSemanticColors.scanInk,
      ),
      padding: const EdgeInsets.all(AppSpacing.sm),
      semanticsLabel: semanticsLabel,
    ),
  );
}
