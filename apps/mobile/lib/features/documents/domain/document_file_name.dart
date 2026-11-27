/// The name a saved document carries on the phone, without its `.pdf`.
///
/// **One name for both places the user meets the file** (SHIP-1). Android's Downloads
/// folder was offered `'$title.pdf'` while the title already ended in `.pdf`, so the
/// file arrived as `deed.pdf.pdf`; the iPhone's copy in Files was named after the
/// database id (`<uuid>-notarized.pdf`), which nobody can recognise. Both now come from
/// here.
///
/// - A trailing `.pdf` on the title is dropped (any case), so the extension is added once.
/// - Characters a file system refuses, and path separators, become spaces: a title is
///   user input and must never name a folder.
/// - A sealed copy reads `(notarized)`, which also keeps it apart from an unsealed copy
///   of the same document saved earlier — the reason the old `-notarized` suffix existed.
/// - [disambiguator] is appended only when another document on the list shares the
///   title, so two documents never overwrite each other's file.
String documentFileName(
  String? title, {
  required bool sealed,
  String? disambiguator,
}) {
  String base = (title ?? '')
      .replaceAll(_refused, ' ')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();
  while (base.toLowerCase().endsWith('.pdf')) {
    base = base.substring(0, base.length - 4).trimRight();
  }
  // Leading dots would hide the file on both platforms.
  base = base.replaceFirst(RegExp(r'^\.+'), '').trim();
  if (base.length > _maxTitleLength) {
    base = base.substring(0, _maxTitleLength).trimRight();
  }
  // l10n-exempt-start: a file name on disk, not display copy — translating it would give
  // one document two names depending on the language it was saved in.
  if (base.isEmpty) base = 'Document';
  final String suffix = sealed ? ' (notarized)' : '';
  // l10n-exempt-end
  final String tag = disambiguator == null || disambiguator.isEmpty
      ? ''
      : ' ${disambiguator.length > 8 ? disambiguator.substring(0, 8) : disambiguator}';
  return '$base$suffix$tag';
}

/// Whether [title] names more than one document in [titles], compared as file names are.
bool documentTitleIsShared(String? title, Iterable<String?> titles) {
  final String key = documentFileName(title, sealed: false).toLowerCase();
  return titles
          .where(
            (String? t) =>
                documentFileName(t, sealed: false).toLowerCase() == key,
          )
          .length >
      1;
}

/// Path separators, the characters Windows-style and Android file systems refuse, and
/// control characters.
final RegExp _refused = RegExp(r'[\\/:*?"<>|\x00-\x1F\x7F]');

/// Leaves room for the suffix, the tag and `.pdf` well inside the 255-byte limit.
const int _maxTitleLength = 120;
