import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';
import 'package:mobile/features/delivery/domain/verification_outcome.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The notarized document view (DEL-1, FR-DEL-02..05, NFR-OFF-04).
class NotarizedDocumentScreen extends StatelessWidget {
  const NotarizedDocumentScreen({
    super.key,
    required this.document,
    required this.onCopyCode,
    required this.onCheckNow,
    required this.onDownload,
    required this.onShare,
    required this.onBack,
    this.verification,
    this.isChecking = false,
    this.isOffline = false,
    this.isDownloadAvailable = true,
    this.isShareAvailable = true,
    this.justCopied = false,
    this.showSigningNotice = false,
  });

  final NotarizedDocument document;
  final VoidCallback onCopyCode;
  final VoidCallback onCheckNow;
  final VoidCallback onDownload;
  final VoidCallback onShare;
  final VoidCallback onBack;

  /// The last check's answer, or null if none has been made this visit.
  final VerificationResult? verification;
  final bool isChecking;
  final bool isOffline;
  final bool isDownloadAvailable;
  final bool isShareAvailable;

  /// Whether to show the copy confirmation (SF-25).
  final bool justCopied;

  /// Whether to name the signing branch of this shared surface (SGN-1, blocked on #24).
  final bool showSigningNotice;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    // SEC-06: `document_preview` covers "DOC-3 preview; DEL-1 notarized copy" and this is
    // the DEL-1 half. It was declared blocked on Android and applied by nothing; see
    // PAL-25 F1.
    return QProtectedSurface(
      surfaceId: 'document_preview',
      child: QAnalyticsStep(
        flow: 'delivery',
        step: 'notarized_document',
        index: 2,
        count: 2,
        child: Material(
          type: MaterialType.transparency,
          child: SafeArea(
            bottom: false,
            child: SingleChildScrollView(
              padding: AppLayout.pagePadding,
              child: QReadableWidth(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    QBackControl(label: l10n.commonBack, onPressed: onBack),
                    const SizedBox(height: AppSpacing.xs),
                    Semantics(
                      header: true,
                      child: Text(
                        l10n.delDocumentTitle,
                        style: theme.textTheme.headlineMedium,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xxs),
                    Text(document.title, style: theme.textTheme.titleMedium),
                    const SizedBox(height: AppSpacing.md),

                    // NFR-OFF-04 — what still works offline, and what does not. Stated as two
                    // halves rather than one blanket "no connection": the document *is*
                    // readable, and a message implying otherwise would send a user looking for
                    // signal they do not need.
                    if (isOffline) ...<Widget>[
                      Semantics(
                        liveRegion: true,
                        child: QCard(
                          tone: QCardTone.tinted,
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Icon(
                                Icons.cloud_off_outlined,
                                color: theme.colorScheme.onSurfaceVariant,
                              ),
                              const SizedBox(width: AppSpacing.xs),
                              Expanded(
                                child: Text(
                                  l10n.delOfflineNotice,
                                  style: theme.textTheme.bodyMedium,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                    ],

                    if (document.isDownloaded &&
                        document.downloadedAt != null) ...<Widget>[
                      Text(
                        l10n.delDownloadedAt(
                          PhFormats.dateTime(document.downloadedAt!),
                        ),
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                    ],

                    _DetailsSection(document: document),
                    if (!document.register.isEmpty) ...<Widget>[
                      const SizedBox(height: AppSpacing.md),
                      _RegisterSection(entry: document.register),
                    ],

                    if (document.isVerifiable) ...<Widget>[
                      const SizedBox(height: AppSpacing.md),
                      _VerificationSection(
                        code: document.verificationCode!,
                        result: verification,
                        isChecking: isChecking,
                        isOffline: isOffline,
                        justCopied: justCopied,
                        onCopy: onCopyCode,
                        onCheck: onCheckNow,
                      ),
                    ],

                    const SizedBox(height: AppSpacing.md),
                    Row(
                      children: <Widget>[
                        Expanded(
                          child: QButton.secondary(
                            label: l10n.delDownload,
                            icon: Icons.download_outlined,
                            onPressed: isDownloadAvailable ? onDownload : null,
                            disabledReason: isDownloadAvailable
                                ? null
                                : l10n.delDownloadUnavailableTitle,
                            analyticsAction: 'delivery_download',
                          ),
                        ),
                        const SizedBox(width: AppSpacing.xs),
                        Expanded(
                          child: QButton.secondary(
                            label: l10n.delShare,
                            icon: Icons.share_outlined,
                            onPressed: isShareAvailable ? onShare : null,
                            disabledReason: isShareAvailable
                                ? null
                                : l10n.delShareUnavailableTitle,
                            analyticsAction: 'delivery_share',
                          ),
                        ),
                      ],
                    ),

                    if (!isDownloadAvailable) ...<Widget>[
                      const SizedBox(height: AppSpacing.md),
                      QGuidanceSlot(
                        title: l10n.delDownloadUnavailableTitle,
                        message: l10n.delDownloadUnavailableBody,
                      ),
                    ],
                    if (isDownloadAvailable && !isShareAvailable) ...<Widget>[
                      const SizedBox(height: AppSpacing.md),
                      QGuidanceSlot(
                        title: l10n.delShareUnavailableTitle,
                        message: l10n.delShareUnavailableBody,
                      ),
                    ],

                    // SGN-1's branch of this shared surface. Named rather than drawn: what a
                    // signed-document view shows depends on the service Annex E open item #24
                    // has not yet chosen, and inventing one would be exactly what FR-SGN-01
                    // forbids. See `WN-055`.
                    if (showSigningNotice) ...<Widget>[
                      const SizedBox(height: AppSpacing.md),
                      QGuidanceSlot(
                        title: l10n.delSignedPending,
                        message: l10n.delSignedPendingBody,
                      ),
                    ],
                    const SizedBox(height: AppSpacing.xl),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _DetailsSection extends StatelessWidget {
  const _DetailsSection({required this.document});

  final NotarizedDocument document;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return _Section(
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

class _RegisterSection extends StatelessWidget {
  const _RegisterSection({required this.entry});

  final NotarialRegisterEntry entry;

  @override
  Widget build(BuildContext context) => _Section(
    title: context.l10n.delRegisterHeading,
    lines: entry.linesOf(context.l10n),
  );
}

/// A labelled block of facts.
///
/// Each row is one semantic node — "Notarized by. Atty. Reyes" — because a label and its
/// value read as two unrelated fragments when they are announced separately, and this is a
/// screen a person may be reading out to someone else.
class _Section extends StatelessWidget {
  const _Section({required this.title, required this.lines});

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

class _VerificationSection extends StatelessWidget {
  const _VerificationSection({
    required this.code,
    required this.result,
    required this.isChecking,
    required this.isOffline,
    required this.justCopied,
    required this.onCopy,
    required this.onCheck,
  });

  final String code;
  final VerificationResult? result;
  final bool isChecking;
  final bool isOffline;
  final bool justCopied;
  final VoidCallback onCopy;
  final VoidCallback onCheck;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final VerificationResult? outcome = result;

    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Semantics(
            header: true,
            child: Text(
              l10n.delVerificationHeading,
              style: theme.textTheme.titleMedium,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            l10n.delVerificationReference,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          // `SelectableText` as well as a copy button: a reference someone is reading out
          // over the phone benefits from being selectable, and a copy button alone assumes
          // the user's next step is a paste.
          SelectableText(code, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xs),
          // FR-DEL-04's required one-line "what this proves".
          Text(
            l10n.delVerificationExplainer,
            style: theme.textTheme.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.md),
          Row(
            children: <Widget>[
              Expanded(
                child: QButton.secondary(
                  label: l10n.delCopyReference,
                  icon: Icons.copy_outlined,
                  onPressed: onCopy,
                  analyticsAction: 'delivery_copy_code',
                ),
              ),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: QButton.secondary(
                  label: l10n.delCheckNow,
                  icon: Icons.verified_outlined,
                  // Offline, the check cannot run — and a control that spins and fails is
                  // worse than one that says why it is unavailable (SF-08).
                  onPressed: isOffline || isChecking ? null : onCheck,
                  // **Both reasons, not one** (`WN-235`). The ladder knew about being
                  // offline and not about the check already running, so tapping it
                  // online disabled the control with nothing to say and tripped the
                  // SF-08 assertion. "Check it now" was also the wrong thing to
                  // announce while busy — it names the action, not what is happening.
                  disabledReason: isOffline
                      ? l10n.delOfflineNotice
                      : isChecking
                      ? l10n.delChecking
                      : null,
                  isLoading: isChecking,
                  loadingLabel: l10n.delChecking,
                  analyticsAction: 'delivery_check_code',
                ),
              ),
            ],
          ),
          if (justCopied) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Semantics(
              liveRegion: true,
              child: Text(
                l10n.delCopiedConfirmation,
                style: theme.textTheme.bodyMedium,
              ),
            ),
          ],
          if (outcome != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            _VerificationVerdict(result: outcome),
          ],
        ],
      ),
    );
  }
}

class _VerificationVerdict extends StatelessWidget {
  const _VerificationVerdict({required this.result});

  final VerificationResult result;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    final String title = result.outcome.titleOf(l10n);
    final String body = switch (result.outcome) {
      VerificationOutcome.verified => l10n.delVerifiedBody(
        result.notaryName ?? l10n.delDetailNotary,
        result.executedAt == null
            ? l10n.delDetailDate
            : PhFormats.dateLong(result.executedAt!),
      ),
      VerificationOutcome.notVerified => l10n.delNotVerifiedBody,
      VerificationOutcome.couldNotCheck => l10n.delUncheckedBody,
    };

    return Semantics(
      liveRegion: true,
      child: QCard(
        tone: QCardTone.tinted,
        semanticLabel: '$title. $body',
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            // Icon *and* words. The three outcomes must not be told apart by colour alone
            // (SF-07), and this is the screen where mistaking one for another matters most.
            Icon(switch (result.outcome) {
              VerificationOutcome.verified => Icons.verified_outlined,
              VerificationOutcome.notVerified => Icons.report_problem_outlined,
              VerificationOutcome.couldNotCheck => Icons.cloud_off_outlined,
            }, color: theme.colorScheme.onSurfaceVariant),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    title,
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                  Text(body, style: theme.textTheme.bodyMedium),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
