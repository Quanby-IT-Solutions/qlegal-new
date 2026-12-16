/// Copy for the native Notarial Book (spec §4.4). Phases do not edit the ARB files, so
/// the page's strings live here, in one place, as the web registry words them.
abstract final class NbStrings {
  static const String title = 'Notarial Book';
  static const String menuTooltip = 'More actions';
  static const String menuExportCsv = 'Export CSV';
  static const String menuExportPdf = 'Export PDF';
  static const String menuSignature = 'ENB signature';
  static const String menuIncomplete = 'Record incomplete act';
  static const String menuBulkSync = 'Bulk SC sync';
  static const String menuSubmit = 'Submit book';
  static const String menuTour = 'Tour';
  static const String back = 'Back';

  static const String viewOnlyTitle = 'View only.';
  static const String viewOnlyBody =
      "You can view, search and export this notary's notarial book and open its "
      'documents. Only the notary can submit, sync, record, void or change entries.';

  static const String tourSkip = 'Skip';
  static const String tourBack = 'Back';
  static const String tourNext = 'Next';
  static const String tourDone = 'Done';
  static const String tourClose = 'Close tour';
  static const String noSignatureSnack =
      'No ENP signature on file — add one with ENB signature.';

  static const String kpiTotal = 'Total acts';
  static const String kpiPending = 'Pending SC sync';
  static const String kpiIncomplete = 'Incomplete';
  static const String kpiVoid = 'Void';

  static const String prevMonth = 'Previous month';
  static const String nextMonth = 'Next month';
  static const String allBooksLine = 'All monthly books';
  static const String monthlyBookOpen = 'Monthly book · open';
  static const String monthlyBookClosed = 'Monthly book';

  static const String searchHint = 'Doc no., entry no., NRID';
  static const String filterTitle = 'Filter and sort';
  static const String filterMonthlyBook = 'Monthly book';
  static const String filterAllBooks = 'All monthly books';
  static const String filterActType = 'Act type';
  static const String filterAllActs = 'All act types';
  static const String filterSort = 'Sort';
  static const String sortBook = 'Latest page first';
  static const String sortNewest = 'Newest day first';

  static const String syncPending = 'Pending sync';
  static const String syncSynced = 'Synced';
  static const String syncFailed = 'Failed sync';
  static const String syncNotStarted = 'Not started';
  static const String pillVoid = 'Void';
  static const String pillIncomplete = 'Incomplete';
  static const String pillCancelled = 'Cancelled';
  static const String pillPreSigned = 'Pre-signed';
  static const String pillVoidRequest = 'Void request';
  static const String entry = 'ENTRY';
  static const String doc = 'Doc';
  static const String page = 'Page';
  static const String book = 'Book';
  static const String loadMore = 'Load more';

  static const String loadFailed =
      "We couldn't load your notarial book. Pull down to retry.";
  static const String retry = 'Retry';
  static const String emptyBook =
      'No registry entries yet. Acts are added when you end a meeting, after the '
      'document is completed.';
  static const String emptyFiltered =
      'No entries match your search or filters.';
  static const String emptyMonth =
      'No entries notarized in this monthly book yet.';
  static const String loading = 'Loading notarial book…';

  static const String syncAction = 'Sync';
  static const String syncRetry = 'Retry sync';
  static const String syncSubmitted = 'Sync submitted.';
  static const String syncFailedSnack = 'SC sync failed.';
  static const String syncNoneToDo = 'Nothing to sync.';
  static const String syncStorageExpired =
      'Storage expired. Upgrade storage before Supreme Court sync.';
  static const String syncNeedsPdf =
      'Link a meeting document to this act before Supreme Court sync.';
  static const String submitBook = 'Submit book';

  static const String storageExpiredBanner =
      'documents have expired free storage';
  static const String storageExpiringBanner = 'documents expire within 14 days';
  static const String storageCost =
      'Upgrade Storage Period costs 1 token per document for 1 year.';

  // Compliance banner.
  static const String dueLead = 'Submit your';
  static const String dueBook = 'book by';
  static const String dueRule =
      'Due within 10 days after month-end, even with no acts.';
  static const String overdueLead = 'Overdue:';
  static const String overdueRule =
      'The book was due 10 days after month-end, even with no acts.';

