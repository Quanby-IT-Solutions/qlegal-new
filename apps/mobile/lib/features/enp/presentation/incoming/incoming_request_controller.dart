import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/daily/available_documents_data.dart';
import 'package:mobile/features/enp/presentation/home/enp_availability.dart';
import 'package:mobile/features/enp/presentation/incoming/incoming_request_state.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart'
    show currentProfileProvider, notificationPreferencesControllerProvider;

/// Shell-level controller for the incoming-request card stack.
///
/// Driven by `document-review:open` (via [enpOpenReviewBusProvider]). The stack
/// itself is the queue: oldest request stays in front, new arrivals join at the
/// back and never replace the card being read. While deferred, cards are still
/// collected into the stack and shown once the ENP leaves the deferred screen.
///
/// "Not now" is local only (no server call); Approve uses the existing claim
/// API. Respects on-device [enpAvailabilityProvider]: DND / Pause suppress the
/// pop-up (uploads still land in Documents).
final incomingRequestControllerProvider =
    NotifierProvider<IncomingRequestController, IncomingRequestState>(
      IncomingRequestController.new,
    );

class IncomingRequestController extends Notifier<IncomingRequestState> {
  final Set<String> _dismissed = <String>{};
  final Set<String> _seen = <String>{};
  final Set<String> _inFlight = <String>{};
  final List<String> _pendingProfileIds = <String>[];
  bool _deferred = false;

  static const Duration _loadTimeout = Duration(seconds: 20);

  static String _shortId(String id) =>
      id.length <= 6 ? id : id.substring(id.length - 6);

  @override
  IncomingRequestState build() {
    // Keep the shared socket provider initialized and alive without watching
    // its stream revisions (watching would rebuild this Notifier on every event).
    ref.read(enpAppointmentEventsProvider);

    // Subscribe directly to the broadcast bus so Riverpod 3's TickerMode
    // pausing on StreamProvider cannot pause the subscription and drop events.
    final StreamController<String> bus = ref.read(enpOpenReviewBusProvider);
    final StreamSubscription<String> busSub = bus.stream.listen((String id) {
      debugPrint('[incoming] controller received id=${_shortId(id)}');
      unawaited(present(id));
    });
    final StreamController<String?> changeBus =
        ref.read(enpReviewChangeBusProvider);
    final StreamSubscription<String?> changeSub = changeBus.stream.listen((
      String? id,
    ) {
      unawaited(_onReviewChanged(id));
    });
    debugPrint('[incoming] controller subscribed to bus');
    ref.onDispose(() {
      debugPrint('[incoming] controller disposed');
      unawaited(busSub.cancel());
      unawaited(changeSub.cancel());
    });

    // Retry events that arrived before the profile finished loading.
    ref.listen<AsyncValue<UserProfile?>>(currentProfileProvider, (_, next) {
      final UserProfile? profile = next.value;
      if (profile != null && profile.isEnp && _pendingProfileIds.isNotEmpty) {
        final List<String> pending = List<String>.of(_pendingProfileIds);
        _pendingProfileIds.clear();
        for (final String id in pending) {
          unawaited(present(id));
        }
      }
    });

    // Spec §9.4: Do not disturb / Pause → no pop-ups. Hide the stack if the
    // ENP flips away from Available while cards are showing.
    ref.listen<EnpAvailabilityState>(enpAvailabilityProvider, (_, next) {
      if (!next.isAvailable && state.visible) {
        final String sid = _shortId(state.frontItem?.id ?? '');
        debugPrint(
          '[incoming] stack remove id=$sid count=0 reason=availability_off',
        );
        state = IncomingRequestState.hidden(
          takenNoticeRevision: state.takenNoticeRevision,
          takenNoticeId: state.takenNoticeId,
        );
      }
    });

    return const IncomingRequestState.hidden();
  }

  EnpAppointmentsClient get _api => ref.read(enpAppointmentsClientProvider);

