import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/presentation/widgets/notification_pre_prompt.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class RequestSentScreen extends StatelessWidget {
  const RequestSentScreen({
    super.key,
    required this.request,
    required this.onDone,
    this.askForNotifications = false,
    this.onAllowNotifications,
    this.onDeclineNotifications,
  });

  final SubmittedRequest request;
  final VoidCallback onDone;

  /// Whether to show the notification pre-prompt (NTF-3, FR-NOT-02). A booked request is
  /// the strongest reason this app has to ask: "your notary is ready" is now a message
  /// this user is waiting for. The route decides; the screen only draws.
  final bool askForNotifications;
  final VoidCallback? onAllowNotifications;
  final VoidCallback? onDeclineNotifications;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool consultation =
        request.purpose == AppointmentPurpose.consultation;

    return QAnalyticsStep(
      flow: 'request',
      step: 'sent',
      index: 1,
      count: 1,
      child: SafeArea(
        bottom: false,
        child: Column(
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppLayout.pageGutter,
              ),
              child: Row(
                children: <Widget>[
                  QBackControl(
                    label: l10n.commonBack,
                    onPressed: onDone,
                    showLabel: false,
                  ),
                  // Centred on the page rather than on what is left of it, so the back
                  // control's width is held again on the far side.
                  Expanded(
                    child: Center(
                      child: QBrandLockup(
                        height: AppSizing.brandLockupHeight,
                        semantics: QImageSemantics.informative(l10n.appTitle),
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSizing.minTouchTarget),
                ],
              ),
            ),
            Expanded(
              child: QFormLayout(
                padding: AppLayout.pagePadding.copyWith(
                  top: AppSpacing.xs,
                  bottom: AppSpacing.xxl + MediaQuery.paddingOf(context).bottom,
                ),
                primaryAction: QButton.primary(
                  key: const Key('request-sent-action'),
                  label: l10n.reqSentContinue,
                  icon: Icons.arrow_forward,
                  iconAlignment: IconAlignment.end,
                  onPressed: onDone,
                  analyticsAction: 'request_sent_acknowledged',
                ),
                children: <Widget>[
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.reqSentTitle,
                      style: theme.textTheme.displaySmall,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    consultation
                        ? l10n.reqSentSubtitleConsultation
                        : l10n.reqSentSubtitle,
                    style: theme.textTheme.bodyLarge?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),

                  _ReferenceCard(
                    reference: request.displayReference,
                    body: consultation
                        ? l10n.reqSentBodyConsultation
                        : l10n.reqSentBody,
                  ),
                  const SizedBox(height: AppSpacing.sm),

                  // **Said here as well as on the review step**, because this is the
                  // screen someone closes the app on — and a request they have "sent"
                  // reads like a purchase unless the screen says otherwise.
                  _NoticeCard(
                    icon: QIcons.payment,
                    title: l10n.reqSentNoChargeTitle,
                    body: consultation
                        ? l10n.reqSentNoChargeBodyConsultation
                        : l10n.reqSentNoChargeBody,
                  ),
                  const SizedBox(height: AppSpacing.sm),

                  _WhatHappensNext(
                    heading: l10n.reqSentNextTitle,
                    steps: <(String, String)>[
                      (
                        l10n.reqSentNextReviewTitle,
                        consultation
                            ? l10n.reqSentNextReviewDetailConsultation
                            : l10n.reqSentNextReviewDetail,
                      ),
                      (l10n.reqSentNextQuoteTitle, l10n.reqSentNextQuoteDetail),
                      (
                        l10n.reqSentNextProceedTitle,
                        l10n.reqSentNextProceedDetail,
                      ),
                    ],
                  ),

                  if (askForNotifications) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    NotificationPrePrompt(
                      key: const Key('request-sent-pre-prompt'),
                      moment: PermissionMoment.requestSubmitted,
                      isConsultation: consultation,
                      onAllow: onAllowNotifications ?? () {},
                      onDecline: onDeclineNotifications ?? () {},
                    ),
                  ],

                  if (request.wasAlreadyCreated) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    QCard(
                      tone: QCardTone.tinted,
                      child: Text(
                        l10n.reqSentAlready,
                        style: theme.textTheme.bodyMedium,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The confirmation card: the mark that it worked, and the number to quote.
///
/// **Success-toned, and the mark carries it as well as the colour** (SF-06, SF-07) — in a
/// greyscale render the tick is still a tick.
class _ReferenceCard extends StatelessWidget {
  const _ReferenceCard({required this.reference, required this.body});

  final String reference;
  final String body;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final QSemanticColors semantic = context.semanticColors;

    return Semantics(
      container: true,
      // One node: what happened, the number, and what follows. Read as three fragments
      // the reference is the part that gets lost.
      label: '${l10n.reqSentReferenceLabel}: $reference. $body',
      excludeSemantics: true,
      child: Container(
        padding: const EdgeInsets.all(AppSpacing.md),
        decoration: BoxDecoration(
          color: semantic.successContainer,
          borderRadius: AppRadius.cardAll,
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            SizedBox.square(
              dimension: MediaQuery.textScalerOf(
                context,
              ).scale(AppSizing.minTouchTarget),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: semantic.success,
                  shape: BoxShape.circle,
                ),
                child: Icon(
                  Icons.check,
                  size: AppSizing.iconMd,
                  color: theme.colorScheme.onPrimary,
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Text(
                    l10n.reqSentReferenceLabel,
                    style: theme.textTheme.labelLarge?.copyWith(
                      color: semantic.success,
                    ),
                  ),
                  QWordSafeText(reference, style: theme.textTheme.titleLarge),
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    body,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// A tinted tile, a heading, and the sentence under it.
class _NoticeCard extends StatelessWidget {
  const _NoticeCard({
    required this.icon,
    required this.title,
    required this.body,
  });

  final String icon;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      container: true,
      label: '$title. $body',
      excludeSemantics: true,
      child: QCard(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            SizedBox.square(
              dimension: MediaQuery.textScalerOf(
                context,
              ).scale(AppSizing.minTouchTarget),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: theme.colorScheme.primaryContainer,
                  shape: BoxShape.circle,
                ),
                child: Center(child: QIcon(icon, size: AppSizing.iconMd)),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Text(
                    title,
                    style: theme.textTheme.titleSmall?.copyWith(
                      color: theme.colorScheme.secondary,
                    ),
                  ),
                  Text(
                    body,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The three things that follow, numbered.
class _WhatHappensNext extends StatelessWidget {
  const _WhatHappensNext({required this.heading, required this.steps});

  final String heading;
  final List<(String, String)> steps;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Semantics(
            header: true,
            child: Text(heading, style: theme.textTheme.titleLarge),
          ),
          for (final (int index, (String title, String detail))
              in steps.indexed)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.sm),
              child: Semantics(
                // One node per step. "1", then a title, then a sentence is three
                // announcements for one thing that happens.
                label: '${index + 1}. $title. $detail',
                excludeSemantics: true,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    SizedBox.square(
                      dimension: MediaQuery.textScalerOf(
                        context,
                      ).scale(AppSizing.iconLg),
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          color: theme.colorScheme.primaryContainer,
                          shape: BoxShape.circle,
                        ),
                        child: Center(
                          child: Text(
                            '${index + 1}',
                            style: theme.textTheme.labelMedium?.copyWith(
                              color: theme.colorScheme.onPrimaryContainer,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: <Widget>[
                          Text(
                            title,
                            style: theme.textTheme.titleSmall?.copyWith(
                              color: theme.colorScheme.secondary,
                            ),
                          ),
                          Text(
                            detail,
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
