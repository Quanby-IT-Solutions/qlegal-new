/// Copy for the ENP tools pages (Recordings, Billing accounts, Qredits, invite QR).
///
/// Phase p6 does not edit ARB files (owned by p0), so its copy lives here. English only,
/// matching what web shows for the same functions.
class EnpToolsStrings {
  EnpToolsStrings._();

  // Shared
  static const String retry = 'Retry';
  static const String cancel = 'Cancel';
  static const String close = 'Close';
  static const String loadFailed = 'Could not load this page.';
  static const String noMatch = 'No results for these filters';
  static const String clearFilters = 'Clear filters';
  static const String all = 'All';

  // Recordings (spec §4.5)
  static const String recSearchHint = 'Search by document name, ENP or date';
  static const String recFilterAvailable = 'Available';
  static const String recFilterExpiring = 'Expiring soon';
  static const String recFilterExpired = 'Expired';
  static const String recEmpty = 'No recordings yet';
  static const String recEmptyHint =
      'Recordings of your sessions appear here for 90 days.';
  static const String recLatest = 'Latest';
  static const String recAccessInfo =
      'Online access lasts 90 days from the session date. Extend an '
      'appointment’s recordings to 1 year for ₱50; one payment covers all '
      'of its recordings.';
  static const String recChargesTitle = 'Qredit charges';
  static const String recChargesBody =
      '+1 Qredit if the client opts in to recording\n'
      '+1 Qredit if the ENP opts in to recording\n'
      'Recording fees are fixed and do not depend on the length of the recording.';
  static const String recExtensionsTitle = 'Extension requests';
  static const String recExtensionsEmpty = 'No extension requests';
  static const String recPlay = 'Play';
  static const String recPlayAll = 'Play all';
  static const String recDownload = 'Download';
  static const String recExtend = 'Extend access (1 year)';
  static const String recDelete = 'Delete';
  static const String recDeleteTitle = 'Delete this recording?';
  static const String recDeleteBody = 'This cannot be undone.';
  static const String recDeleted = 'Recording deleted';
  static const String recOpenFailed = 'Could not open the recording.';
  static const String recPrevious = 'Previous';
  static const String recNext = 'Next';
  static const String recExtendTitle = 'Extend recording access';
  static const String recStep1 = 'Pay ₱50 by bank transfer';
  static const String recStep2 = 'Upload your payment proof';
  static const String recStep3 = 'Wait for confirmation';
  static const String recRefLabel = 'Reference number';
  static const String recRefHint = 'From your bank transfer';
  static const String recRefMissing =
      'Enter the reference number from your bank transfer.';
  static const String recProofLabel = 'Proof of payment';
  static const String recProofPick = 'Choose a file';
  static const String recProofMissing =
      'Attach a screenshot or receipt of your bank transfer.';
  static const String recProofSend = 'Send proof';
  static const String recProofSent = 'Proof of payment sent to Quanby';
  static const String recCancelRequest = 'Cancel request';
  static const String recStartFailed = 'Could not start the extension request.';

  static String recParts(int n) => n == 1 ? '1 part' : '$n parts';
  static String recPartOf(int i, int n) => 'Part $i of $n';
  static String recDaysLeft(int d) => d == 1 ? '1 day left' : '$d days left';
  static const String recExpired = 'Expired';

  static String extStatus(String s) => switch (s) {
    'submitted' => 'Under review',
    'rejected' => 'Rejected',
    'confirmed' => 'Confirmed',
    _ => 'Awaiting proof',
  };

