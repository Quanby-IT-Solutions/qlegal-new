/// Copy of the Templates screens (spec §4.6). Phase p5 keeps its strings here rather than in
/// the shared ARB files, which only phase p0 edits.
abstract final class TemplatesStrings {
  static const String title = 'Templates';
  static const String tabTemplates = 'Templates';
  static const String tabMine = 'My templates';
  static const String tabSaved = 'Saved';
  static const String uploadAction = 'Upload Word template';
  static const String searchHint = 'Search templates';
  static const String filterTitle = 'Filter templates';
  static const String filterAct = 'Notarial act';
  static const String filterSort = 'Sort';
  static const String actAll = 'All';
  static const String sortDefault = 'Default order';
  static const String sortName = 'Name A–Z';
  static const String noMatch = 'No templates match';
  static const String noMatchBody =
      'Try a different word or clear the filters.';
  static const String clearFilters = 'Clear filters';
  static const String showAll = 'Show all';
  static const String showLess = 'Show less';
  static const String draftPill = 'Draft';
  static const String continuePrefix = 'Continue';
  static const String retry = 'Retry';

  static String draftSavedLine(String time, int step, int steps) =>
      'Draft saved on this phone · $time · step $step of $steps';

  // Detail
  static const String needTitle = "What you'll need";
  static const String startFilling = 'Start filling';
  static const String resumeDraft = 'Resume draft';
  static const String startOver = 'Start over';
  static const String previewSample = 'Preview sample';
  static const String startOverTitle = 'Start over?';
  static const String startOverBody =
      'This clears the draft saved on this phone and opens a blank form.';
  static const String webOnlyTitle = 'Fill-in is on the web for this template';
  static const String webOnlyBody =
      'This template cannot be filled in on the phone yet. Open Templates on the web to fill it in.';
  static String pagesLine(int pages) => pages == 1 ? '1 page' : '$pages pages';

  // Fill-in
  static String stepLine(int n, int m, String section) =>
      'Step $n of $m · $section';
  static const String savedOnPhone = 'Saved on this phone';
  static const String savedDocUnsaved = 'Unsaved changes';
  static const String savedDocSaved = 'All changes saved';
  static const String saving = 'Saving…';
  static const String notSaved = 'Not saved — storage full';
  static const String back = 'Back';
  static String next(String section) => 'Next: $section';
  static const String previewLabel = 'Preview';
  static const String previewTooltip = 'Preview document';
  static const String moreTooltip = 'More';
  static const String menuSaveAs = 'Save as…';
  static const String menuSaveChanges = 'Save changes';
  static const String menuClear = 'Clear all fields';
  static const String menuExport = 'Export';
  static const String clearTitle = 'Clear all fields?';
  static const String clearBody =
      'Every answer in this document is removed. This cannot be undone.';
  static const String clearConfirm = 'Clear all';
  static const String cancel = 'Cancel';
  static const String draftRestored = 'Draft restored';
  static const String undo = 'Undo';
  static const String leaveTitle = 'Leave this document?';
  static const String leaveBody = 'Your draft stays on this phone.';
  static const String keepEditing = 'Keep editing';
  static const String leave = 'Leave';
  static const String saveBeforeLeavingTitle = 'Save changes before leaving?';
  static const String saveChanges = 'Save';
  static const String dontSave = "Don't save";
  static String needAttention(int n) =>
      n == 1 ? '1 field needs attention' : '$n fields need attention';
  static const String required = 'This field is required.';
  static const String invalidDate = 'Enter a valid date.';
  static const String pickDate = 'Pick a date';
  static const String pickOption = 'Choose one';
  static const String typeCustom = 'Or type custom';
  static const String customHint = 'Type your own';
  static const String useCustom = 'Use this';
  static const String searchOptions = 'Search';
  static String itemLabel(String label, int n) => '$label $n';
  static String addItem(String label) => 'Add ${label.toLowerCase()}';
  static String removeItem(String label, int n) =>
      'Remove ${label.toLowerCase()} $n';
  static const String removeTitle = 'Remove this entry?';
  static const String remove = 'Remove';
  static const String notarizationRen = 'REN — Remote Electronic Notarization';
  static const String notarizationIen =
      'IEN — In-person Electronic Notarization';

