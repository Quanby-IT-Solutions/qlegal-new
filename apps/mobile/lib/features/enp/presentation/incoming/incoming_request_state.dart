import 'package:mobile/features/enp/data/enp_appointments.dart';

/// Visual phase of the shell-level incoming-request card (spec §9.4).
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

/// Immutable UI model for [IncomingRequestController].
class IncomingRequestState {
  const IncomingRequestState({
    required this.phase,
    this.record,
    this.moreOpen = 0,
    this.estimateTokens,
    this.busy = false,
  });

  const IncomingRequestState.hidden()
    : phase = IncomingRequestPhase.hidden,
      record = null,
      moreOpen = 0,
      estimateTokens = null,
      busy = false;

  final IncomingRequestPhase phase;
  final EnpRecord? record;
  final int moreOpen;
  final int? estimateTokens;
  final bool busy;

  bool get visible => phase != IncomingRequestPhase.hidden && record != null;

  IncomingRequestState copyWith({
    IncomingRequestPhase? phase,
    EnpRecord? record,
    int? moreOpen,
    int? estimateTokens,
    bool clearEstimate = false,
    bool? busy,
  }) => IncomingRequestState(
    phase: phase ?? this.phase,
    record: record ?? this.record,
    moreOpen: moreOpen ?? this.moreOpen,
    estimateTokens: clearEstimate
        ? null
        : (estimateTokens ?? this.estimateTokens),
    busy: busy ?? this.busy,
  );
}
