import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/create/enp_system_downloads.dart';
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
  // Cover the shell bar so the detail sticky footer is not under the floating pill
  // (same pattern as client RequestDetailScreen / document_list_route).
  final NavigatorState navigator = Navigator.of(context, rootNavigator: true);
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

  /// Full cancel flow matching the appointments list: reason dropdown, "other" free
  /// text, Keep / Cancel confirm (web ENP cancel reasons).
  Future<void> cancel(EnpRecord record) async {
    final Map<String, String> reasons = <String, String>{
      'schedule_conflict': l10n.enpApptsScheduleConflict,
      'client_unresponsive': l10n.enpApptsClientUnresponsive,
      'incomplete_documents': l10n.enpApptsIncompleteDocuments,
      'cannot_notarize': l10n.enpApptsCannotNotarizeThisInstrument,
      'personal_emergency': l10n.enpApptsPersonalEmergency,
      'other': l10n.enpApptsOther,
    };
    String? selected;
    final TextEditingController other = TextEditingController();
    final GlobalKey<FormState> form = GlobalKey<FormState>();
    final Map<String, String>? result =
        await showDialog<Map<String, String>>(
          context: navigator.context,
          builder: (BuildContext ctx) => StatefulBuilder(
            builder: (BuildContext ctx, StateSetter update) => AlertDialog(
              title: Text(ctx.l10n.enpApptsCancelAppointment),
              content: SingleChildScrollView(
                child: Form(
                  key: form,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Text(
                        ctx.l10n.enpApptsCancelBody(
                          record.clientName,
                          record.title,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                      DropdownButtonFormField<String>(
                        isExpanded: true,
                        decoration: InputDecoration(
                          labelText: ctx.l10n.enpApptsReason,
                        ),
                        items: <DropdownMenuItem<String>>[
                          for (final MapEntry<String, String> e
                              in reasons.entries)
                            DropdownMenuItem<String>(
                              value: e.key,
                              child: Text(e.value),
                            ),
                        ],
                        onChanged: (String? v) => update(() => selected = v),
                        validator: (String? v) => v == null
                            ? ctx.l10n.enpApptsSelectAReason
                            : null,
                      ),
                      if (selected == 'other')
                        TextFormField(
                          controller: other,
                          maxLines: 3,
                          maxLength: 2000,
                          decoration: InputDecoration(
                            labelText: ctx.l10n.enpApptsTellUsMore,
                          ),
                          validator: (String? v) =>
                              v == null || v.trim().isEmpty
                              ? ctx.l10n.enpApptsEnterAReason
                              : null,
                        ),
                    ],
                  ),
                ),
              ),
              actions: <Widget>[
                TextButton(
                  onPressed: () => Navigator.pop(ctx),
                  child: Text(ctx.l10n.enpApptsKeepAppointment),
                ),
                FilledButton(
                  onPressed: () {
                    if (form.currentState!.validate()) {
                      Navigator.pop(ctx, <String, String>{
                        'reason': selected == 'other'
                            ? other.text.trim()
                            : reasons[selected]!,
                        'reasonCode': selected!,
                      });
                    }
                  },
                  child: Text(ctx.l10n.enpApptsCancelAppointment),
                ),
              ],
            ),
          ),
        );
    await Future<void>.delayed(const Duration(milliseconds: 300));
    other.dispose();
    if (result == null) return;
    await api.cancelSession(
      record.id,
      result['reason']!,
      reasonCode: result['reasonCode']!,
    );
    say(l10n.enpApptsAppointmentCancelled);
  }

  Future<void> openFile(Map<String, dynamic> file, {bool download = false}) async {
    final String? id = file['fileObjectId'] as String?;
    if (id == null || id.isEmpty) return;
    try {
      final Uint8List bytes = await api.file(id);
      final String name =
          file['displayName'] as String? ??
          file['documentName'] as String? ??
          l10n.enpApptsDocument;
      if (download) {
        final EnpSavedDownload saved = await enpSaveToSystemDownloads(
          bytes: bytes,
          fileName: name,
          l10n: l10n,
        );
        say(saved.message);
        return;
      }
      final local = await enpWriteTempPdf(bytes: bytes, prefix: 'enp-cal-');
      try {
        if (!navigator.context.mounted) return;
        await navigator.push<void>(
          QPage.imperative<void>(
            builder: (BuildContext ctx) => Scaffold(
              body: NotarizedPdfViewerScreen(
                path: local.path,
                title: name,
                onBack: () => Navigator.pop(ctx),
              ),
            ),
          ),
        );
      } finally {
        await local.parent.delete(recursive: true);
      }
    } on Object catch (error) {
      say(enpError(error));
    }
  }

  Widget fileTile(Map<String, dynamic> f) => Container(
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
        IconButton(
          tooltip: l10n.enpApptsDocument,
          onPressed: () => openFile(f),
          icon: const Icon(Icons.visibility_outlined),
        ),
        IconButton(
          tooltip: l10n.enpCalDownload,
          onPressed: () => openFile(f, download: true),
          icon: const Icon(Icons.download_outlined),
        ),
      ],
    ),
  );

  await navigator.push<void>(
    QPage.imperative<void>(
      builder: (BuildContext _) => EnpAppointmentDetailScreen(
        id: row.id,
        review: false,
        profile: profile,
        onClaim: claim,
        onQuote: quote,
        onCancel: cancel,
        fileBuilder: fileTile,
      ),
    ),
  );
}
