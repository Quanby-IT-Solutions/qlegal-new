import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

/// Every document review the notary can see, read through the existing
/// `GET /document-review-requests` (the same call the Appointments Reviews tab makes).
final enpAvailableDocumentsProvider = FutureProvider.autoDispose<List<EnpRecord>>(
  (Ref ref) => ref.watch(enpAppointmentsClientProvider).reviews(),
  // A failed read shows Retry at once instead of retrying silently behind a skeleton.
  retry: (_, _) => null,
);

/// The Qredit balance, read through the dashboard client (`GET /tokens`).
final enpQreditBalanceProvider =
    FutureProvider.autoDispose<Map<String, dynamic>>((Ref ref) async {
      final Object? data = await ref
          .watch(enpDashboardClientProvider)
          .get('/tokens');
      return data is Map
          ? Map<String, dynamic>.from(data)
          : <String, dynamic>{};
    });

/// The uploads open for quotes (web `availableDocumentQuoteWindowOpen`): status `open`,
/// not a CTC (handled on the web), not the notary's own upload, a lawyer sees consultations
/// only, and a quote window that has closed is hidden. A row with no window is open.
List<EnpRecord> availableDocumentRows(
  List<EnpRecord> reviews,
  UserProfile profile, {
  DateTime? now,
}) {
  final DateTime clock = now ?? DateTime.now();
  return <EnpRecord>[
    for (final EnpRecord r in reviews)
      if (r.status == 'open' &&
          !r.isCtc &&
          r.text('clientId') != profile.id &&
          (profile.accountRoleBadge != 'lawyer' || r.isConsultation) &&
          quoteWindowOpen(r, clock))
        r,
  ]..sort((a, b) => b.text('createdAt').compareTo(a.text('createdAt')));
}

bool quoteWindowOpen(EnpRecord r, DateTime now) {
  final DateTime? until = r.date('offersOpenUntil');
  return until == null || until.isAfter(now);
}

/// The first file's name, or the request title.
String availableDocumentName(EnpRecord r) {
  final List<Map<String, dynamic>> files = r.objects('files');
  for (final Map<String, dynamic> f in files) {
    final Object? name = f['displayName'] ?? f['documentName'];
    if (name is String && name.trim().isNotEmpty) return name.trim();
  }
  return r.title;
}

/// "Affidavit · 2 pages"-style type line, from the first file's `documentType`.
String availableDocumentType(EnpRecord r) {
  for (final Map<String, dynamic> f in r.objects('files')) {
    final Object? t = f['documentType'];
    if (t is String && t.trim().isNotEmpty) return t.trim();
  }
  return r.text('documentType');
}

int availableDocumentPages(EnpRecord r) {
  int pages = 0;
  for (final Map<String, dynamic> f in r.objects('files')) {
    pages +=
        (f['pageCount'] as num?)?.toInt() ?? (f['pages'] as num?)?.toInt() ?? 0;
  }
  return pages;
}

/// The Qredit estimate for approving one upload (`GET /tokens/review-request-estimate/{id}`),
/// the same call the Reviews cards make.
final enpAvailableEstimateProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>, String>(
      (Ref ref, String id) =>
          ref.watch(enpAppointmentsClientProvider).estimate(id),
    );
