import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/home/domain/home_summary.dart';

/// How many documents Home shows before "See all" takes over.
///
/// **A judgement, not a specification.** FR-NAV-01 asks for "recent documents" and Annex
/// A-2 draws a short list beside a "See all" link; neither names a number. Three fills the
/// section without pushing the help card off the first screenful at 200% font scale, which
/// is the constraint that actually decides it.
const int homeRecentDocumentLimit = 3;

/// The Home list, built from the documents the Documents tab already loads.
///
/// **Home had no data at all.** `HomeRoute` constructed its `HomeSummary` with a greeting
/// and a verification flag and never set `documents`, so the field fell through to its
/// empty default on every launch — a user with a shelf of notarised documents was told
/// "Nothing here yet". The list was built, the row widget was built, the empty state was
/// built, and nothing was ever joined to a source.
///
/// Pure so the mapping can be exercised against real server shapes rather than inferred
/// from a running screen.
List<HomeDocument> recentHomeDocuments(
  List<DocumentSummary> documents, {
  int limit = homeRecentDocumentLimit,
  DateTime? now,
  String? viewerUserId,
}) {
  // **Newest first, and undated last.** `updatedAt` is nullable — a document uploaded but
  // not yet submitted has no server timestamp — and sorting nulls to the top would put the
  // least-progressed document above the notarisation someone finished this morning.
  final DateTime at = now ?? DateTime.now();
  final List<DocumentSummary> ordered =
      <DocumentSummary>[
        for (final DocumentSummary d in documents) d.settledAt(at),
      ]..sort((DocumentSummary a, DocumentSummary b) {
        final DateTime? x = a.updatedAt;
        final DateTime? y = b.updatedAt;
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        return y.compareTo(x);
      });

  // **What the user has to be at comes before what changed most recently** (`WN-285`).
  //
  // Three rows is all Home has, and ranking them by `updatedAt` spent them on whatever
  // the server touched last: a consultation booked for Thursday fell off the bottom of
  // the screen because nothing about it had changed since it was booked. An appointment
  // is the one row here with a claim on the user's calendar, so it goes first, soonest
  // first — the same rule the Documents list follows, applied to the screen the user
  // actually opens.
  final DocumentList list = DocumentList(documents: ordered);
  final List<DocumentSummary> upcoming = list.upcomingSessions(at);
  final Set<String> booked = <String>{
    for (final DocumentSummary d in upcoming) d.id,
  };
  final List<DocumentSummary> ranked = <DocumentSummary>[
    ...upcoming,
    ...ordered.where((DocumentSummary d) => !booked.contains(d.id)),
  ];

  return <HomeDocument>[
    for (final DocumentSummary d in ranked.where(_homeCanLabel).take(limit))
      HomeDocument(
        id: d.id,
        title: d.title,
        status: _isCompleted(d)
            ? HomeDocumentStatus.completed
            : HomeDocumentStatus.inProgress,
        // Only meaningful once it is finished; Annex A-2 prints it under "Completed".
        completedOn: _isCompleted(d) ? d.updatedAt : null,
        // Carried so Home's detail line agrees with the Documents list about the same
        // document. See [HomeDocument.detailOf].
        plainStatus: d.status,
        isConsultation: d.isConsultation,
        isInPerson: d.isInPersonFor(viewerUserId),
        // Only while it is still ahead: a time that has passed is no longer the fact the
        // row should lead with, and the reassuring sentence is better company for a
        // session nobody started.
        scheduledAt: booked.contains(d.id) ? d.scheduledAt : null,
        proofAwaitingNotary: d.proofAwaitingNotary,
      ),
  ];
}

/// Whether Home can describe this document truthfully.
///
/// **`HomeDocumentStatus` has two values and there are three outcomes.** `isFinished` is
/// true for `notarized`, `expired` *and* `cancelled`, so mapping it straight onto
/// `completed` would print "Completed", in the success tone, over a notarisation that was
/// cancelled — and calling those "In progress" instead is the same lie facing the other
/// way. The Documents tab has room to label every row for what it is; a three-row summary
/// under the heading "Your notarizations" does not.
///
/// So Home shows the acts it can name and leaves the rest to "See all", which lists
/// everything with its own words. A session whose time has passed
/// ([PlainStatus.sessionEnded]) is not finished on the server, but it is not in progress
/// for the person reading it either, so it goes with them.
bool _homeCanLabel(DocumentSummary d) =>
    _isCompleted(d) ||
    (!d.status.isFinished && d.status != PlainStatus.sessionEnded);

/// A finished act Home can call "Completed": a notarisation, or a consultation (CON-15),
/// which completes without being notarised.
bool _isCompleted(DocumentSummary d) =>
    d.status == PlainStatus.notarized ||
    d.status == PlainStatus.consultationComplete;
