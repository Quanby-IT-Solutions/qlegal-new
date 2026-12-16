import 'package:mobile/core/l10n/l10n.dart';

/// Thin l10n accessors for IEN redesign copy. Prefer context.l10n keys directly when convenient.
abstract final class IenStrings {
  IenStrings._();
  static String entryReady(AppL10n l10n) => l10n.enpIenUiEntryReady;
  static String beforeYouStart(AppL10n l10n) => l10n.enpIenUiBeforeYouStart;
  static String edstSaved(AppL10n l10n) => l10n.enpIenUiEdstSaved;
  static String edstPending(AppL10n l10n) => l10n.enpIenUiEdstPending;
  static String edstUnknown(AppL10n l10n) => l10n.enpIenUiEdstUnknown;
  static String edstNone(AppL10n l10n) => l10n.enpIenUiEdstNone;
  static String livenessTitle(AppL10n l10n) => l10n.enpIenUiLivenessTitle;
  static String livenessDone(AppL10n l10n) => l10n.enpIenUiLivenessDone;
  static String livenessPending(AppL10n l10n) => l10n.enpIenUiLivenessPending;
  static String locationTitle(AppL10n l10n) => l10n.enpIenUiLocationTitle;
  static String locationSet(AppL10n l10n) => l10n.enpIenUiLocationSet;
  static String locationPending(AppL10n l10n) => l10n.enpIenUiLocationPending;
  static String locationNeedsPrepare(AppL10n l10n) => l10n.enpIenUiLocationNeedsPrepare;
  static String actionSet(AppL10n l10n) => l10n.enpIenUiActionSet;
  static String actionStart(AppL10n l10n) => l10n.enpIenUiActionStart;
  static String actionAdd(AppL10n l10n) => l10n.enpIenUiActionAdd;
  static String hubFootnote(AppL10n l10n) => l10n.enpIenUiHubFootnote;
  static String hubHelp(AppL10n l10n) => l10n.enpIenUiHubHelp;
  static String hubLoading(AppL10n l10n) => l10n.enpIenUiHubLoading;
  static String continueDone(AppL10n l10n) => l10n.enpIenUiContinueDone;
  static String prepareFirst(AppL10n l10n) => l10n.enpIenUiPrepareFirst;
  static String stepSigners(AppL10n l10n) => l10n.enpIenUiStepSigners;
  static String stepPlot(AppL10n l10n) => l10n.enpIenUiStepPlot;
  static String stepPrepare(AppL10n l10n) => l10n.enpIenUiStepPrepare;
  static String stepLocation(AppL10n l10n) => l10n.enpIenUiStepLocation;
  static String stepSend(AppL10n l10n) => l10n.enpIenUiStepSend;
  static String stepSeal(AppL10n l10n) => l10n.enpIenUiStepSeal;
  static String stepBook(AppL10n l10n) => l10n.enpIenUiStepBook;
  static String stepsAllDone(AppL10n l10n) => l10n.enpIenUiStepsAllDone;
  static String signersSummaryNone(AppL10n l10n) => l10n.enpIenUiSignersSummaryNone;
  static String plotSummary(AppL10n l10n) => l10n.enpIenUiPlotSummary;
  static String prepareSummary(AppL10n l10n) => l10n.enpIenUiPrepareSummary;
  static String locationSummary(AppL10n l10n) => l10n.enpIenUiLocationSummary;
  static String sendSummary(AppL10n l10n) => l10n.enpIenUiSendSummary;
  static String sealSummary(AppL10n l10n) => l10n.enpIenUiSealSummary;
  static String bookSummary(AppL10n l10n) => l10n.enpIenUiBookSummary;
  static String plotWebHint(AppL10n l10n) => l10n.enpIenUiPlotWebHint;
  static String plotChecking(AppL10n l10n) => l10n.enpIenUiPlotChecking;
  static String plotFinished(AppL10n l10n) => l10n.enpIenUiPlotFinished;
  static String plotKept(AppL10n l10n) => l10n.enpIenUiPlotKept;
  static String plotLoadFailed(AppL10n l10n) => l10n.enpIenUiPlotLoadFailed;
  static String sealChecking(AppL10n l10n) => l10n.enpIenUiSealChecking;
  static String handoffScan(AppL10n l10n) => l10n.enpIenUiHandoffScan;
  static String handoffWhoSigned(AppL10n l10n) => l10n.enpIenUiHandoffWhoSigned;
  static String handoffWaitingToSign(AppL10n l10n) => l10n.enpIenUiHandoffWaitingToSign;
  static String handoffSignedPill(AppL10n l10n) => l10n.enpIenUiHandoffSignedPill;
  static String handoffWaiting(AppL10n l10n) => l10n.enpIenUiHandoffWaiting;
  static String handoffOpen(AppL10n l10n) => l10n.enpIenUiHandoffOpen;
  static String handoffBookOpen(AppL10n l10n) => l10n.enpIenUiHandoffBookOpen;
  static String handoffClose(AppL10n l10n) => l10n.enpIenUiHandoffClose;
  static String completedSealed(AppL10n l10n) => l10n.enpIenUiCompletedSealed;
  static String documentsHeading(AppL10n l10n, int n) => l10n.enpIenUiDocumentsHeading(n);
  static String stepOf(AppL10n l10n, int step, int total, String label) => l10n.enpIenUiStepOf(step, total, label);
  static String continueWith(AppL10n l10n, String title) => l10n.enpIenUiContinueWith(title);
  static String stepsHeader(AppL10n l10n, String when, int step, int total) => l10n.enpIenUiStepsHeader(when, step, total);
  static String signersSummary(AppL10n l10n, num count) => l10n.enpIenUiSignersSummary(count);
  static String handoffCopyTip(AppL10n l10n, String what) => l10n.enpIenUiHandoffCopyTip(what);
  static List<String> stepTitles(AppL10n l10n) => <String>[
    l10n.enpIenUiStepSigners,
    l10n.enpIenUiStepPlot,
    l10n.enpIenUiStepPrepare,
    l10n.enpIenUiStepLocation,
    l10n.enpIenUiStepSend,
    l10n.enpIenUiStepSeal,
    l10n.enpIenUiStepBook,
  ];
  static String summaryLine(AppL10n l10n, int documents, int witnesses) {
    final String docs = l10n.enpIenUiSummaryDocs(documents);
    final String wit = witnesses == 0
        ? ''
        : witnesses == 1
        ? l10n.enpIenUiSummaryWitnessOne
        : l10n.enpIenUiSummaryWitnessMany(witnesses);
    return docs + wit + l10n.enpIenUiSummaryInPerson;
  }
  static String completedRow(AppL10n l10n, String title, {String? entryNumber}) {
    final entry = (entryNumber ?? '').trim();
    if (entry.isEmpty) return l10n.enpIenUiCompletedRowSealed(title);
    return l10n.enpIenUiCompletedSealedEntry(title, entry);
  }
}