  /// Defer displaying the stack while the ENP is in a live notarial session,
  /// WebView flow, or + sheet. Cards continue to be collected into the stack
  /// while deferred and appear when [deferred] returns to `false`.
  void setDeferred(bool deferred) {
    if (_deferred == deferred) return;
    _deferred = deferred;
    debugPrint('[incoming] setDeferred $deferred');
    if (!_deferred && state.items.isNotEmpty) {
      unawaited(_revalidateStack());
    }
  }

  /// Collect an offer for [reviewId] into the stack when the ENP can claim it.
  Future<void> present(String reviewId) async {
    final String sid = _shortId(reviewId);
    debugPrint('[incoming] present start id=$sid');
    try {
      if (_dismissed.contains(reviewId) || _seen.contains(reviewId)) {
        debugPrint('[incoming] dropped id=$sid: gate=dismissed/seen');
        return;
      }
      if (_inFlight.contains(reviewId) ||
          state.items.any((IncomingRequestItem item) => item.id == reviewId)) {
        debugPrint('[incoming] dropped id=$sid: gate=already_in_stack');
        return;
      }
      // DND / Pause: no pop-up; Documents tab still lists the upload.
      if (!ref.read(enpAvailabilityProvider).isAvailable) {
        debugPrint('[incoming] dropped id=$sid: gate=availability');
        return;
      }
      // Document updates notification preference (matches web documentUpdates).
      final NotificationPreferences? notifPrefs =
          ref.read(notificationPreferencesControllerProvider).value;
      if (notifPrefs != null &&
          !notifPrefs.allows(NotificationCategory.document)) {
        debugPrint('[incoming] dropped id=$sid: gate=preference');
        return;
      }

      final AsyncValue<UserProfile?> profileAsync =
          ref.read(currentProfileProvider);
      final UserProfile? profile = profileAsync.value;
      if (profile == null) {
        if (profileAsync.isLoading) {
          debugPrint('[incoming] queued id=$sid: gate=profile_loading');
          if (!_pendingProfileIds.contains(reviewId)) {
            _pendingProfileIds.add(reviewId);
          }
        } else {
          debugPrint('[incoming] dropped id=$sid: gate=profile');
        }
        return;
      }
      if (!profile.isEnp) {
        debugPrint('[incoming] dropped id=$sid: gate=profile');
        return;
      }
      if (profile.isFirmWorkspace) {
        debugPrint('[incoming] dropped id=$sid: gate=firm_workspace');
        return;
      }

      _inFlight.add(reviewId);
      try {
        final EnpRecord record;
        try {
          record = await _api.review(reviewId).timeout(_loadTimeout);
        } on TimeoutException {
          debugPrint('[incoming] load timeout review id=$sid');
          return;
        } catch (e) {
          debugPrint('[incoming] load error review id=$sid: ${e.runtimeType}');
          return;
        }

        if (record.status != 'open' || !record.canClaim) {
          debugPrint(
            '[incoming] dropped id=$sid: gate=status/canClaim '
            '(status=${record.status}, canClaim=${record.canClaim})',
          );
          return;
        }
        if (enpCommissionBlocks(profile, record)) {
          debugPrint('[incoming] dropped id=$sid: gate=commission');
          return;
        }
        if (_dismissed.contains(reviewId)) {
          debugPrint(
            '[incoming] dropped id=$sid: gate=dismissed/seen_after_load',
          );
          return;
        }
        if (!ref.read(enpAvailabilityProvider).isAvailable) {
          debugPrint(
            '[incoming] dropped id=$sid: gate=availability_after_load',
          );
          return;
        }
        if (state.items.any((IncomingRequestItem item) => item.id == reviewId)) {
          debugPrint('[incoming] dropped id=$sid: gate=already_in_stack');
          return;
        }

        _seen.add(reviewId);
        int moreOpen = state.moreOpen;
        int? estimate;
        try {
          final List<EnpRecord> open = availableDocumentRows(
            await _api.reviews().timeout(_loadTimeout),
            profile,
          );
          moreOpen = open.where((r) => r.id != reviewId).length;
        } on TimeoutException {
          debugPrint('[incoming] load timeout reviews id=$sid');
        } catch (e) {
          debugPrint('[incoming] load error reviews id=$sid: ${e.runtimeType}');
        }
        try {
          final Map<String, dynamic> est =
              await _api.estimate(reviewId).timeout(_loadTimeout);
          estimate = (est['totalTokens'] as num?)?.toInt();
        } on TimeoutException {
          debugPrint('[incoming] load timeout estimate id=$sid');
        } catch (e) {
          debugPrint(
            '[incoming] load error estimate id=$sid: ${e.runtimeType}',
          );
        }

        final IncomingRequestItem item = IncomingRequestItem(
          record: record,
          phase: IncomingRequestPhase.offer,
          estimateTokens: estimate,
        );
        // Oldest stays in front; new arrivals join at the back and never
        // replace the card being read.
        final List<IncomingRequestItem> nextItems = <IncomingRequestItem>[
          ...state.items,
          item,
        ];
        final bool wasEmpty = state.items.isEmpty;
        debugPrint(
          '[incoming] stack add id=$sid count=${nextItems.length} '
          'reason=${_deferred ? 'deferred' : 'open_event'}',
        );
        debugPrint('[incoming] showing offer id=$sid');
        state = state.copyWith(
          items: nextItems,
          frontIndex: wasEmpty ? 0 : state.clampedFrontIndex,
          moreOpen: moreOpen,
        );
        if (wasEmpty) {
          debugPrint('[incoming] stack front id=$sid index=1/1');
        }
      } finally {
        _inFlight.remove(reviewId);
      }
    } catch (e) {
      debugPrint(
        '[incoming] present unexpected error id=$sid: ${e.runtimeType}',
      );
    }
  }