  // Submit sheet.
  static const String submitTitle = 'Submit notarial book';
  static const String submitIntro =
      'This emails the monthly book to ENF accreditation and uploads it to the '
      'Supreme Court.';
  static const String submitTo = 'Send to';
  static const String submitSubject = 'Subject';
  static const String submitBody = 'Body';
  static const String submitAttachment = 'Attachment';
  static const String submitSend = 'Send';
  static const String submitSending = 'Submitting…';
  static const String submitNeedText =
      'Add a subject and a message before sending.';
  static const String submitFailed =
      'Could not email the monthly notarial book.';
  static const String enfEmail = 'ens.enfaccreditation@judiciary.gov.ph';

  // Bulk sync sheet.
  static const String bulkTitle = 'Bulk SC sync';
  static const String bulkIntro =
      'Submit every pending entry in your book to the Supreme Court.';
  static const String bulkNone = 'No pending entries. Everything is synced.';
  static const String bulkAction = 'Sync';
  static const String bulkRunning = 'Syncing…';

  // Incomplete act.
  static const String incTitle = 'Record incomplete notarial act';
  static const String incIntro =
      'Log the reasons and circumstances when an electronic notarial act was not '
      'completed (ENB rule b).';
  static const String incDocTitle = 'Document / session title';
  static const String incDocHint = 'e.g. Deed of Sale, session aborted';
  static const String incActType = 'Intended notarial act type';
  static const String incPrincipal = 'Principal name';
  static const String incPrincipalHint = 'e.g. Juan Dela Cruz';
  static const String incReason = 'Reason not completed';
  static const String incCircumstances = 'Circumstances';
  static const String incRequired =
      'Title, principal name, reason and circumstances are required.';
  static const String incSave = 'Record in ENB';
  static const String incSaving = 'Saving…';
  static const String incDone =
      'Incomplete act recorded in the Electronic Notarial Book.';
  static const String incFailed = 'Could not record the incomplete act.';

  // Signature.
  static const String sigTitle = 'ENB signature';
  static const String sigIntro =
      'This is the signature printed on your notarial register certification.';
  static const String sigNone = 'No signature on file. Draw one below.';
  static const String sigCurrent = 'Current signature';
  static const String sigDraw = 'Draw your signature';
  static const String sigClear = 'Clear';
  static const String sigSave = 'Save signature';
  static const String sigRemove = 'Remove saved signature';
  static const String sigEmpty = 'Draw your signature before saving.';
  static const String sigSaved = 'Signature saved.';
  static const String sigRemoved = 'Signature removed.';
  static const String sigFailed = 'Could not save the signature.';

  // Export.
  static const String exportDone = 'Book exported.';
  static const String exportPdfDone = 'Notarial register PDF ready to share.';
  static const String exportEmpty = 'There are no entries to export.';
  static const String exportFailed = 'Could not export the book.';