  // Billing accounts (spec §4.11)
  static const String billSearchHint = 'Search companies';
  static const String billGrant = 'Grant company';
  static const String billGrantTitle = 'Grant a billing company';
  static const String billCompanyName = 'Company name';
  static const String billNotes = 'Notes';
  static const String billNotesHint = 'Optional';
  static const String billCompanyMissing = 'Enter the company name.';
  static const String billGranted = 'Company added';
  static const String billEmpty = 'No billing accounts yet';
  static const String billEmptyHint =
      'Grant a company so its fees can be billed on a monthly retainer.';
  static const String billFirmReadonly =
      'View firm billing companies and remaining retainer. Your firm admin sets retainers; you can use them when quoting.';
  static const String billFirmEmptyHint =
      'Your firm admin grants billing companies. You can select them when quoting.';
  static const String billUnbilled = 'Unbilled fees';
  static const String billFilterTitle = 'Filter accounts';
  static const String billStatus = 'Status';
  static const String billRetainer = 'Retainer';
  static const String billSort = 'Sort';
  static const String billSortName = 'Name A–Z';
  static const String billSortUnbilled = 'Most unbilled';
  static const String billRetWith = 'With retainer';
  static const String billRetWithout = 'No retainer';
  static const String billNoRetainer = 'No retainer';
  static const String billRetainerCard = 'Monthly retainer';
  static const String billRemaining = 'remaining';
  static const String billMonthly = 'Monthly amount';
  static const String billPeriod = 'Period';
  static const String billCoverage = 'Coverage';
  static const String billSaveCoverage = 'Save coverage';
  static const String billCoverageSaved = 'Coverage saved';
  static const String billEndRetainer = 'End retainer';
  static const String billEndTitle = 'End this retainer?';
  static const String billEndBody =
      'The company stays, but no more fees are drawn against a retainer.';
  static const String billEnded = 'Retainer ended';
  static const String billSetRetainer = 'Set retainer';
  static const String billSetTitle = 'Set monthly retainer';
  static const String billAmount = 'Monthly amount (PHP)';
  static const String billAmountInvalid = 'Enter a whole amount above zero.';
  static const String billCoverageMissing =
      'Describe what the retainer covers.';
  static const String billRetainerSaved = 'Retainer saved';
  static const String billUsage = 'Retainer usage';
  static const String billUsageEmpty = 'No usage yet';
  static const String billStatements = 'Statements';
  static const String billStatementsEmpty = 'No statements yet';
  static const String billTerms = 'Payment terms';

  static String billTermsDays(int d) => '$d days';
  static String billStatusLabel(String s) => switch (s) {
    'active' => 'Active',
    'suspended' => 'Suspended',
    'closed' => 'Closed',
    _ => s,
  };

  // Qredits and vouchers (spec §4.12)
  static const String qrAvailable = 'Available Qredits';
  static const String qrPending = 'Pending approval';
  static const String qrDebt = 'Outstanding debt';
  static const String qrPendingNote =
      'Paid and waiting for approval — not spendable yet.';
  static const String qrDebtNote = 'Clear this debt before starting a session.';
  static const String qrBuy = 'Buy / Request Qredits';
  static const String qrAvailableSoon = 'Available soon';
  static const String qrRedeem = 'Redeem voucher';
  static const String qrRedeemSub = 'Enter a 6-character voucher code';
  static const String qrCodeLabel = 'Voucher code';
  static const String qrCodeHint = 'ABC123';
  static const String qrCodeInvalid =
      'Voucher codes are 6 letters and numbers.';
  static const String qrRedeemAction = 'Redeem';
  static String qrRedeemed(int n) =>
      n == 1 ? '1 Qredit added' : '$n Qredits added';
  static String qrDebtRepaid(int n) => '$n applied to your debt';

  // Invite QR (spec §4.13)
  static const String inviteIntro =
      'Clients scan this QR to upload documents straight to you.';
  static const String inviteShare = 'Share link';
  static const String inviteCopy = 'Copy link';
  static const String inviteCopied = 'Link copied';
  static const String inviteLoadFailed = 'Could not load your invite QR.';
  static String inviteQrLabel(String name) => 'Client upload QR for $name';
  static String inviteShareText(String name, String url) =>
      'Upload your documents to $name for notarization: $url';
}
