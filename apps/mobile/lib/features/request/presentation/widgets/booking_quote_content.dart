import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/widgets/request_fee_card.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class BookingQuoteContent extends StatelessWidget {
  const BookingQuoteContent({
    super.key,
    required this.quote,
    required this.selectedSlot,
    required this.isAccepted,
    required this.isAwaitingPayment,
    required this.isBusy,
    required this.onSlotSelected,
    required this.onCheckPayment,
  });

  final BookingQuote? quote;
  final DateTime? selectedSlot;
  final bool isAccepted;
  final bool isAwaitingPayment;
  final bool isBusy;
  final ValueChanged<DateTime> onSlotSelected;
  final VoidCallback? onCheckPayment;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final BookingQuote? value = quote;
    if (value == null) {
      return QCard(
        tone: QCardTone.tinted,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            const QIcon(QIcons.trackStatus, size: AppSizing.iconLg),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Text(
                l10n.reqQuoteWaiting,
                style: theme.textTheme.bodyLarge,
              ),
            ),
          ],
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        if (value.breakdown case final breakdown?)
          RequestFeeCard(key: const Key('booking-quote-fee'), fee: breakdown),
        if (value.documentLines.isNotEmpty) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          Text(
            l10n.reqQuotePerDocumentTitle,
            style: theme.textTheme.titleMedium,
          ),
          const SizedBox(height: AppSpacing.xxs),
          QCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                for (final QuotedDocument line in value.documentLines)
                  Padding(
                    padding: const EdgeInsets.only(bottom: AppSpacing.xxs),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: <Widget>[
                        Expanded(
                          child: Text(
                            line.label,
                            style: theme.textTheme.bodyLarge,
                          ),
                        ),
                        const SizedBox(width: AppSpacing.sm),
                        Text(
                          PhFormats.currency(line.feePhp),
                          style: theme.textTheme.bodyLarge,
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
        ],
        if (value.notes case final String note
            when note.trim().isNotEmpty) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          Text(l10n.reqQuoteNotesTitle, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xxs),
          QCard(child: Text(note.trim(), style: theme.textTheme.bodyLarge)),
        ],
        if (value.requiresSlot && !isAccepted) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          Text(l10n.reqQuoteSlotsTitle, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xxs),
          Text(l10n.reqQuoteSlotsIntro, style: theme.textTheme.bodyMedium),
          const SizedBox(height: AppSpacing.sm),
          for (final DateTime slot in value.offeredSlots)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: QOptionTile(
                title: PhFormats.dateTime(slot),
                semanticLabel: PhFormats.dateTime(slot),
                trailing: selectedSlot == slot
                    ? const QIcon(QIcons.success)
                    : null,
                onTap: () => onSlotSelected(slot),
              ),
            ),
        ],
        if (isAwaitingPayment && !isAccepted) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          Semantics(
            liveRegion: true,
            child: QCard(
              tone: QCardTone.tinted,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      const QIcon(QIcons.trackStatus, size: AppSizing.iconLg),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: Text(
                          l10n.reqQuotePayReturned,
                          style: theme.textTheme.bodyLarge,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  QButton.secondary(
                    label: l10n.reqQuotePayCheck,
                    onPressed: isBusy ? null : onCheckPayment,
                    disabledReason: isBusy ? l10n.shellLoadingBody : null,
                    analyticsAction: 'request_quote_payment_checked',
                  ),
                ],
              ),
            ),
          ),
        ],
        if (isAccepted) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          Semantics(
            liveRegion: true,
            child: QCard(
              tone: QCardTone.tinted,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  const QIcon(QIcons.success, size: AppSizing.iconLg),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Text(
                      value.isVideoMeeting
                          ? l10n.reqQuoteAcceptedVideo
                          : l10n.reqQuoteAcceptedInPerson,
                      style: theme.textTheme.bodyLarge,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ],
    );
  }
}