  /// Switch front card within the visible slice (0 .. visibleCount - 1).
  void selectIndex(int index) {
    if (state.items.isEmpty) return;
    final int clamped = index.clamp(0, state.visibleCount - 1);
    if (clamped == state.clampedFrontIndex) return;
    state = state.copyWith(frontIndex: clamped);
    final IncomingRequestItem? front = state.frontItem;
    if (front != null) {
      debugPrint(
        '[incoming] stack front id=${_shortId(front.id)} '
        'index=${clamped + 1}/${state.visibleCount}',
      );
    }
  }

  void nextCard() => selectIndex(state.clampedFrontIndex + 1);

  void previousCard() => selectIndex(state.clampedFrontIndex - 1);

  /// Local action only; the upload stays in Documents (spec §9.4).
  ///
  /// Sends the front card to the back for this session and marks it in
  /// `_dismissed` so new socket events will not re-offer it. When no
  /// un-dismissed cards remain, hides the stack.
  void notNow() {
    final IncomingRequestItem? front = state.frontItem;
    if (front == null) return;
    final String id = front.id;
    final String sid = _shortId(id);
    _dismissed.add(id);

    final bool hasUndismissed = state.items.any(
      (IncomingRequestItem item) => !_dismissed.contains(item.id),
    );
    if (!hasUndismissed || state.items.length <= 1) {
      debugPrint('[incoming] stack remove id=$sid count=0 reason=not_now');
      state = IncomingRequestState.hidden(
        takenNoticeRevision: state.takenNoticeRevision,
        takenNoticeId: state.takenNoticeId,
      );
      return;
    }

    final int idx = state.clampedFrontIndex;
    final List<IncomingRequestItem> nextItems = List<IncomingRequestItem>.of(
      state.items,
    );
    final IncomingRequestItem moved = nextItems.removeAt(idx);
    nextItems.add(moved);

    // Focus the next un-dismissed card in the visible slice (typically index 0).
    int nextFront = 0;
    final int vis = nextItems.length > IncomingRequestState.maxVisibleCards
        ? IncomingRequestState.maxVisibleCards
        : nextItems.length;
    for (int i = 0; i < vis; i++) {
      if (!_dismissed.contains(nextItems[i].id)) {
        nextFront = i;
        break;
      }
    }

    debugPrint(
      '[incoming] stack remove id=$sid count=${nextItems.length} '
      'reason=not_now_to_back',
    );
    state = state.copyWith(items: nextItems, frontIndex: nextFront);
    final IncomingRequestItem? nowFront = state.frontItem;
    if (nowFront != null) {
      debugPrint(
        '[incoming] stack front id=${_shortId(nowFront.id)} '
        'index=${nextFront + 1}/${state.visibleCount}',
      );
    }
  }

