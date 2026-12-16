import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_ien_session_screen.dart';
import 'package:mobile/features/enp/presentation/ien/ien_strings.dart';
import 'package:mobile/features/enp/presentation/ien/ien_widgets.dart';
import 'package:mobile/features/session/data/edst_receipts_client.dart';
import 'package:mobile/features/session/presentation/widgets/session_edst_sheet.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// "Open IEN session", behind the eDST receipts the server requires first (SE-1).
///
/// Web's rule (`sessionStartBlockedByUnreviewedDetails`): an upload with stamped
/// documents stays closed until every receipt is saved and the notary's review is
/// recorded, which saving a receipt does. Closed also while the list is unread. A
/// Certified True Copy is exempt (RON-234).
class EnpIenEntry extends ConsumerStatefulWidget {
  const EnpIenEntry({
    super.key,
    required this.review,
    required this.sessionEnpEmail,
    required this.enabled,
    required this.onChanged,
    this.gated = true,
  });

  final EnpRecord review;
  final String sessionEnpEmail;
  final bool enabled;
  final bool gated;

  /// The record behind the screen may have changed; read it again.
  final Future<void> Function() onChanged;

  @override
  ConsumerState<EnpIenEntry> createState() => _EnpIenEntryState();
}

class _EnpIenEntryState extends ConsumerState<EnpIenEntry> {
  AppL10n get l10n => context.l10n;

  EdstDocuments? _edst;
  bool _failed = false;

  bool get _gated => widget.gated && widget.review.data['ctc'] == null;

  @override
  void initState() {
    super.initState();
    unawaited(Future<void>.microtask(_load));
  }

  @override
  void didUpdateWidget(EnpIenEntry old) {
    super.didUpdateWidget(old);
    bool changed(String key) => old.review.data[key] != widget.review.data[key];
    if (old.gated != widget.gated ||
        changed('updatedAt') ||
        changed('detailsReviewedAt')) {
      unawaited(_load());
    }
  }

  Future<void> _load() async {
    if (!mounted || !_gated) return;
    try {
      final list = await ref
          .read(reviewEdstReceiptsClientProvider)
          .list(widget.review.id);
      if (mounted) {
        setState(() {
          _edst = list;
          _failed = false;
        });
      }
    } on Object {
      if (mounted) setState(() => _failed = true);
    }
  }

  bool get _reviewed => widget.review.text('detailsReviewedAt').isNotEmpty;

  bool get _blocked {
    if (!_gated) return false;
    final documents = _edst?.documents;
    if (documents == null) return true;
    return documents.isNotEmpty &&
        (!_reviewed || documents.any((d) => !d.isSaved));
  }

  Future<void> _enterReceipts(List<EdstDocument> documents) async {
    final unsaved = documents.where((d) => !d.isSaved).toList();
    final saved = await SessionEdstSheet.show(
      context,
      client: ref.read(reviewEdstReceiptsClientProvider),
      appointmentId: widget.review.id,
      // Saving is what records the review, so an unrecorded one offers them all.
      documents: !_reviewed || unsaved.isEmpty ? documents : unsaved,
    );
    // Some may have saved before the sheet was dismissed.
    await _load();
    if (saved && mounted) await widget.onChanged();
  }

  Future<void> _open() async {
    await Navigator.of(context, rootNavigator: true).push<void>(
      QPage.imperative<void>(
        builder: (_) => EnpIenSessionScreen(
          sessionEnpEmail: widget.sessionEnpEmail,
          reviewRequestId: widget.review.id,
        ),
      ),
    );
    if (mounted) await widget.onChanged();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final theme = Theme.of(context);
    final documents = _gated
        ? _edst?.documents ?? const <EdstDocument>[]
        : const <EdstDocument>[];
    final blocked = _blocked;
    final loading = _gated && _edst == null && !_failed;
    final ready = !blocked && !loading;
    // The "In-person session" card (spec §4.17 screen 1): the eDST receipts, a status that
    // is either "Ready" or the lock reason, and one action that opens the session hub.
    return QSoftCard(
      key: const Key('enp-ien-entry-card'),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const IenIconTile(icon: Icons.groups_outlined),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Semantics(
                  header: true,
                  child: Text(
                    l10n.enpIenTitle,
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: AppPalette.navy,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
              if (ready)
                IenPill(
                  label: IenStrings.entryReady(l10n),
                  tone: IenCalloutTone.success,
                  icon: Icons.check,
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          if (loading) const QSkeletonRows(count: 1),
          if (blocked && documents.isNotEmpty) ...[
            IenCallout(
              text: l10n.enpIenEdstRequired,
              tone: IenCalloutTone.warning,
            ),
            const SizedBox(height: AppSpacing.xs),
          ],
          if (_gated && _failed && _edst == null) ...[
            IenCallout(
              text: l10n.enpIenEdstLoadFailed,
              tone: IenCalloutTone.error,
              live: true,
            ),
            const SizedBox(height: AppSpacing.xs),
            OutlinedButton(onPressed: _load, child: Text(l10n.enpIenRetry)),
            const SizedBox(height: AppSpacing.xs),
          ],
          if (documents.isNotEmpty) ...[
            OutlinedButton(
              onPressed: widget.enabled && (_edst?.editable ?? false)
                  ? () => _enterReceipts(documents)
                  : null,
              child: Text(blocked ? l10n.enpIenEdstAdd : l10n.enpIenEdstEdit),
            ),
            const SizedBox(height: AppSpacing.xs),
          ],
          SizedBox(
            height: AppSizing.actionHeight,
            child: FilledButton(
              onPressed: widget.enabled && !blocked ? _open : null,
              child: Text(l10n.enpDetailOpenIenSession),
            ),
          ),
        ],
      ),
    );
  }
}
