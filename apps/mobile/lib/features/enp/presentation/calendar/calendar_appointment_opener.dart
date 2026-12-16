import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_appointment_detail_screen.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// Opens a session's appointment detail from the calendar, the same
/// [EnpAppointmentDetailScreen] the appointments list opens, with the same API calls
/// behind its actions (claim, send quote, cancel). Used when the embedding screen gives
/// the calendar no `onOpen` of its own.
Future<void> openAppointmentFromCalendar(
  BuildContext context,
  WidgetRef ref,
  EnpRecord row,
) async {
  final EnpAppointmentsClient api = ref.read(enpAppointmentsClientProvider);
  final UserProfile? loaded = await ref.read(currentProfileProvider.future);
  if (loaded == null || !context.mounted) return;
  final UserProfile profile = loaded;
  final NavigatorState navigator = Navigator.of(context);
  final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
  final AppL10n l10n = context.l10n;

  void say(String message) =>
      messenger.showSnackBar(SnackBar(content: Text(message)));

  Future<void> quote(EnpRecord record) async {
    await navigator.push<bool>(
      QPage.imperative<bool>(
        builder: (BuildContext _) => EnpQuoteSheet(
          record: record,
          loadDocumentTypes: () => api.quoteDocumentTypes(record),
          loadSavedExternalPayment: api.savedExternalPayment,
          loadBillingCompanies: api.billingCompanies,
          onSend: (Map<String, dynamic> body) async {
            await api.reviewAction(record.id, 'send-quote', body);
          },
        ),
      ),
    );
  }

  Future<void> claim(EnpRecord record) async {
    final EnpRecord fresh = await api.review(record.id);
    if (!fresh.canClaim || enpCommissionBlocks(profile, fresh)) {
      say(l10n.enpApptsThisUploadIsNo);
      return;
    }
    final Map<String, dynamic> estimate = await api.estimate(record.id);
    if ((estimate['totalTokens'] as num) >
            (estimate['availableTokens'] as num) ||
        (estimate['tokenDebt'] as num) > 0) {
      say(l10n.enpApptsYouNeedMoreQredits);
      return;
    }
    final EnpRecord claimed = await api.claim(record.id);
    say(l10n.enpApptsUploadApprovedSendYour);
    await quote(claimed);
  }

  Future<void> cancel(EnpRecord record) async {
    final Map<String, String> reasons = <String, String>{
      'schedule_conflict': l10n.enpApptsScheduleConflict,
      'client_unresponsive': l10n.enpApptsClientUnresponsive,
      'incomplete_documents': l10n.enpApptsIncompleteDocuments,
      'cannot_notarize': l10n.enpApptsCannotNotarizeThisInstrument,
      'personal_emergency': l10n.enpApptsPersonalEmergency,
    };
    final String? code = await showDialog<String>(
      context: navigator.context,
      builder: (BuildContext ctx) => SimpleDialog(
        title: Text(ctx.l10n.enpApptsCancelAppointment),
        children: <Widget>[
          for (final MapEntry<String, String> e in reasons.entries)
            SimpleDialogOption(
              onPressed: () => Navigator.pop(ctx, e.key),
              child: Text(e.value),
            ),
          SimpleDialogOption(
            onPressed: () => Navigator.pop(ctx),
            child: Text(ctx.l10n.enpApptsKeepAppointment),
          ),
        ],
      ),
    );
    if (code == null) return;
    await api.cancelSession(record.id, reasons[code]!, reasonCode: code);
    say(l10n.enpApptsAppointmentCancelled);
  }

  await navigator.push<void>(
    QPage.imperative<void>(
      builder: (BuildContext _) => EnpAppointmentDetailScreen(
        id: row.id,
        review: false,
        profile: profile,
        onClaim: claim,
        onQuote: quote,
        onCancel: cancel,
        fileBuilder: (Map<String, dynamic> f) => Container(
          margin: const EdgeInsets.only(top: AppSpacing.xs),
          padding: const EdgeInsets.all(AppSpacing.sm),
          child: Row(
            children: <Widget>[
              const Icon(Icons.picture_as_pdf_outlined, size: AppSizing.iconSm),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: Text(
                  f['displayName'] as String? ??
                      f['documentName'] as String? ??
                      l10n.enpApptsDocument,
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