  /// Called when the 60 s display window for the front card finishes.
  /// No server call — the request stays open in Available uploads.
  void expireFront() {
    final IncomingRequestItem? front = state.frontItem;
    if (front == null || front.phase != IncomingRequestPhase.offer) return;
    final String sid = _shortId(front.id);
    debugPrint('[incoming] timer expired id=$sid');
    _removeItemById(front.id, reason: 'timeout');
  }

  /// Dismiss the current front card (e.g. after OK / Send quote).
  void dismiss() {
    final IncomingRequestItem? front = state.frontItem;
    if (front == null) return;
    _removeItemById(front.id, reason: 'dismiss');
  }

  /// Dismiss the current front card after Approve → Later.
  void laterAfterApprove() {
    final IncomingRequestItem? front = state.frontItem;
    if (front == null) return;
    _removeItemById(front.id, reason: 'later_after_approve');
  }

  /// Close the entire stack when navigating to Documents → Available uploads.
  void dismissAll() {
    if (state.items.isEmpty) return;
    final String sid = _shortId(state.frontItem?.id ?? '');
    debugPrint('[incoming] stack remove id=$sid count=0 reason=view_all');
    state = IncomingRequestState.hidden(
      takenNoticeRevision: state.takenNoticeRevision,
      takenNoticeId: state.takenNoticeId,
    );
  }

  /// Claim the front card via the existing approve API. Conflict → taken phase.
  Future<EnpRecord?> approve() async {
    final IncomingRequestItem? front = state.frontItem;
    if (front == null || front.busy) return null;
    final String id = front.id;
    _updateItem(id, (IncomingRequestItem item) => item.copyWith(busy: true));
    try {
      final EnpRecord fresh = await _api.review(id);
      if (fresh.status != 'open' || !fresh.canClaim) {
        _updateItem(
          id,
          (IncomingRequestItem item) => item.copyWith(
            phase: IncomingRequestPhase.taken,
            record: fresh,
            busy: false,
          ),
        );
        return null;
      }
      final Map<String, dynamic> estimate = await _api.estimate(id);
      if ((estimate['totalTokens'] as num) >
              (estimate['availableTokens'] as num) ||
          (estimate['tokenDebt'] as num) > 0) {
        _updateItem(
          id,
          (IncomingRequestItem item) => item.copyWith(busy: false),
        );
        throw StateError('qredits');
      }
      final EnpRecord claimed = await _api.claim(id);
      _updateItem(
        id,
        (IncomingRequestItem item) => item.copyWith(
          phase: IncomingRequestPhase.approved,
          record: claimed,
          busy: false,
        ),
      );
      return claimed;
    } on DioException catch (e) {
      if (_isTakenConflict(e)) {
        _updateItem(
          id,
          (IncomingRequestItem item) =>
              item.copyWith(phase: IncomingRequestPhase.taken, busy: false),
        );
        return null;
      }
      _updateItem(id, (IncomingRequestItem item) => item.copyWith(busy: false));
      rethrow;
    } catch (_) {
      _updateItem(id, (IncomingRequestItem item) => item.copyWith(busy: false));
      rethrow;
    }
  }

