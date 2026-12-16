/// Copy for the daily-work ENP pages (Home, Appointments, Available documents). Kept here
/// rather than in the ARB files, which only the shell phase edits.
class DailyStrings {
  const DailyStrings._();

  // Home
  static String greeting(DateTime now, String name) {
    final String part = now.hour < 12
        ? 'Good morning'
        : now.hour < 18
        ? 'Good afternoon'
        : 'Good evening';
    return name.isEmpty ? part : '$part, Atty. $name';
  }

  static const String practiceReady = 'Ready to notarize';
  static const String practiceReadyDetail = 'Commission active · ID verified';
  static const String nextSession = 'Next session';
  static const String nextSessionNow = 'Happening now';
  static String inMinutes(int minutes) => minutes < 60
      ? 'in $minutes min'
      : minutes < 1440
      ? 'in ${minutes ~/ 60} h'
      : 'in ${minutes ~/ 1440} d';
  static const String openLobby = 'Open lobby';
  static const String rejoin = 'Rejoin session';
  static const String details = 'Details';
  static const String kpiAwaiting = 'Awaiting action';
  static const String kpiUpcoming = 'Upcoming';
  static const String kpiQredits = 'Qredits';
  static const String kpiQuoted = 'Quoted';
  static const String availableDocuments = 'Available documents';
  static const String upcomingSessions = 'Upcoming sessions';
  static const String viewAll = 'View all';
  static const String open = 'Open';
  static const String notarialBook = 'Notarial book';
  static const String notarialBookRow = 'Monthly book and SC sync';

  /// Pending SC sync count on the Home book row (web registry KPI:
  /// `scSync === "pending" || scSync === "not_started"`).
  static String pendingScSync(int count) => count == 0
      ? 'No pending SC sync'
      : count == 1
      ? '1 pending SC sync'
      : '$count pending SC sync';
  static const String practiceSection = 'Practice';
  static const String noAvailable = 'No uploads open for quotes right now.';
  static const String sectionUnavailable = 'This section could not load.';

  // Appointments
  static const String searchHint = 'Search client or document';
  static const String statTotal = 'Total';
  static const String statAwaiting = 'Awaiting';
  static const String statBooked = 'Booked';
  static const String today = 'Today';
  static const String tomorrow = 'Tomorrow';
  static const String loadMore = 'Load more';
  static const String loading = 'Loading…';
  static const String refresh = 'Refresh';
  static const String moreActions = 'More actions';
  static const String filtersTitle = 'Filters';
  static const String statusSection = 'Status';
  static String statusChip(String label) => 'Status: $label';
  static String signed(int done, int total) => '$done of $total signed';
  static const String noMatch = 'No results for these filters.';
  static const String clearFilters = 'Clear filters';
  static const String download = 'Download';
  static const String share = 'Share';

  // Reschedule (spec 4.2.1)
  static const String reschedule = 'Reschedule';

  /// Web `ENP_RESCHEDULE_POLICY`.
  static const String reschedulePolicy =
      'Rescheduling debits 1 Qredit (PHP 50) from your Qredit wallet. That '
      'Qredit is non-refundable. The client pays nothing.';
  static const String rescheduleTitle = 'Reschedule meeting';
  static const String qchatClient = 'Message client';
  static const String rescheduleFailedParent =
      'Could not load the parent appointment for rescheduling.';
  static const String saveSchedules = 'Save schedules';
  static const String cancel = 'Cancel';
  static const String pastTime = 'Choose a time that has not passed.';
  static const String date = 'Date';
  static const String time = 'Time';
  static const String pickDate = 'Select date';
  static const String pickTime = 'Select time';
  static const String consultationReschedule = 'Reschedule consultation';

  // Available documents page
  static const String availableSubtitle =
      'Uploads open for quotes. Approve to claim one, then send your quote.';
  static const String availableSearchHint = 'Search name, client, ref.';
  static const String allDates = 'All dates';
  static const String pastWeek = 'Past week';
  static const String yesterday = 'Yesterday';
  static const String documentType = 'Document type';
  static const String allTypes = 'All types';
  static const String dateSection = 'Date';
  static String balanceBanner(String balance) =>
      'Approving uses Qredits. Balance $balance';
  static String estimateSuffix(String estimate) =>
      ' · est. $estimate per session';
  static const String increaseQredits = 'Increase Qredits';
  static const String balanceShort =
      'Your Qredit balance may not cover an approval.';
  static const String review = 'Review';
  static const String pass = 'Pass';
  static const String approve = 'Approve';
  static const String approving = 'Approving';
  static const String openForQuotes = 'Open for quotes';
  static const String approvedOnce = 'Approved once';
  static const String messageClient = 'Message client';
  static String reviewFile(String name) => 'Review $name';
  static const String guide = 'Guide';
  static String pages(int n) => n == 1 ? '1 page' : '$n pages';
  static const String alreadyApproved =
      'You have already approved this upload once.';
  static const String finishActive =
      'Finish or release an active approval before approving another.';
  static const String commissionBlocked =
      'Your commission is not active, so you cannot approve uploads.';
  static const String retry = 'Retry';
}
