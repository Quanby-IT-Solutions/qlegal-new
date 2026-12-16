import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_ien_links.dart';
import 'package:mobile/features/enp/presentation/ien/ien_strings.dart';
import 'package:mobile/features/enp/presentation/ien/ien_widgets.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_controller.dart';
import 'package:mobile/shared/widgets/widgets.dart';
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
/// and the link with copy and share **below** as a backup, then who has signed.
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
    this.subtitle,
    this.showHeading = true,
  });
  final List<IenSignerLink> links;

  /// Replaces the heading. The notarial-book handoff (IEN-8) reuses this widget with its own
  /// words rather than a second QR view.
  final String? title;

  /// Replaces the QR's spoken label, given the signer's name and role.
  final String Function(String name, String role)? qrLabel;

  /// Replaces the line shown for a signer whose turn has not come.
  final String? lockedText;

  /// A line after the role on the signer card, such as the document's title.
  final String? subtitle;

  /// The full screen draws its own app bar title, so it leaves the heading out.
  final bool showHeading;

  @override
  ConsumerState<IenLinkHandoff> createState() => _IenLinkHandoffState();
}

class _IenLinkHandoffState extends ConsumerState<IenLinkHandoff> {
  AppL10n get l10n => context.l10n;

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
    final (
      String pillText,
      IenCalloutTone pillTone,
      IconData pillIcon,
    ) = link.signed
        ? (
            IenStrings.handoffSignedPill(l10n),
            IenCalloutTone.success,
            Icons.check_circle_outline,
          )
        : link.locked
        ? (
            IenStrings.handoffWaiting(l10n),
            IenCalloutTone.warning,
            Icons.lock_outline,
          )
        : (
            IenStrings.handoffWaitingToSign(l10n),
            IenCalloutTone.info,
            Icons.schedule,
          );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (widget.showHeading) ...[
          Semantics(
            header: true,
            child: Text(
              widget.title ?? l10n.enpIenHandoffTitle,
              style: theme.textTheme.titleSmall,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
        ],
        Row(
          children: [
            Expanded(
              child: Text(
                l10n.enpIenHandoffCount(index + 1, links.length),
                style: theme.textTheme.labelLarge?.copyWith(
                  color: AppSemanticColors.textBody,
                ),
              ),
            ),
            IenPill(label: pillText, tone: pillTone, icon: pillIcon),
          ],
        ),
        const SizedBox(height: AppSpacing.xs),
        QSoftCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  CircleAvatar(
                    radius: 24,
                    backgroundColor: AppPalette.navy,
                    child: ExcludeSemantics(
                      child: Text(
                        ienInitials(link.name),
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: AppPalette.white,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          link.name,
                          style: theme.textTheme.titleMedium?.copyWith(
                            color: AppPalette.navy,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        Text(
                          widget.subtitle == null
                              ? role
                              : '$role · ${widget.subtitle}',
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: AppSemanticColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
              if (link.signed)
                IenCallout(
                  text: l10n.enpIenHandoffSigned(link.name),
                  tone: IenCalloutTone.success,
                )
              else if (link.locked)
                IenCallout(
                  text: widget.lockedText ?? l10n.enpIenHandoffLocked,
                  tone: IenCalloutTone.warning,
                )
              else ...[
                DecoratedBox(
                  decoration: BoxDecoration(
                    color: AppPalette.white,
                    borderRadius: BorderRadius.circular(AppRadius.card - 6),
                  ),
                  child: LayoutBuilder(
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
                ),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  IenStrings.handoffScan(l10n),
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: AppSemanticColors.textSecondary,
                  ),
                ),
              ],
              if (links.length > 1) ...[
                const SizedBox(height: AppSpacing.sm),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: index > 0
                            ? () => setState(() => _index = index - 1)
                            : null,
                        icon: const Icon(Icons.chevron_left),
                        label: Text(l10n.enpIenHandoffPrevious),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.xs),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: index < links.length - 1
                            ? () => setState(() => _index = index + 1)
                            : null,
                        iconAlignment: IconAlignment.end,
                        icon: const Icon(Icons.chevron_right),
                        label: Text(l10n.enpIenHandoffNext),
                      ),
                    ),
                  ],
                ),
              ],
            ],
          ),
        ),
        if (!link.signed && !link.locked) ...[
          IenSectionLabel(l10n.enpIenHandoffBackup),
          QSoftCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SelectableText(link.url, style: theme.textTheme.bodySmall),
                const SizedBox(height: AppSpacing.xs),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () => _copy(link.url),
                        icon: const Icon(Icons.copy_outlined, size: 18),
                        label: Text(l10n.enpIenHandoffCopy),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.xs),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () =>
                            ref.read(ienLinkSharerProvider)(link.url),
                        icon: const Icon(Icons.share_outlined, size: 18),
                        label: Text(l10n.enpIenHandoffShare),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
        if (links.length > 1) ...[
          IenSectionLabel(IenStrings.handoffWhoSigned(l10n)),
          QSoftGroup(
            dividerInset: AppSpacing.md,
            children: [
              for (final other in links)
                Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.md,
                    vertical: AppSpacing.sm,
                  ),
                  child: Semantics(
                    container: true,
                    label:
                        '${other.name}, ${other.signed ? IenStrings.handoffSignedPill(l10n) : IenStrings.handoffWaiting(l10n)}',
                    excludeSemantics: true,
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                other.name,
                                style: theme.textTheme.titleSmall?.copyWith(
                                  color: AppPalette.navy,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              if (other.locked && !identical(other, link))
                                Text(
                                  widget.lockedText ?? l10n.enpIenHandoffLocked,
                                  style: theme.textTheme.bodySmall?.copyWith(
                                    color: AppSemanticColors.textSecondary,
                                  ),
                                ),
                            ],
                          ),
                        ),
                        if (other.locked)
                          const Icon(Icons.lock_outline, size: 20)
                        else
                          IenPill(
                            label: other.signed
                                ? IenStrings.handoffSignedPill(l10n)
                                : IenStrings.handoffWaiting(l10n),
                            tone: other.signed
                                ? IenCalloutTone.success
                                : IenCalloutTone.warning,
                            icon: other.signed
                                ? Icons.check
                                : Icons.hourglass_empty,
                          ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ],
      ],
    );
  }
}