  Future<void> _onReviewChanged(String? reviewId) async {
    if (state.items.isEmpty) return;
    if (reviewId != null) {
      final IncomingRequestItem? match = _findItem(reviewId);
      if (match == null ||
          match.phase != IncomingRequestPhase.offer ||
          match.busy) {
        return;
      }
      await _checkStillOpen(reviewId);
      return;
    }
    await _revalidateStack();
  }

  Future<void> _revalidateStack() async {
    final List<String> offerIds = <String>[
      for (final IncomingRequestItem item in state.items)
        if (item.phase == IncomingRequestPhase.offer && !item.busy) item.id,
    ];
    for (final String id in offerIds) {
      await _checkStillOpen(id);
    }
  }

  Future<void> _checkStillOpen(String reviewId) async {
    final IncomingRequestItem? current = _findItem(reviewId);
    if (current == null ||
        current.phase != IncomingRequestPhase.offer ||
        current.busy) {
      return;
    }
    try {
      final EnpRecord fresh = await _api.review(reviewId).timeout(_loadTimeout);
      if (fresh.status != 'open' || !fresh.canClaim) {
        _removeItemById(
          reviewId,
          reason: 'claimed_elsewhere',
          emitTakenNotice: true,
        );
      }
    } catch (_) {
      // Ignore transient network errors during background revalidation.
    }
  }

  IncomingRequestItem? _findItem(String id) {
    for (final IncomingRequestItem item in state.items) {
      if (item.id == id) return item;
    }
    return null;
  }

  void _updateItem(
    String id,
    IncomingRequestItem Function(IncomingRequestItem) transform,
  ) {
    final int idx = state.items.indexWhere(
      (IncomingRequestItem item) => item.id == id,
    );
    if (idx < 0) return;
    final List<IncomingRequestItem> nextItems = List<IncomingRequestItem>.of(
      state.items,
    );
    nextItems[idx] = transform(nextItems[idx]);
    state = state.copyWith(items: nextItems);
  }

  void _removeItemById(
    String id, {
    required String reason,
    bool emitTakenNotice = false,
  }) {
    final int idx = state.items.indexWhere(
      (IncomingRequestItem item) => item.id == id,
    );
    if (idx < 0) return;
    final String sid = _shortId(id);
    final List<IncomingRequestItem> nextItems = List<IncomingRequestItem>.of(
      state.items,
    )..removeAt(idx);

    final int nextRevision =
        emitTakenNotice ? state.takenNoticeRevision + 1 : state.takenNoticeRevision;
    final String? nextTakenId = emitTakenNotice ? id : state.takenNoticeId;

    debugPrint(
      '[incoming] stack remove id=$sid count=${nextItems.length} reason=$reason',
    );

    if (nextItems.isEmpty) {
      state = IncomingRequestState.hidden(
        takenNoticeRevision: nextRevision,
        takenNoticeId: nextTakenId,
      );
      return;
    }

    final int nextVis = nextItems.length > IncomingRequestState.maxVisibleCards
        ? IncomingRequestState.maxVisibleCards
        : nextItems.length;
    int nextFront = state.clampedFrontIndex;
    if (idx < nextFront) {
      nextFront = (nextFront - 1).clamp(0, nextVis - 1);
    } else {
      nextFront = nextFront.clamp(0, nextVis - 1);
    }

    state = state.copyWith(
      items: nextItems,
      frontIndex: nextFront,
      takenNoticeRevision: nextRevision,
      takenNoticeId: nextTakenId,
    );
    final IncomingRequestItem? nowFront = state.frontItem;
    if (nowFront != null) {
      debugPrint(
        '[incoming] stack front id=${_shortId(nowFront.id)} '
        'index=${nextFront + 1}/${state.visibleCount}',
      );
    }
  }

  static bool _isTakenConflict(DioException e) {
    if (e.response?.statusCode == 409) return true;
    final Object? body = e.response?.data;
    final String message = body is Map
        ? '${body['message'] ?? ''}'.toLowerCase()
        : '';
    return message.contains('already approved') ||
        message.contains('no longer available');
  }
}
