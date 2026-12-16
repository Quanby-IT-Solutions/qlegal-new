/// Copy for the IEN redesign (ENP spec §4.17). Phases do not edit the ARB files, so the
/// strings that are new to the hub, the stepper and the handoff screen live here. Every
/// string the earlier IEN screens used stays in the ARB catalogue and is read from there.
class IenStrings {
  const IenStrings._();

  // Entry.
  static const String entryReady = 'Ready';

  // Hub.
  static const String beforeYouStart = 'Before you start';
  static const String edstSaved = 'eDST details saved';
  static const String edstPending = 'eDST details needed';
  static const String edstUnknown = 'eDST details';
  static const String edstNone = 'No stamped documents need eDST details.';
  static const String livenessTitle = "Today's liveness check";
  static const String livenessDone = 'Done today';
  static const String livenessPending = 'Not done yet';
  static const String locationTitle = 'Signing location';
  static const String locationSet = 'Set and still valid';
  static const String locationPending =
      'Set it where the signing happens, once a document is prepared.';
  static const String locationNeedsPrepare =
      'Available once a document is prepared.';
  static const String actionSet = 'Set';
  static const String actionStart = 'Start';
  static const String actionAdd = 'Add';
  static const String hubFootnote =
      'Each document walks 7 steps. The app resumes where the server says you are.';
  static const String hubHelp = 'About this session';
  static const String hubLoading = 'Loading the session';

  static String documentsHeading(int n) => 'Documents · $n';
  static String summaryLine(int documents, int witnesses) {
    final String docs = documents == 1 ? '1 document' : '$documents documents';
    final String wit = witnesses == 0
        ? ''
        : witnesses == 1
        ? ' · 1 witness'
        : ' · $witnesses witnesses';
    return '$docs$wit · In-person';
  }

  static String stepOf(int step, int total, String label) =>
      'Step $step of $total · $label';
  static String continueWith(String title) => 'Continue: $title';
  static const String continueDone = 'Review documents';

  // Stepper.
  static const String prepareFirst = 'Prepare the session first.';
  static const String stepSigners = 'Signers';
  static const String stepPlot = 'Signature fields';
  static const String stepPrepare = 'Prepare session';
  static const String stepLocation = 'Signing location';
  static const String stepSend = 'Send sign links';
  static const String stepSeal = 'Sign and seal';
  static const String stepBook = 'Notarial book';

  static const List<String> stepTitles = <String>[
    stepSigners,
    stepPlot,
    stepPrepare,
    stepLocation,
    stepSend,
    stepSeal,
    stepBook,
  ];

  static String stepsHeader(String when, int step, int total) =>
      '$when · Step $step of $total';
  static const String stepsAllDone = 'All steps done';

  static const String signersSummaryNone = 'No extra signers on this quote.';
  static String signersSummary(int count) =>
      count == 1 ? '1 extra signer saved' : '$count extra signers saved';
  static const String plotSummary = 'Signature fields placed';
  static const String prepareSummary = 'Session prepared';
  static const String locationSummary = 'Location captured';
  static const String sendSummary = 'Sign links sent';
  static const String sealSummary = 'Signed and sealed';
  static const String bookSummary = 'Notarial book complete';

  // Plot hand-off and return.
  static const String plotWebHint =
      'Opens the QSign placement page (web view). Tap Plot signature fields, place them, then Complete.';
  static const String plotChecking = 'Checking the fields…';
  static const String plotFinished =
      'Signature fields placed. Checking the server.';
  static const String plotKept =
      'Fields saved so far are kept. Re-open plotter to finish.';
  static const String plotLoadFailed =
      "The placement page didn't load. Check your connection and try again.";
  static const String sealChecking = 'Checking who has signed…';

  // Handoff screen.
  static const String handoffScan =
      'Ask the client to scan this in the NotarioPH app.';
  static const String handoffWhoSigned = 'Who has signed';
  static const String handoffWaitingToSign = 'Waiting to sign';
  static const String handoffSignedPill = 'Signed';
  static const String handoffWaiting = 'Waiting';
  static const String handoffOpen = 'Hand over the sign links';
  static const String handoffBookOpen = 'Show book QR';
  static const String handoffClose = 'Done handing over';
  static String handoffCopyTip(String what) => 'Copy $what';

  // Completed.
  static const String completedSealed = 'Sealed';
  static String completedRow(String title, {String? entryNumber}) {
    final entry = (entryNumber ?? '').trim();
    if (entry.isEmpty) return '$title · sealed';
    return '$title · sealed · Entry $entry';
  }
}
