import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/presentation/widgets/request_fee_card.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class BookingQuoteContent extends StatelessWidget {
  const BookingQuoteContent({
    super.key,
    required this.quote,
    required this.selectedSlot,
    required this.isAccepted,
    required this.isAwaitingPayment,
    required this.onSlotSelected,
    this.hybridConfirmed = false,
    this.onHybridConfirmed,
  });

  final BookingQuote? quote;
  final DateTime? selectedSlot;
  final bool isAccepted;
  final bool isAwaitingPayment;
  final ValueChanged<DateTime> onSlotSelected;

  /// The client's tick on a hybrid session's signing setup (SHIP-17), and what to do when
  /// it changes. Without a handler the setup is shown and no tick is offered.
  final bool hybridConfirmed;
  final ValueChanged<bool>? onHybridConfirmed;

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

    final DateTime? bookedAt = !value.isConsultation && !isAccepted
        ? quoteBookedTime(value, selectedSlot)
        : null;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        // CON-6 — a consultation quote states what was bought before what it costs: how
        // long, and when. The fee card is its whole price: the lawyer's fee.
        if (value.isConsultation) ...<Widget>[
          _ConsultationSummary(quote: value),
          const SizedBox(height: AppSpacing.md),
        ],
        // **Nothing due, no payment method** (a PHP 0 in-person quote used to offer "Pay in
        // cash at the session"). The pinned actions drop cash for the same reason.
        if (value.totalFeePhp == 0 && !isAccepted) ...<Widget>[
          QCard(
            key: const Key('booking-quote-nothing-due'),
            tone: QCardTone.tinted,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const QIcon(QIcons.success, size: AppSizing.iconLg),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    l10n.reqQuoteNothingDue,
                    style: theme.textTheme.bodyLarge,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
        ],
        // The booked time for a notarisation, which the consultation summary already
        // states for its own kind of quote.
        if (bookedAt != null) ...<Widget>[
          _SummaryLine(
            icon: QIcons.calendar,
            text: l10n.reqQuoteWhenLine(PhFormats.dateTime(bookedAt)),
          ),
          const SizedBox(height: AppSpacing.md),
        ],
        if (value.breakdown case final breakdown?)
          RequestFeeCard(
            key: const Key('booking-quote-fee'),
            fee: breakdown,
            purpose: value.purpose,
          ),
        // **Never on a consultation** (CON-6, decided 2026-10-07): its documents are
        // view-only reference (CON-9) and carry no price, so a per-document section would
        // list a document fee the client is not paying for. The device pass found it doing
        // exactly that: "Affidavit of Loss ₱60.00" on a 90-minute consultation.
        if (!value.isConsultation &&
            value.documentLines.isNotEmpty) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          Text(
            // Nothing due: "what you're paying for" over a PHP 0.00 line is wrong.
            value.totalFeePhp == 0
                ? l10n.reqQuoteIncludedTitle
                : l10n.reqQuotePerDocumentTitle,
            style: theme.textTheme.titleMedium,
          ),
          const SizedBox(height: AppSpacing.xxs),
          QCard(
            key: const Key('booking-quote-documents'),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                // **Each document by its own name, with its fee or "Not priced yet"**
                // (MUL-7). One stop per line for a screen reader, so a figure is never
                // heard without the document it is for.
                for (final (int i, QuotedDocument line)
                    in value.documentLines.indexed)
                  Padding(
                    key: Key('booking-quote-document-$i'),
                    padding: const EdgeInsets.only(bottom: AppSpacing.xxs),
                    child: MergeSemantics(
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                Text(
                                  line.title,
                                  style: theme.textTheme.bodyLarge,
                                ),
                                if (line.subtitle case final String type)
                                  Text(
                                    type,
                                    style: theme.textTheme.bodySmall?.copyWith(
                                      color: theme.colorScheme.onSurfaceVariant,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                          const SizedBox(width: AppSpacing.sm),
                          Text(switch (line.feePhp) {
                            final int fee => PhFormats.currency(fee),
                            null => l10n.reqQuoteFeePending,
                          }, style: theme.textTheme.bodyLarge),
                        ],
                      ),
                    ),
                  ),
                // **The documents' total, when there is more than one** (MUL-7): the sum
                // of the fees the server returned, never counting an unpriced one as zero.
                if (value.documentLines.length > 1) ...<Widget>[
                  const Divider(height: AppSpacing.md),
                  MergeSemantics(
                    key: const Key('booking-quote-documents-total'),
                    child: Row(
                      children: <Widget>[
                        Expanded(
                          child: Text(
                            l10n.reqQuoteDocumentsTotal,
                            style: theme.textTheme.titleMedium,
                          ),
                        ),
                        const SizedBox(width: AppSpacing.sm),
                        Text(
                          PhFormats.currency(value.documentFeesPhp),
                          style: theme.textTheme.titleMedium,
                        ),
                      ],
                    ),
                  ),
                  if (value.unpricedDocuments > 0) ...<Widget>[
                    const SizedBox(height: AppSpacing.xxs),
                    Text(
                      l10n.reqQuoteDocumentsPendingNote(
                        value.unpricedDocuments,
                      ),
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ],
              ],
            ),
          ),
        ],
        if (value.hybridParticipants.isNotEmpty) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          Text(l10n.reqQuoteHybridTitle, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xxs),
          Text(l10n.reqQuoteHybridHelp, style: theme.textTheme.bodyMedium),
          const SizedBox(height: AppSpacing.sm),
          QCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: AppSpacing.sm,
              children: <Widget>[
                for (final HybridParticipant person in value.hybridParticipants)
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        l10n.reqQuoteHybridPerson(
                          person.role == 'witness'
                              ? l10n.enpQuoteRoleWitness
                              : l10n.enpQuoteRolePrincipal,
                          person.email,
                        ),
                        style: theme.textTheme.bodyLarge,
                      ),
                      Text(
                        person.appearsInPerson
                            ? l10n.reqQuoteHybridInPerson
                            : l10n.reqQuoteHybridRemote,
                        style: theme.textTheme.bodySmall,
                      ),
                    ],
                  ),
              ],
            ),
          ),
          if (value.hybridSetupNeedsConfirmation &&
              !isAccepted &&
              onHybridConfirmed != null)
            CheckboxListTile(
              key: const Key('booking-quote-hybrid-confirm'),
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              title: Text(l10n.reqQuoteHybridConfirm),
              value: hybridConfirmed,
              onChanged: (bool? v) => onHybridConfirmed!(v ?? false),
            ),
        ],
        if (value.meetingAddress case final String address) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          Text(
            l10n.reqQuoteMeetingAddressTitle,
            style: theme.textTheme.titleMedium,
          ),
          const SizedBox(height: AppSpacing.xxs),
          QCard(child: Text(address, style: theme.textTheme.bodyLarge)),
        ],
        if (value.notes case final String note
            when note.trim().isNotEmpty) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          Text(
            value.isConsultation
                ? l10n.reqQuoteNotesTitleConsultation
                : l10n.reqQuoteNotesTitle,
            style: theme.textTheme.titleMedium,
          ),
          const SizedBox(height: AppSpacing.xxs),
          QCard(child: Text(note.trim(), style: theme.textTheme.bodyLarge)),
        ],
        // A single offered time is the time ([BookingQuote.soleSlot]), so there is no list
        // to pick from; the summary states it instead.
        if (value.requiresSlot &&
            value.soleSlot == null &&
            !isAccepted) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          Text(l10n.reqQuoteSlotsTitle, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            value.isConsultation
                ? l10n.reqQuoteSlotsIntroConsultation
                : l10n.reqQuoteSlotsIntro,
            style: theme.textTheme.bodyMedium,
          ),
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
            // **The explanation, not the control** (`WN-243`). The check used to be a
            // second button here, below the fold, while the pinned action still said
            // "Pay ₱500" — so the screen offered the act the user had just finished and
            // hid the one that could finish the booking. The act is now the pinned
            // primary; this says why it is there.
            child: QCard(
              tone: QCardTone.tinted,
              child: Row(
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
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          bookingQuoteAcceptedMessage(
                            l10n,
                            value,
                            selectedSlot,
                          ),
                          style: theme.textTheme.bodyLarge,
                        ),
                        // The receipt reference (PAL-72): what the client quotes to support.
                        if (value.paymentReference
                            case final String ref) ...<Widget>[
                          const SizedBox(height: AppSpacing.xxs),
                          SelectableText(
                            l10n.payReference(ref),
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ],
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

/// How long and when, for a consultation quote (CON-6).
///
/// The time line follows `resolveAcceptedQuoteSlot`: a fixed `quoteScheduledAt` is the
/// booked time; offered slots must be picked from (the picker is further down); neither
/// is an instant booking, scheduled when the client accepts.
/// What happens next, once the quote is accepted.
///
/// **A consultation states its booked time and never says the client chose it**
/// (PAL-82): the lawyer quotes the time, and a single offered time is the booking. The
/// time is the quote's own, else the one picked, else the only one offered (the same
/// order `_ConsultationSummary` reads); with none (an instant booking) the sentence
/// states no time rather than inventing one.
String bookingQuoteAcceptedMessage(
  AppL10n l10n,
  BookingQuote value,
  DateTime? picked,
) {
  if (value.isConsultation) {
    final DateTime? at = value.scheduledAt ?? picked ?? value.soleSlot;
    return at == null
        ? l10n.reqQuoteAcceptedConsultationNoTime
        : l10n.reqQuoteAcceptedConsultation(PhFormats.dateTime(at));
  }
  final DateTime? at = quoteBookedTime(value, picked);
  if (at != null) {
    final String when = PhFormats.dateTime(at);
    return value.isVideoMeeting
        ? l10n.reqQuoteAcceptedVideoAt(when)
        : l10n.reqQuoteAcceptedInPersonAt(when);
  }
  return value.isVideoMeeting
      ? l10n.reqQuoteAcceptedVideo
      : l10n.reqQuoteAcceptedInPerson;
}

/// The time a quote books: the one the notary fixed, else the one the client picked,
/// else the only one offered. Null when the client still has to choose, or the booking is
/// instant.
DateTime? quoteBookedTime(BookingQuote value, DateTime? picked) =>
    value.scheduledAt ?? picked ?? value.soleSlot;

class _ConsultationSummary extends StatelessWidget {
  const _ConsultationSummary({required this.quote});

  final BookingQuote quote;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final int? minutes = quote.durationMinutes;
    final String when = switch (quote) {
      BookingQuote(scheduledAt: final DateTime at) ||
      BookingQuote(
        soleSlot: final DateTime at,
      ) => l10n.reqQuoteConsultationBookedFor(PhFormats.dateTime(at)),
      BookingQuote(requiresSlot: true) => l10n.reqQuoteConsultationPickTime,
      _ => l10n.reqQuoteConsultationInstant,
    };
    return QCard(
      key: const Key('booking-quote-consultation'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Semantics(
            header: true,
            child: Text(
              l10n.reqQuoteConsultationTitle,
              style: theme.textTheme.titleMedium,
            ),
          ),
          if (minutes != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            _SummaryLine(
              icon: QIcons.clock,
              text: l10n.reqQuoteConsultationLength(
                ConsultationDuration.labelOf(l10n, minutes),
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.xs),
          _SummaryLine(icon: QIcons.calendar, text: when),
        ],
      ),
    );
  }
}

class _SummaryLine extends StatelessWidget {
  const _SummaryLine({required this.icon, required this.text});

  final String icon;
  final String text;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: <Widget>[
      QIcon(icon),
      const SizedBox(width: AppSpacing.sm),
      Expanded(child: Text(text, style: Theme.of(context).textTheme.bodyLarge)),
    ],
  );
}
