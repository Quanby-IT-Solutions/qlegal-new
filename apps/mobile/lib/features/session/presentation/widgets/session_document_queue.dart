import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';
import 'package:mobile/shared/widgets/q_card.dart';
import 'package:mobile/shared/widgets/q_readable_width.dart';
import 'package:mobile/shared/widgets/q_single_tap.dart';
import 'package:mobile/shared/widgets/q_tap_target.dart';

/// What one document in the session is waiting for, in a word (`WN-294`).
///
/// A short form of [SigningStage], kept apart from it because the long copy belongs to the
/// document on screen and this sits at the end of a row holding a file name. Mapped in one
/// place so a stage the list cannot describe is a compile error rather than a blank cell.
enum SessionDocumentState {
  yourTurn,
  awaitingNotary,
  waitingOthers,
  signed,
  declined,
  notYours,

  /// Nothing to say — a consultation's documents, and a session with none.
  none;

  static SessionDocumentState ofStage(SigningStage stage) => switch (stage) {
    // `unknown` is the roster not read yet, and it keeps offering the control (`WN-210`).
    // Saying "your turn" over it is the same bet the button already makes.
    SigningStage.signDocument ||
    SigningStage.acknowledge ||
    SigningStage.unknown => SessionDocumentState.yourTurn,
    SigningStage.awaitingPlot => SessionDocumentState.awaitingNotary,
    SigningStage.waitingForTurn => SessionDocumentState.waitingOthers,
    // The book entry covers the whole act, so a document that has reached it is signed as
    // far as this list is concerned.
    SigningStage.documentSigned ||
    SigningStage.signBookEntry ||
    SigningStage.complete => SessionDocumentState.signed,
    SigningStage.declined => SessionDocumentState.declined,
    SigningStage.notAssigned => SessionDocumentState.notYours,
    SigningStage.noDocument ||
    SigningStage.viewOnly => SessionDocumentState.none,
  };

  String? labelOf(AppL10n l10n) => switch (this) {
    SessionDocumentState.yourTurn => l10n.vidDocsStateYourTurn,
    SessionDocumentState.awaitingNotary => l10n.vidDocsStateAwaitingNotary,
    SessionDocumentState.waitingOthers => l10n.vidDocsStateWaitingOthers,
    SessionDocumentState.signed => l10n.vidDocsStateSigned,
    SessionDocumentState.declined => l10n.vidDocsStateDeclined,
    SessionDocumentState.notYours => l10n.vidDocsStateNotYours,
    SessionDocumentState.none => null,
  };
}

/// One row of the session's document list.
///
/// **Presentation-shaped on purpose**, the same way `LobbyDeviceCheck` is: the queue and
/// the stages live in the domain, and this carries the three facts a row draws so the
/// widget does not reach into a signing journey to decide what to print.
@immutable
class SessionDocumentRow {
  const SessionDocumentRow({
    required this.position,
    required this.state,
    required this.isCurrent,
    this.name,
    this.onOpen,
  }) : assert(
         !isCurrent || onOpen == null,
         'The open document is not a control: there is nowhere to go, and a tap that '
         'does nothing is the promise WN-089 forbids. Pass null for the current row.',
       );

  /// 1-based, in the order the client attached them.
  final int position;

  /// The server's name for it, or null — in which case the row is numbered instead.
  final String? name;

  final SessionDocumentState state;

  /// Whether this is the document the session is acting on.
  final bool isCurrent;

  /// Opens it. Null on the current row, which is already open.
  final VoidCallback? onOpen;

  String titleOf(AppL10n l10n) => name ?? l10n.vidDocsUnnamed(position);
}

/// Every document in this session, and which one is being signed (`WN-294`).
///
/// **Shown only for a session that carries more than one.** An appointment with a single
/// document needs no list, no numbering and no "1 of 1"; adding them would charge every
/// ordinary notarisation for a case it does not have. The caller decides — this draws
/// whatever it is given.
///
/// Sits in the session dock above the signing control, because it is the subject of that
/// control: pressing Sign signs the row marked here, and a signer with two documents has
/// to be able to see which.
class SessionDocumentQueueCard extends StatelessWidget {
  const SessionDocumentQueueCard({super.key, required this.rows});

  final List<SessionDocumentRow> rows;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final SessionDocumentRow current = rows.firstWhere(
      (SessionDocumentRow row) => row.isCurrent,
      orElse: () => rows.first,
    );

    return QReadableWidth(
      child: QCard(
        tone: QCardTone.tinted,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Semantics(
              header: true,
              child: Text(
                l10n.vidDocsQueueTitle(current.position, rows.length),
                style: theme.textTheme.titleSmall,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            // A live region: the list moves to the next document on its own once one is
            // signed, and a screen reader must be told rather than leave the change visible
            // only to someone watching the rows (SF-30).
            Semantics(
              liveRegion: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  for (final SessionDocumentRow row in rows)
                    _Row(
                      key: Key('session-document-${row.position}'),
                      row: row,
                    ),
                ],
              ),
            ),
            if (rows.any(
              (SessionDocumentRow row) => row.onOpen != null,
            )) ...<Widget>[
              const SizedBox(height: AppSpacing.xxs),
              Text(
                l10n.vidDocsSwitchHint,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({super.key, required this.row});

  final SessionDocumentRow row;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String? state = row.state.labelOf(l10n);

    final Widget content = QTapTarget(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xs),
        child: Row(
          children: <Widget>[
            // Two channels for the current row — the number's fill and the ring below —
            // so which document is being signed survives a greyscale render (SF-07).
            SizedBox.square(
              dimension: AppSizing.iconMd,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: row.isCurrent
                      ? theme.colorScheme.primary
                      : theme.colorScheme.surfaceContainerLowest,
                ),
                child: Center(
                  child: Text(
                    '${row.position}',
                    style: theme.textTheme.labelMedium?.copyWith(
                      color: row.isCurrent
                          ? theme.colorScheme.onPrimary
                          : theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: Text(
                row.titleOf(l10n),
                // One line with an ellipsis: a file name can be a sentence long, and a
                // wrapped one pushes the signing control off a short phone.
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.bodyMedium?.copyWith(
                  fontWeight: row.isCurrent ? FontWeight.w600 : null,
                ),
              ),
            ),
            if (state != null) ...<Widget>[
              const SizedBox(width: AppSpacing.xs),
              Flexible(
                child: Text(
                  state,
                  textAlign: TextAlign.end,
                  style: theme.textTheme.labelMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );

    final Widget framed = row.isCurrent
        ? DecoratedBox(
            decoration: BoxDecoration(
              borderRadius: AppRadius.controlAll,
              border: Border.all(
                color: theme.colorScheme.primary,
                width: AppSizing.borderWidth,
              ),
            ),
            child: content,
          )
        : content;

    final VoidCallback? onOpen = row.onOpen;
    return Semantics(
      selected: row.isCurrent,
      button: onOpen != null,
      child: onOpen == null
          ? framed
          // Guarded like a button: this opens a document in a live notarial session, and
          // a raw `InkWell` is outside the library's guard.
          : QSingleTap(
              action: onOpen,
              builder: (BuildContext context, VoidCallback? activate) =>
                  InkWell(
                    onTap: activate,
                    borderRadius: AppRadius.controlAll,
                    child: framed,
                  ),
            ),
    );
  }
}
