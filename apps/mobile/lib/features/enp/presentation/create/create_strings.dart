/// Copy for the Upload for client flow (spec §4.14). Kept here because phases do not edit
/// the shared ARB files. Wording follows the web `EnpUploadForClientDialog`.
abstract final class UploadForClientStrings {
  static const String stepClient = 'Client and documents';
  static const String stepDetails = 'Document details';
  static const String stepQuote = 'Set quote and send';
  static String stepOf(int n) => 'Step $n of 3';

  static const String intro =
      'Already have the correct document? Upload it for your client, fill in the '
      'document details, then send the quote. The client receives it ready to pay.';

  static const String clientLabel = 'Client';
  static const String clientPlaceholder = 'Choose a client';
  static const String clientChange = 'Change';
  static const String clientSearchHint = 'Search clients by name or email';
  static const String clientSearchPrompt =
      'Type a client name or email to search registered clients.';
  static const String clientNoMatch = 'No clients match that search.';
  static const String clientLoading = 'Loading clients';
  static const String clientLoadFailed = 'Could not load clients.';
  static const String clientSheetTitle = 'Choose a client';

  static const String sessionModeLabel = 'Session mode';
  static const String modeRemote = 'Remote (online)';
  static const String modeInPerson = 'In person';
  static const String modeHybrid = 'Hybrid';
  static const String appearanceLabel = 'Client appearance';
  static const String appearanceInPerson = 'In person';
  static const String appearanceRemote = 'Online';
  static const String titleLabel = 'Title';
  static const String titleHint = 'Defaults from file name';
  static const String noteLabel = 'Note';
  static const String noteHint = 'Context for the client';
  static const String optional = 'optional';

  static const String documentsHeading = 'Documents';
  static const String documentsSelectClientFirst =
      'Select a client before attaching documents.';
  static const String addDocuments = 'Add documents';
  static const String addMore = 'Add more';
  static const String uploading = 'Uploading';
  static const String uploadFailed = 'Upload failed';
  static const String retry = 'Retry';
  static const String remove = 'Remove';
  static const String uploaded = 'Uploaded';
  static String uploadedCount(int n) =>
      n == 1 ? '1 document attached' : '$n documents attached';

  static const String docTypeLabel = 'Document type';
  static const String docTypeOtherLabel = 'Name of the document type';
  static const String actLabel = 'Notarial act';
  static const String purposeLabel = 'Purpose of notarization';
  static const String purposeHint = 'Why the client needs this notarized';
  static const String clientSignsLabel = 'The client signs this document';
  static const String clientNotSigner =
      'The client is only the requester and does not sign';
  static const String signerCountLabel = 'Number of signers';
  static const String signerCountHelper =
      'You add each signer\'s name and email on the quote.';
  static String documentNumber(int index, String name) =>
      'Document $index of ${name.isEmpty ? '' : name}'.trim();

  static const String back = 'Back';
  static const String next = 'Next';
  static const String cancel = 'Cancel';
  static const String leaveTitle = 'Discard this upload?';
  static const String leaveBody =
      'The documents you attached stay with the client\'s account, but this '
      'request is not sent.';
  static const String leaveKeep = 'Keep editing';
  static const String leaveDiscard = 'Discard';

  static const String errSelectClient = 'Select a client to continue.';
  static const String errAttach = 'Attach at least one document to continue.';
  static const String errUploading = 'Wait for the uploads to finish.';
  static const String errSigners = 'Set the number of signers (1 to 20).';
  static const String errType = 'Choose the document type.';
  static const String errTypeOther = 'Enter the name of the document type.';
  static const String errAct = 'Choose the notarial act.';
  static const String errPurpose = 'Enter the purpose of notarization.';
  static const String errNotEnp = 'This form is available to notaries.';
  static const String errNoProfile =
      'Your profile is still loading. Try again.';

  static String sentTo(String name) =>
      'Sent to $name. They can pay the quote right away.';
  static const String quoteTitle = 'Set quote and send';
  static String quoteDescription(String name) =>
      '$name receives the document with this quote and can pay right away.';
}
