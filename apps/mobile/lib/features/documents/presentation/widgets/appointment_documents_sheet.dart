import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The documents of one appointment, to choose which one to open (MUL-5).
///
/// **One row per appointment in the list, and this when it carries more than one
/// document.** After MUL-1 a signer can sign every document in a session, and the
/// Requests row still opened the first: a client who signed two instruments could
/// retrieve one. The row stays the appointment, which is what the client booked and
/// remembers; this sheet is where it becomes its documents.
///
/// Returns the chosen document and the name it is shown under, or null when dismissed.
class AppointmentDocumentsSheet extends StatelessWidget {
  const AppointmentDocumentsSheet({super.key, required this.documents});

  /// Oldest first, as `HttpIenSigningReader` answers them.
  final List<SigningDocument> documents;

  static Future<({SigningDocument document, String title})?> show(
    BuildContext context, {
    required List<SigningDocument> documents,
  }) => showModalBottomSheet<({SigningDocument document, String title})>(
    context: context,
    isScrollControlled: true,
    builder: (BuildContext _) =>
        AppointmentDocumentsSheet(documents: documents),
  );

  /// The name a document is shown and opened under: its own, or its place in the
  /// appointment when the server did not name it (the session card's rule, WN-294).
  static String titleOf(AppL10n l10n, SigningDocument document, int position) {
    final String? name = document.name?.trim();
    return name == null || name.isEmpty ? l10n.vidDocsUnnamed(position) : name;
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return SafeArea(
      child: SingleChildScrollView(
        padding: AppLayout.pagePadding,
        // The column cap (WN-242): a sheet on a tablet is as wide as the glass.
        child: QReadableWidth(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Semantics(
                header: true,
                child: Text(
                  l10n.docAppointmentDocumentsTitle(documents.length),
                  style: theme.textTheme.titleLarge,
                ),
              ),
              const SizedBox(height: AppSpacing.xxs),
              Text(
                l10n.docAppointmentDocumentsBody,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              for (int i = 0; i < documents.length; i++) ...<Widget>[
                if (i > 0) const SizedBox(height: AppSpacing.xs),
                QButton.secondary(
                  key: Key('appointment-document-${documents[i].fileObjectId}'),
                  label: titleOf(l10n, documents[i], i + 1),
                  icon: Icons.description_outlined,
                  fullWidth: true,
                  onPressed: () => Navigator.of(context).pop((
                    document: documents[i],
                    title: titleOf(l10n, documents[i], i + 1),
                  )),
                  analyticsAction: 'appointment_document_chosen',
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
