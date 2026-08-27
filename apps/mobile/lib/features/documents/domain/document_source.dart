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

  /// A file already on the device.
  deviceFile,

  /// The OS document picker's cloud providers — Drive, iCloud, OneDrive.
  ///
  /// Not three separate integrations: both platforms expose cloud providers *through* the
  /// system picker, so a per-vendor SDK would be three sets of credentials and three
  /// consent screens for something the OS already does.
  cloud,
}
