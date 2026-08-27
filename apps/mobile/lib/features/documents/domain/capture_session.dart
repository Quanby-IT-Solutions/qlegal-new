import 'dart:collection';

/// One photographed page (FR-DOC-02).
class CapturedPage {
  const CapturedPage({
    required this.id,
    required this.path,
    this.isDeskewed = false,
  });

  final String id;

  /// Where the image sits on the device. A path rather than bytes: a twelve-page capture
  /// held in memory is an out-of-memory crash on the low-tier Android the TOR names.
  final String path;

  /// Whether edge detection and de-skew were applied.
  ///
  /// FR-DOC-02 says "where feasible", so this records what actually happened rather than
  /// implying it always does. A page that was not de-skewed is still a page.
  final bool isDeskewed;

  CapturedPage copyWith({String? path, bool? isDeskewed}) => CapturedPage(
    id: id,
    path: path ?? this.path,
    isDeskewed: isDeskewed ?? this.isDeskewed,
  );

  @override
  bool operator ==(Object other) =>
      other is CapturedPage &&
      other.id == id &&
      other.path == path &&
      other.isDeskewed == isDeskewed;

  @override
  int get hashCode => Object.hash(id, path, isDeskewed);
}

/// A multi-page camera capture (FR-DOC-02, FR-DOC-04).
///
/// **Immutable, and every operation returns a new session.** The reason is AC 4: "a
/// multi-page capture is **never restarted**". A mutable list that an upload failure could
/// clear is one `catch` block away from losing eleven photographs a user spent ten minutes
/// taking — and the person most likely to lose them is the one least likely to retake
/// them. Making the session a value means the upload layer *cannot* reach in and empty it.
class CaptureSession {
  CaptureSession(List<CapturedPage> pages)
    : _pages = List<CapturedPage>.unmodifiable(pages);

  const CaptureSession.empty() : _pages = const <CapturedPage>[];

  final List<CapturedPage> _pages;

  UnmodifiableListView<CapturedPage> get pages =>
      UnmodifiableListView<CapturedPage>(_pages);

  /// The count shown on screen (FR-DOC-02).
  int get pageCount => _pages.length;

  bool get isEmpty => _pages.isEmpty;

  CaptureSession add(CapturedPage page) =>
      CaptureSession(<CapturedPage>[..._pages, page]);

  /// Replaces one page, keeping its position (FR-DOC-02, per-page retake).
  ///
  /// **Position is kept deliberately.** Retaking page 3 of a deed and having it reappear
  /// at the end would reorder a legal document, and the user would have to notice.
  CaptureSession retake(String id, CapturedPage replacement) =>
      CaptureSession(<CapturedPage>[
        for (final CapturedPage page in _pages)
          if (page.id == id) replacement.copyWith() else page,
      ]);

  CaptureSession remove(String id) => CaptureSession(<CapturedPage>[
    for (final CapturedPage page in _pages)
      if (page.id != id) page,
  ]);

  /// Moves a page one position toward the front.
  ///
  /// **Single-step moves, not a drag.** SF-14 requires large controls "each with a simple
  /// tap equivalent", and drag-to-reorder is the interaction a user with a tremor or a
  /// stylus cannot complete. Up and down are taps; the order they produce is identical.
  CaptureSession moveUp(String id) => _move(id, -1);

  CaptureSession moveDown(String id) => _move(id, 1);

  CaptureSession _move(String id, int delta) {
    final int index = _pages.indexWhere((CapturedPage p) => p.id == id);
    if (index < 0) return this;
    final int target = index + delta;
    // Out of range is a no-op rather than a wrap: moving page 1 up should do nothing, not
    // send it to the back.
    if (target < 0 || target >= _pages.length) return this;
    final List<CapturedPage> next = List<CapturedPage>.of(_pages);
    next.insert(target, next.removeAt(index));
    return CaptureSession(next);
  }

  bool canMoveUp(String id) =>
      _pages.indexWhere((CapturedPage p) => p.id == id) > 0;

  bool canMoveDown(String id) {
    final int index = _pages.indexWhere((CapturedPage p) => p.id == id);
    return index >= 0 && index < _pages.length - 1;
  }

  /// The 1-based position of [id], for "Page 3 of 5".
  int? positionOf(String id) {
    final int index = _pages.indexWhere((CapturedPage p) => p.id == id);
    return index < 0 ? null : index + 1;
  }
}