  // Entry detail.
  static const String detailTitle = 'Entry';
  static const String detailNotarialAct = 'Notarial act';
  static const String detailPrincipals = 'Principals and witnesses';
  static const String detailLocation = 'Location';
  static const String detailPurpose = 'Purpose';
  static const String detailFee = 'Fee';
  static const String detailRemarks = 'Remarks';
  static const String detailNrid = 'Supreme Court registry';
  static const String detailDocument = 'Notarized document';
  static const String detailTrail = 'Verification trail';
  static const String detailSignatures = 'ENB electronic signatures';
  static const String detailAttestations = 'Notarial acknowledgments';
  static const String detailAccess = 'ENB access requests';
  static const String detailPrincipalsLabel = 'Principal(s)';
  static const String detailWitnessesLabel = 'Witnesses';
  static const String detailNone = 'None';
  static const String detailDateTime = 'Date and time';
  static const String detailDocPageBook = 'Doc / page / book';
  static const String detailMode = 'Mode';
  static const String detailPurposeNotarization = 'Purpose of notarization';
  static const String detailPurposeRequest = 'Purpose of request';
  static const String detailSigningMode = 'Signing mode';
  static const String detailPreSigned =
      'Pre-signed: the principal signed the uploaded PDF before the session; the ENP '
      'applied the notarial seal during the session.';
  static const String detailPrincipalId = 'Principal ID';
  static const String detailWitnessId = 'Witness ID';
  static const String detailNridLabel = 'NRID';
  static const String detailNrnLabel = 'Registry entry (NRN)';
  static const String detailEnvironment = 'SC environment';
  static const String detailProjectUuid = 'Project UUID';
  static const String detailPassword = 'Document password';
  static const String detailVerification = 'Verification code';
  static const String detailCopy = 'Copy';
  static const String detailCopied = 'Copied';
  static const String detailLoadCode = 'Load verification code';
  static const String detailCopyCode = 'Copy verification code';
  static const String detailCodeLoaded = 'Verification code loaded.';
  static const String detailNoCode =
      'No verification code is available for this document yet.';
  static const String detailView = 'View';
  static const String detailDownload = 'Download';
  static const String detailVerify = 'Verify document';
  static const String detailRevised =
      'A corrected copy was issued; this is the current code.';
  static const String detailOpening = 'Opening…';
  static const String detailPdfNotReady =
      'The notarized copy is still being prepared. Try again in a moment.';
  static const String detailPdfFailed =
      'Could not open the notarized document.';
  static const String detailNoSignatures =
      'No electronic signatures recorded for this entry yet.';
  static const String detailSignaturesRule =
      'Rule 4 · live session · principal and witness e-signatures.';
  static const String detailTrailShow = 'Show';
  static const String detailTrailHide = 'Hide';
  static const String detailTrailEmpty = 'No activity recorded yet.';
  static const String detailTrailFailed =
      'We could not load the verification trail.';
  static const String detailCancelled = 'This booking was cancelled.';
  static const String detailReason = 'Reason';
  static const String detailCircumstances = 'Circumstances';
  static const String detailIsVoid = 'This notarial book entry is void.';
  static const String detailClientRequest = 'Client request';
  static const String detailSyncFailedTitle = 'SC sync failed';
  static const String detailAccessRequested = 'Requested';
  static const String detailReview = 'Review request';
  static const String detailUpgrade = 'Upgrade storage';
  static const String detailUpgradeTitle = 'Upgrade storage period';
  static const String detailUpgradeBody =
      'This keeps the notarized document for 1 more year and uses 1 token. Buy tokens '
      'on the web portal if you have none.';
  static const String detailUpgradeConfirm = 'Use 1 token';
  static const String detailUpgraded = 'Storage extended by 1 year.';
  static const String detailStorageExpired = 'Storage expired';
  static const String detailStorageExpiring = 'Storage expiring';
  static const String detailMarkVoid = 'Mark as void';
  static const String detailReviewVoid = 'Review and mark void';
  static const String detailMore = 'More actions';
  static const String detailLoadFailed = 'Could not load this entry.';

  // Void.
  static const String voidTitle = 'Mark this entry as void?';
  static const String voidBody =
      'This marks the notarial book entry as void. Enter the void reason. You cannot '
      'undo this from the book list.';
  static const String voidClientReason = 'Client reason';
  static const String voidReasonLabel = 'Void reason';
  static const String voidReasonHint = 'Enter the void reason…';
  static const String voidConfirm = 'Mark as void';
  static const String voidWorking = 'Voiding…';
  static const String voidDone = 'Entry marked as void.';
  static const String voidFailed = 'Could not void this entry.';
  static const String voidNeedReason = 'Enter a void reason.';

  // Access request decision.
  static const String decideTitle = 'ENB access request';
  static const String decideGrant = 'Grant';
  static const String decideRefuse = 'Refuse';
  static const String decideRefusalLabel = 'Reason for refusing';
  static const String decideRefusalNeed = 'Enter a reason for refusing.';
  static const String decideSignatureNeed =
      'Your ENP signature is required to grant access. Add one under ENB signature.';
  static const String decideGranted = 'Access granted.';
  static const String decideRefused = 'Access refused.';
  static const String decideFailed = 'Could not record the decision.';
  static const String decideCtc =
      'Certified true copy requests are handled on the web portal.';
  static const String requestInspect = 'Inspect';
  static const String requestCopy = 'Copy';
  static const String requestDisposal = 'Disposal';
  static const String outcomePending = 'Pending';
  static const String outcomeGranted = 'Granted';
  static const String outcomeRefused = 'Refused';

  static const String cancel = 'Cancel';
  static const String close = 'Close';
  static const String done = 'Done';
}
