import 'package:mobile/features/enp/data/enp_appointments.dart';

/// Visual phase of an incoming-request card in the stack (spec §9.4).
enum IncomingRequestPhase {
  /// No card.
  hidden,

  /// New open-pool upload ready to Approve / Not now.
  offer,

  /// Claim succeeded; offer Send quote / Later.
  approved,

  /// Another notary claimed first (HTTP 409 / conflict).
  taken,
}

/// One incoming-request card inside the stack.
class IncomingRequestItem {
  const IncomingRequestItem({
    required this.record,
    this.phase = IncomingRequestPhase.offer,
    this.estimateTokens,
    this.busy = false,
  });

  final EnpRecord record;
  final IncomingRequestPhase phase;
  final int? estimateTokens;
  final bool busy;

  String get id => record.id;

  IncomingRequestItem copyWith({
    EnpRecord? record,
    IncomingRequestPhase? phase,
    int? estimateTokens,
    bool clearEstimate = false,
    bool? busy,
  }) => IncomingRequestItem(
    record: record ?? this.record,
    phase: phase ?? this.phase,
    estimateTokens: clearEstimate
        ? null
        : (estimateTokens ?? this.estimateTokens),
    busy: busy ?? this.busy,
  );
}

/// Immutable UI model for [IncomingRequestController].
///
/// The stack itself is the queue: [items] holds all collected open requests in
/// arrival order (oldest in front, new arrivals at the back). The pager covers
/// the first [maxVisibleCards] items (`frontIndex` in `0 .. visibleCount - 1`);
/// any remaining items beyond 3 are counted by [overflowCount] for "+N more".
class IncomingRequestState {
  const IncomingRequestState({
    this.items = const <IncomingRequestItem>[],
    this.frontIndex = 0,
    this.moreOpen = 0,
    this.takenNoticeRevision = 0,
    this.takenNoticeId,
  });

  const IncomingRequestState.hidden({
    this.takenNoticeRevision = 0,
    this.takenNoticeId,
  }) : items = const <IncomingRequestItem>[],
       frontIndex = 0,
       moreOpen = 0;

  static const int maxVisibleCards = 3;

  final List<IncomingRequestItem> items;
  final int frontIndex;
  final int moreOpen;

  /// Incremented whenever a card leaves the stack because another notary
  /// approved/claimed it elsewhere, so the host can display a one-time notice.
  final int takenNoticeRevision;
  final String? takenNoticeId;

  bool get visible => items.isNotEmpty;

  int get totalCount => items.length;

  int get visibleCount =>
      items.length > maxVisibleCards ? maxVisibleCards : items.length;

  int get overflowCount =>
      items.length > maxVisibleCards ? items.length - maxVisibleCards : 0;

  int get clampedFrontIndex =>
      items.isEmpty ? 0 : frontIndex.clamp(0, visibleCount - 1);

  IncomingRequestItem? get frontItem =>
      items.isEmpty ? null : items[clampedFrontIndex];

  IncomingRequestPhase get phase =>
      frontItem?.phase ?? IncomingRequestPhase.hidden;

  EnpRecord? get record => frontItem?.record;

  int? get estimateTokens => frontItem?.estimateTokens;

  bool get busy => frontItem?.busy ?? false;

  IncomingRequestState copyWith({
    List<IncomingRequestItem>? items,
    int? frontIndex,
    int? moreOpen,
    int? takenNoticeRevision,
    String? takenNoticeId,
  }) => IncomingRequestState(
    items: items ?? this.items,
    frontIndex: frontIndex ?? this.frontIndex,
    moreOpen: moreOpen ?? this.moreOpen,
    takenNoticeRevision: takenNoticeRevision ?? this.takenNoticeRevision,
    takenNoticeId: takenNoticeId ?? this.takenNoticeId,
  );
}
