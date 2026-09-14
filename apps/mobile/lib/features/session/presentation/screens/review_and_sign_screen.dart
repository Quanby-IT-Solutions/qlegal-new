import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A-2 screen 8 — Review & Sign (VID-2, FR-VID-05, FR-VID-06, SF-18).
///
/// **FND-1's signature pad, not a second one.** SGN-1's technical note says to build the
/// control once in FND-1 and consume it in both; FND-1 did, and this is the other consumer.
/// The pad is what makes "clearable and retryable without penalty" a property of the
/// component rather than of whoever wrote this screen.
///
/// **One instruction at a time** (SF-18). The pad carries a single instruction and the
/// alternative; nothing else on the screen competes with it. A list of signing tips beside
/// a camera-facing legal act is exactly what SF-18 exists to prevent.
class ReviewAndSignScreen extends StatelessWidget {
  const ReviewAndSignScreen({
    super.key,
    required this.controller,
    required this.documentTitle,
    required this.pageNumber,
    required this.pageCount,
    required this.onSigned,
    required this.tapAlternative,
    required this.onSignLater,
    required this.onBack,
    this.preview,
  });

  final QSignatureController controller;
  final String documentTitle;
  final int pageNumber;
  final int pageCount;

  /// Called with the captured signature, **after** the pad's own confirmation.
  final ValueChanged<QSignature> onSigned;

  /// SF-14's tap equivalent for a gesture that has none.
  ///
  /// A drawn signature cannot be produced by tapping, so the equivalent is **a person** —
  /// the notary is already on the call. Required by the component rather than optional,
  /// which is `WN-011`'s arrangement: a pad shipped without an alternative would not
  /// compile.
  final QTapEquivalent tapAlternative;

  /// "I'll sign later", verbatim from the sheet. Retrying without penalty begins here:
  /// declining now costs the user nothing.
  final VoidCallback onSignLater;

  final VoidCallback onBack;

  /// The document page. Supplied by DEL-1/DOC-3 when a rendered page exists.
  final Widget? preview;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'session',
      step: 'review_and_sign',
      index: 1,
      count: 1,
      child: QProtectedSurface(
        // SEC-06 — a document under signature is document content, and the matrix already
        // covers the notarial session it happens inside.
        surfaceId: 'notarial_session',
        child: Material(
          key: const Key('review-sign-root'),
          type: MaterialType.transparency,
          child: SafeArea(
            child: QReadableWidth(
              child: Column(
                children: <Widget>[
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Padding(
                      padding: const EdgeInsets.only(left: AppSpacing.sm),
                      child: QBackControl(
                        label: l10n.commonBack,
                        onPressed: onBack,
                      ),
                    ),
                  ),
                  Expanded(
                    child: SingleChildScrollView(
                      padding: AppLayout.pagePadding,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          QCard(
                            tone: QCardTone.tinted,
                            child: Semantics(
                              header: true,
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  const QIcon(
                                    QIcons.signature,
                                    size: AppSizing.iconLg,
                                  ),
                                  const SizedBox(height: AppSpacing.sm),
                                  Text(
                                    l10n.vidSignTitle,
                                    style: theme.textTheme.headlineMedium,
                                  ),
                                  const SizedBox(height: AppSpacing.xs),
                                  Text(
                                    documentTitle,
                                    style: theme.textTheme.titleMedium,
                                  ),
                                  const SizedBox(height: AppSpacing.xxs),
                                  Text(
                                    l10n.docPreviewPageOf(
                                      pageNumber,
                                      pageCount,
                                    ),
                                    style: theme.textTheme.bodyMedium?.copyWith(
                                      color: theme.colorScheme.onSurfaceVariant,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                          const SizedBox(height: AppSpacing.md),

                          if (preview != null) ...<Widget>[
                            QCard(tone: QCardTone.neutral, child: preview!),
                            const SizedBox(height: AppSpacing.lg),
                          ],

                          // FND-1's component. Large, clearable, retryable without penalty,
                          // and confirming before submission — all properties of the pad
                          // rather than of this screen.
                          KeyedSubtree(
                            key: const Key('review-signing-surface'),
                            child: QSignaturePad(
                              controller: controller,
                              instruction: l10n.vidSignInstruction,
                              clearLabel: l10n.vidSignClear,
                              confirmLabel: l10n.vidSignConfirm,
                              emptyConfirmReason: l10n.vidSignEmptyReason,
                              semanticLabel: l10n.vidSignSemantics,
                              // SF-14/SF-35 — offered from the start, not after a failure.
                              tapAlternative: tapAlternative,
                              onConfirmed: onSigned,
                            ),
                          ),

                          const SizedBox(height: AppSpacing.lg),
                          QButton.secondary(
                            key: const Key('review-sign-later'),
                            label: l10n.vidSignLater,
                            onPressed: onSignLater,
                            analyticsAction: 'sign_later',
                          ),
                        ],
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: AppSpacing.xl,
                      vertical: AppSpacing.xxs,
                    ),
                    child: _ReviewContinuationCue(label: l10n.commonContinue),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ReviewContinuationCue extends StatelessWidget {
  const _ReviewContinuationCue({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final bool reflow =
        MediaQuery.textScalerOf(context).scale(AppSizing.iconSm) >=
        AppSizing.iconLg;
    final List<Widget> content = <Widget>[
      const Icon(Icons.keyboard_arrow_down, size: AppSizing.iconSm),
      const SizedBox(width: AppSpacing.xxs),
      Flexible(
        child: Text(
          label,
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.labelMedium,
        ),
      ),
    ];
    return Semantics(
      container: true,
      child: Row(
        key: const Key('review-sign-continuation'),
        mainAxisAlignment: MainAxisAlignment.center,
        children: <Widget>[
          if (!reflow) ...<Widget>[
            const Expanded(child: Divider()),
            const SizedBox(width: AppSpacing.xs),
          ],
          ...content,
          if (!reflow) ...<Widget>[
            const SizedBox(width: AppSpacing.xs),
            const Expanded(child: Divider()),
          ],
        ],
      ),
    );
  }
}