/// The handoff on its own full screen (spec §4.17 screen 4): back, "Hand over the sign
/// link", the signer card with the QR, the backup link and who has signed. No action
/// footer: it is navigation only. While it is open it asks [loadLinks] on a timer so a
/// client signing on their own phone turns the roster to Signed.
class IenLinkHandoffScreen extends ConsumerStatefulWidget {
  const IenLinkHandoffScreen({
    super.key,
    required this.links,
    this.loadLinks,
    this.title,
    this.qrLabel,
    this.lockedText,
    this.subtitle,
  });

  final List<IenSignerLink> links;

  /// Reads the signers again. Null keeps [links] as given.
  final Future<List<IenSignerLink>> Function()? loadLinks;
  final String? title;
  final String Function(String name, String role)? qrLabel;
  final String? lockedText;
  final String? subtitle;

  @override
  ConsumerState<IenLinkHandoffScreen> createState() =>
      _IenLinkHandoffScreenState();
}

class _IenLinkHandoffScreenState extends ConsumerState<IenLinkHandoffScreen> {
  AppL10n get l10n => context.l10n;

  late List<IenSignerLink> _links = widget.links;
  Timer? _timer;
  bool _reading = false;

  @override
  void initState() {
    super.initState();
    if (widget.loadLinks != null) {
      _timer = Timer.periodic(
        ref.read(ienSignPollIntervalProvider),
        (_) => unawaited(_read()),
      );
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _read() async {
    final load = widget.loadLinks;
    if (load == null || _reading || !mounted) return;
    _reading = true;
    try {
      final next = await load();
      if (mounted && next.isNotEmpty) setState(() => _links = next);
    } on Object {
      // A failed read changes nothing; the next tick asks again.
    } finally {
      _reading = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return Scaffold(
      backgroundColor: Theme.of(context).colorScheme.surface,
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xs,
                AppSpacing.xs,
                AppSpacing.md,
                AppSpacing.xs,
              ),
              child: QPageHeader.pushed(
                title: widget.title ?? l10n.enpIenHandoffTitle,
                onBack: () => Navigator.of(context).maybePop(),
              ),
            ),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: QReadableWidth(
                  child: IenLinkHandoff(
                    links: _links,
                    title: widget.title,
                    qrLabel: widget.qrLabel,
                    lockedText: widget.lockedText,
                    subtitle: widget.subtitle,
                    showHeading: false,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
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