  // Preview
  static const String previewTitle = 'Preview';
  static const String previewHeader = 'Preview';
  static String emptyFields(int n) => n == 0
      ? 'Every field is filled in.'
      : (n == 1 ? '1 field is still empty.' : '$n fields are still empty.');
  static const String emptyFieldsHint = ' Tap a highlighted blank to fill it.';
  static const String showFullPage = 'Show full page';
  static const String fitWidth = 'Fit width';
  static const String saveAndUse = 'Save and use';
  static const String previewAlt = 'Document text';

  // Save and use
  static const String saveToSaved = 'Save to Saved documents';
  static const String saveToSavedSub = 'Name it; uses one saved slot';
  static String saveToSavedFull(int max) =>
      'All $max saved slots are used. Delete one to save another.';
  static const String saveToSavedEnpOnly = 'Saving is for ENP accounts.';
  static const String exportPdf = 'Export PDF';
  static const String exportPdfSub = 'Print-ready. Share or keep';
  static const String exportDocx = 'Export DOCX';
  static const String exportDocxSub = 'Editable Word document';
  static const String exportPdfDone = 'PDF ready to share.';
  static const String exportDocxDone = 'DOCX ready to share.';
  static const String exportFailed = 'Could not export.';
  static const String useInUpload = 'Use in Upload for client';
  static const String useInUploadSub =
      'Attaches the filled PDF and opens Upload for client';
  static const String useInUploadFailed =
      'Could not prepare the filled document for upload.';
  static const String nameDialogTitle = 'Name this document';
  static const String nameDialogBody = "Give it a title you'll recognise";
  static const String nameLabel = 'Title';
  static const String nameRequired = 'Enter a title.';
  static const String saveButton = 'Save';
  static const String savedToast = 'Saved to Saved documents.';
  static const String changesSavedToast = 'Changes saved.';
  static const String saveFailed =
      'Could not save. Your draft is still on this phone.';

  // Mine / Saved
  static const String uploadTitle = 'Upload Word template';
  static const String uploadWordDoc = 'Upload Word document';
  static const String blankDoc = 'Blank document';
  static const String mineEmpty =
      'No templates yet. Upload a Word document or start a blank one.';
  static const String savedEmpty =
      'Nothing saved yet. Fill in a template and use Save to Saved documents.';
  static String slotsUsed(int n, int max) => '$n of $max used';
  static const String rename = 'Rename';
  static const String delete = 'Delete';
  static const String renameTitle = 'Rename';
  static String deleteTitle(String name) => 'Delete "$name"?';
  static const String deleteBody = "This can't be undone.";
  static String deletedToast(String name) => 'Deleted "$name".';
  static const String renamedToast = 'Renamed.';
  static const String savedByEnpOnly =
      'My templates and Saved documents are for ENP accounts.';
  static const String loadFailed = 'Could not load this list.';
  static const String updatedPrefix = 'Updated';
  static const String openSaved = 'Open';

  // Upload sheet
  static const String chooseDocx = 'Choose a .docx file';
  static const String changeFile = 'Change file';
  static const String fileLabel = 'Word document';
  static const String titleLabel = 'Title';
  static const String descriptionLabel = 'Description';
  static const String optional = 'optional';
  static const String uploadButton = 'Upload';
  static const String uploading = 'Uploading…';
  static const String docxOnly = 'Choose a Word document (.docx).';
  static const String docOld =
      "Old .doc files aren't supported. Open it in Word and save as .docx.";
  static const String tooBig = 'That file is over 15 MB.';
  static const String chooseFirst = 'Choose a Word document first.';
  static const String limitReached =
      'You already have the maximum number of templates. Delete one first.';
  static const String createdToast = 'Template added.';
  static const String uploadFailed =
      'Upload failed. Check the file and try again.';
  static const String blankDialogTitle = 'Name the new document';

  // Personal template editor (web TipTap → PATCH contentHtml)
  static const String viewerTitle = 'Document';
  static const String viewerEmpty = 'This document is empty.';
  static const String editorBodyLabel = 'Document text';
  static const String editorBodyHelper =
      'Plain text edits save as HTML. Tables, images and rich formatting stay on the web.';
  static const String editorSaved = 'All changes saved';
  static const String editorSaving = 'Saving…';
  static const String editorDirty = 'Unsaved changes';
  static const String editorSaveFailed = "Couldn't save — retry on next change";
  static const String prepareOnWeb = 'Prepare on the web';
  static const String openFailed = 'This document could not be opened.';
}
