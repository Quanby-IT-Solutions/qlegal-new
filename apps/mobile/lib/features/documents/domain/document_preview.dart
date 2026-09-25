import 'package:mobile/features/documents/domain/document_status.dart';

/// A document the user is reading (DOC-3, FR-DOC-07).
class PreviewDocument {
  const PreviewDocument({
    required this.id,
    required this.title,
    required this.pageCount,
    this.pagePaths = const <String>[],
    this.status,
    this.updatedAt,
  });

  final String id;
  final String title;

  /// How many pages there are. Kept separate from [pagePaths] because the count is known
  /// from metadata before any page has been fetched — "Page 1 of 3" should not wait for a
  /// download to be able to say "of 3".
  final int pageCount;

  /// Local paths to the rendered pages, where they exist.
  final List<String> pagePaths;

  /// Where the document has reached, for the summary card the reference draws above the
  /// preview. Null where the caller has none — the card then says only what it knows.
  final PlainStatus? status;

  /// When the row was last changed. Null rather than invented.
  final DateTime? updatedAt;

  bool get isAvailable => pagePaths.isNotEmpty;
}

/// Zoom, as a value rather than a widget's private state (FR-DOC-07, SF-14).
///
/// **A type, so pinch and the buttons cannot disagree.** The buttons exist because pinch
/// is a two-finger gesture and is exactly what an arthritic hand cannot do — SF-14's
/// "large controls each with a simple tap equivalent". Two code paths setting a scale
/// independently is how the label ends up saying 150% while the page shows 200%.
class PreviewZoom {
  const PreviewZoom(this.scale);

  const PreviewZoom.fitted() : scale = minimum;

  final double scale;

  /// The whole page on screen. Not below 1: a document zoomed out past fitting is smaller
  /// than the screen for no reason, and for this product's user it is unreadable.
  static const double minimum = 1;

  /// Four times is where a scanned page stops gaining detail and starts being a blur.
  static const double maximum = 4;

  /// One step. Multiplicative rather than additive so each tap makes the same *visible*
  /// difference — a fixed +0.5 is a large jump at 1× and barely noticeable at 3.5×.
  static const double step = 1.5;

  bool get canZoomIn => scale < maximum;
  bool get canZoomOut => scale > minimum;
  bool get isFitted => scale <= minimum;

  PreviewZoom zoomIn() => PreviewZoom((scale * step).clamp(minimum, maximum));

  PreviewZoom zoomOut() => PreviewZoom((scale / step).clamp(minimum, maximum));

  PreviewZoom to(double next) => PreviewZoom(next.clamp(minimum, maximum));

  /// What the announcement says. Rounded, because "Zoom 149%" is noise.
  int get percent => (scale * 100).round();

  @override
  bool operator ==(Object other) =>
      other is PreviewZoom && other.scale == scale;

  @override
  int get hashCode => scale.hashCode;
}

/// Where the reader is in the document.
class PreviewPosition {
  const PreviewPosition({required this.pageIndex, required this.pageCount})
    : assert(pageCount > 0, 'a document with no pages is not previewable');

  final int pageIndex;
  final int pageCount;

  /// 1-based, for "Page 1 of 3".
  int get position => pageIndex + 1;

  bool get canGoBack => pageIndex > 0;
  bool get canGoForward => pageIndex < pageCount - 1;

  /// Moves one page. Out of range is a no-op rather than a wrap: reaching the last page
  /// and being returned to the first would look like the document restarting.
  PreviewPosition back() => canGoBack
      ? PreviewPosition(pageIndex: pageIndex - 1, pageCount: pageCount)
      : this;

  PreviewPosition forward() => canGoForward
      ? PreviewPosition(pageIndex: pageIndex + 1, pageCount: pageCount)
      : this;
}

// Kept on this branch after the upstream pull (FR-DOC-08).
//
// The mobile branch moved this validation into `document_preview_screen.dart` — a screen
// this branch does not take, because the Notario preview is its own. The rule belongs in
// the domain either way: it decides what a rename *means*, not how it looks, and the
// screen that calls it is the one thing here that is still being redesigned.

/// Why a rename was refused (FR-DOC-08).
enum RenameRejection {
  /// Nothing, or only whitespace. A document called nothing is one the user cannot find.
  empty,

  /// The same name it already had.
  unchanged,
}

/// Validates a new title before anything is sent (FR-DOC-08).
class DocumentRename {
  const DocumentRename._();

  /// Trims, but does not otherwise alter what the user typed.
  ///
  /// **No case-folding, no character stripping.** A user who names a file
  /// `Deed — 14 Mabini St.` meant that; a rename that quietly rewrites it is one they will
  /// not trust with anything else.
  static String normalise(String value) => value.trim();

  static RenameRejection? reject({
    required String current,
    required String proposed,
  }) {
    final String next = normalise(proposed);
    if (next.isEmpty) return RenameRejection.empty;
    if (next == normalise(current)) return RenameRejection.unchanged;
    return null;
  }
}
