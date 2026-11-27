/// Where a document comes from (FR-DOC-01).
///
/// **Three routes, on one screen.** The criterion is explicit and the proposed mock draws
/// all three; the binding Annex A-2 sheet draws only "Tap to choose a file". Built to the
/// criterion and recorded as `WN-042` — a screen with one route is not a choice, and the
/// user this product is written for is the one holding a paper document, whom "choose a
/// file" does not help at all.
enum DocumentSource {
  /// Photograph paper pages, one at a time (FR-DOC-02).
  ///
  /// **First deliberately.** The ticket's user story is "a user with a paper document",
  /// and the order of a list is a recommendation whether or not it is meant as one.
  photos,

  /// A file, wherever the system picker can reach one — this phone, Drive, iCloud,
  /// OneDrive.
  ///
  /// **There used to be a third route, "Browse cloud files", and it was this one.** Both
  /// platforms expose cloud providers *through* the system picker, so `cloud` opened the
  /// identical `_file()` call — the screen drew two tiles that did the same thing under
  /// different names, and a user who wanted a file from Drive could reach it from either.
  /// Removing the tile removes the duplicate, not the capability; the subtitle names the
  /// cloud so it is still advertised where the route actually is.
  ///
  /// This also keeps the reason a per-vendor SDK was never the answer: it would be three
  /// sets of credentials and three consent screens for something the OS already does.
  deviceFile,
}
