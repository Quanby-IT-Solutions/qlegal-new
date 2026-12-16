import 'package:mobile/core/l10n/l10n.dart';

/// Thin l10n accessors for ENP daily-work pages. Prefer context.l10n keys directly when convenient.
abstract final class DailyStrings {
  DailyStrings._();
  static String practiceReady(AppL10n l10n) => l10n.enpDailyPracticeReady;
  static String practiceReadyDetail(AppL10n l10n) => l10n.enpDailyPracticeReadyDetail;
  static String nextSession(AppL10n l10n) => l10n.enpDailyNextSession;
  static String nextSessionNow(AppL10n l10n) => l10n.enpDailyNextSessionNow;
  static String openLobby(AppL10n l10n) => l10n.enpDailyOpenLobby;
  static String rejoin(AppL10n l10n) => l10n.enpDailyRejoin;
  static String details(AppL10n l10n) => l10n.enpDailyDetails;
  static String kpiAwaiting(AppL10n l10n) => l10n.enpDailyKpiAwaiting;
  static String kpiUpcoming(AppL10n l10n) => l10n.enpDailyKpiUpcoming;
  static String kpiQredits(AppL10n l10n) => l10n.enpDailyKpiQredits;
  static String kpiQuoted(AppL10n l10n) => l10n.enpDailyKpiQuoted;
  static String availableDocuments(AppL10n l10n) => l10n.enpDailyAvailableDocuments;
  static String upcomingSessions(AppL10n l10n) => l10n.enpDailyUpcomingSessions;
  static String viewAll(AppL10n l10n) => l10n.enpDailyViewAll;
  static String open(AppL10n l10n) => l10n.enpDailyOpen;
  static String notarialBook(AppL10n l10n) => l10n.enpDailyNotarialBook;
  static String notarialBookRow(AppL10n l10n) => l10n.enpDailyNotarialBookRow;
  static String practiceSection(AppL10n l10n) => l10n.enpDailyPracticeSection;
  static String noAvailable(AppL10n l10n) => l10n.enpDailyNoAvailable;
  static String sectionUnavailable(AppL10n l10n) => l10n.enpDailySectionUnavailable;
  static String searchHint(AppL10n l10n) => l10n.enpDailySearchHint;
  static String statTotal(AppL10n l10n) => l10n.enpDailyStatTotal;
  static String statAwaiting(AppL10n l10n) => l10n.enpDailyStatAwaiting;
  static String statBooked(AppL10n l10n) => l10n.enpDailyStatBooked;
  static String today(AppL10n l10n) => l10n.enpDailyToday;
  static String tomorrow(AppL10n l10n) => l10n.enpDailyTomorrow;
  static String loadMore(AppL10n l10n) => l10n.enpDailyLoadMore;
  static String loading(AppL10n l10n) => l10n.enpDailyLoading;
  static String refresh(AppL10n l10n) => l10n.enpDailyRefresh;
  static String moreActions(AppL10n l10n) => l10n.enpDailyMoreActions;
  static String filtersTitle(AppL10n l10n) => l10n.enpDailyFiltersTitle;
  static String statusSection(AppL10n l10n) => l10n.enpDailyStatusSection;
  static String noMatch(AppL10n l10n) => l10n.enpDailyNoMatch;
  static String clearFilters(AppL10n l10n) => l10n.enpDailyClearFilters;
  static String download(AppL10n l10n) => l10n.enpDailyDownload;
  static String share(AppL10n l10n) => l10n.enpDailyShare;
  static String reschedule(AppL10n l10n) => l10n.enpDailyReschedule;
  static String reschedulePolicy(AppL10n l10n) => l10n.enpDailyReschedulePolicy;
  static String rescheduleTitle(AppL10n l10n) => l10n.enpDailyRescheduleTitle;
  static String qchatClient(AppL10n l10n) => l10n.enpDailyQchatClient;
  static String rescheduleFailedParent(AppL10n l10n) => l10n.enpDailyRescheduleFailedParent;
  static String saveSchedules(AppL10n l10n) => l10n.enpDailySaveSchedules;
  static String cancel(AppL10n l10n) => l10n.enpDailyCancel;
  static String pastTime(AppL10n l10n) => l10n.enpDailyPastTime;
  static String date(AppL10n l10n) => l10n.enpDailyDate;
  static String time(AppL10n l10n) => l10n.enpDailyTime;
  static String pickDate(AppL10n l10n) => l10n.enpDailyPickDate;
  static String pickTime(AppL10n l10n) => l10n.enpDailyPickTime;
  static String consultationReschedule(AppL10n l10n) => l10n.enpDailyConsultationReschedule;
  static String availableSubtitle(AppL10n l10n) => l10n.enpDailyAvailableSubtitle;
  static String availableSearchHint(AppL10n l10n) => l10n.enpDailyAvailableSearchHint;
  static String allDates(AppL10n l10n) => l10n.enpDailyAllDates;
  static String pastWeek(AppL10n l10n) => l10n.enpDailyPastWeek;
  static String yesterday(AppL10n l10n) => l10n.enpDailyYesterday;
  static String documentType(AppL10n l10n) => l10n.enpDailyDocumentType;
  static String allTypes(AppL10n l10n) => l10n.enpDailyAllTypes;
  static String dateSection(AppL10n l10n) => l10n.enpDailyDateSection;
  static String increaseQredits(AppL10n l10n) => l10n.enpDailyIncreaseQredits;
  static String balanceShort(AppL10n l10n) => l10n.enpDailyBalanceShort;
  static String review(AppL10n l10n) => l10n.enpDailyReview;
  static String pass(AppL10n l10n) => l10n.enpDailyPass;
  static String approve(AppL10n l10n) => l10n.enpDailyApprove;
  static String approving(AppL10n l10n) => l10n.enpDailyApproving;
  static String openForQuotes(AppL10n l10n) => l10n.enpDailyOpenForQuotes;
  static String approvedOnce(AppL10n l10n) => l10n.enpDailyApprovedOnce;
  static String messageClient(AppL10n l10n) => l10n.enpDailyMessageClient;
  static String guide(AppL10n l10n) => l10n.enpDailyGuide;
  static String alreadyApproved(AppL10n l10n) => l10n.enpDailyAlreadyApproved;
  static String finishActive(AppL10n l10n) => l10n.enpDailyFinishActive;
  static String commissionBlocked(AppL10n l10n) => l10n.enpDailyCommissionBlocked;
  static String retry(AppL10n l10n) => l10n.enpDailyRetry;
  static String pendingScSync(AppL10n l10n, num count) => l10n.enpDailyPendingScSync(count);
  static String statusChip(AppL10n l10n, String label) => l10n.enpDailyStatusChip(label);
  static String signed(AppL10n l10n, int done, int total) => l10n.enpDailySigned(done, total);
  static String balanceBanner(AppL10n l10n, String balance) => l10n.enpDailyBalanceBanner(balance);
  static String estimateSuffix(AppL10n l10n, String estimate) => l10n.enpDailyEstimateSuffix(estimate);
  static String reviewFile(AppL10n l10n, String name) => l10n.enpDailyReviewFile(name);
  static String pages(AppL10n l10n, num n) => l10n.enpDailyPages(n);
  static String greeting(AppL10n l10n, DateTime now, String name) {
    final bool named = name.isNotEmpty;
    if (now.hour < 12) {
      return named ? l10n.enpDailyGreetingMorningNamed(name) : l10n.enpDailyGreetingMorning;
    }
    if (now.hour < 18) {
      return named ? l10n.enpDailyGreetingAfternoonNamed(name) : l10n.enpDailyGreetingAfternoon;
    }
    return named ? l10n.enpDailyGreetingEveningNamed(name) : l10n.enpDailyGreetingEvening;
  }
  static String inMinutes(AppL10n l10n, int minutes) {
    if (minutes < 60) return l10n.enpDailyInMinutes(minutes);
    if (minutes < 1440) return l10n.enpDailyInHours(minutes ~/ 60);
    return l10n.enpDailyInDays(minutes ~/ 1440);
  }
}
