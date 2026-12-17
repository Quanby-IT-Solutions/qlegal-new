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

/// Shell-level controller for the ride-hailing-style incoming-request card.
///
/// Driven by `document-review:open` (via [enpOpenReviewEventsProvider]). "Not now"
/// dismisses locally only — no server call. Approve uses the existing claim API.
/// Respects on-device [enpAvailabilityProvider]: DND / Pause suppress the pop-up
/// (uploads still land in Documents).
final incomingRequestControllerProvider =
    NotifierProvider<IncomingRequestController, IncomingRequestState>(
      IncomingRequestController.new,
    );

class IncomingRequestController extends Notifier<IncomingRequestState> {
  final Set<String> _dismissed = <String>{};
  final Set<String> _seen = <String>{};
  final List<String> _queuedIds = <String>[];
  bool _deferred = false;
  bool _draining = false;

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
    debugPrint('[incoming] controller subscribed to bus');
    ref.onDispose(() {
      debugPrint('[incoming] controller disposed');
      unawaited(busSub.cancel());
    });

    // Retry queued events once the profile finishes loading.
    ref.listen<AsyncValue<UserProfile?>>(currentProfileProvider, (_, next) {
      final UserProfile? profile = next.value;
      if (profile != null && profile.isEnp && !_deferred) {
        unawaited(_drainQueue());
      }
    });
    // Spec §9.4: Do not disturb / Pause → no pop-ups. Hide a live card if the
    // ENP flips away from Available while it is showing.
    ref.listen<EnpAvailabilityState>(enpAvailabilityProvider, (_, next) {
      if (!next.isAvailable && state.visible) {
        state = const IncomingRequestState.hidden();
      }
    });
    return const IncomingRequestState.hidden();
  }

  EnpAppointmentsClient get _api => ref.read(enpAppointmentsClientProvider);

  /// Defer pop-ups while the ENP is in a live notarial session or WebView flow,
  /// then flush any queued request once they leave.
  void setDeferred(bool deferred) {
    if (_deferred == deferred) return;
    _deferred = deferred;
    debugPrint('[incoming] setDeferred $deferred');
    if (!_deferred) {
      unawaited(_drainQueue());
    }
  }

  void _enqueue(String reviewId) {
    if (!_queuedIds.contains(reviewId)) {
      _queuedIds.add(reviewId);
    }
  }

  Future<void> _drainQueue() async {
    if (_draining) {
      debugPrint('[incoming] queue drain skipped: already_draining');
      return;
    }
    if (_deferred) {
      debugPrint('[incoming] queue drain skipped: deferred');
      return;
    }
    if (state.visible) {
      debugPrint('[incoming] queue drain skipped: visible');
      return;
    }
    if (_queuedIds.isEmpty) {
      debugPrint('[incoming] queue drain skipped: empty');
      return;
    }
    _draining = true;
    final Set<String> triedThisPass = <String>{};
    try {
      while (!_deferred && !state.visible && _queuedIds.isNotEmpty) {
        final String nextId = _queuedIds.first;
        if (!triedThisPass.add(nextId)) {
          debugPrint(
            '[incoming] queue drain stopped: id=${_shortId(nextId)} already_tried',
          );
          break;
        }
        _queuedIds.removeAt(0);
        debugPrint(
          '[incoming] queue drain id=${_shortId(nextId)} remaining=${_queuedIds.length}',
        );
        await present(nextId);
      }
    } finally {
      _draining = false;
    }
  }

  /// Show an offer for [reviewId] when the ENP can still claim it.
  Future<void> present(String reviewId) async {
    final String sid = _shortId(reviewId);
    debugPrint('[incoming] present start id=$sid');
    try {
      if (_dismissed.contains(reviewId) || _seen.contains(reviewId)) {
        debugPrint('[incoming] dropped id=$sid: gate=dismissed/seen');
        return;
      }
      if (state.visible && state.record?.id == reviewId) {
        debugPrint('[incoming] dropped id=$sid: gate=dismissed/seen');
        return;
      }
      if (_deferred) {
        debugPrint('[incoming] queued id=$sid: gate=deferred_screen');
        _enqueue(reviewId);
        return;
      }
      // One card at a time — queue later opens while one is up.
      if (state.visible) {
        debugPrint('[incoming] queued id=$sid: gate=already_visible');
        _enqueue(reviewId);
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
          _enqueue(reviewId);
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
        debugPrint('[incoming] dropped id=$sid: gate=dismissed/seen_after_load');
        return;
      }
      if (!ref.read(enpAvailabilityProvider).isAvailable) {
        debugPrint('[incoming] dropped id=$sid: gate=availability_after_load');
        return;
      }
      if (_deferred) {
        debugPrint('[incoming] queued id=$sid: gate=deferred_screen_after_load');
        _enqueue(reviewId);
        return;
      }
      if (state.visible) {
        debugPrint('[incoming] queued id=$sid: gate=already_visible_after_load');
        _enqueue(reviewId);
        return;
      }

      _seen.add(reviewId);
      int moreOpen = 0;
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
        debugPrint('[incoming] load error estimate id=$sid: ${e.runtimeType}');
      }

      debugPrint('[incoming] showing offer id=$sid');
      state = IncomingRequestState(
        phase: IncomingRequestPhase.offer,
        record: record,
        moreOpen: moreOpen,
        estimateTokens: estimate,
      );
    } catch (e) {
      debugPrint('[incoming] present unexpected error id=$sid: ${e.runtimeType}');
    }
  }

  /// Local hide only; the upload stays in Documents (spec §9.4).
  void notNow() {
    final String? id = state.record?.id;
    if (id != null) _dismissed.add(id);
    state = const IncomingRequestState.hidden();
    unawaited(_drainQueue());
  }

  void dismiss() {
    state = const IncomingRequestState.hidden();
    unawaited(_drainQueue());
  }

  void laterAfterApprove() {
    state = const IncomingRequestState.hidden();
    unawaited(_drainQueue());
  }

  /// Claim via the existing approve API. Conflict → taken phase.
  Future<EnpRecord?> approve() async {
    final EnpRecord? row = state.record;
    if (row == null || state.busy) return null;
    state = state.copyWith(busy: true);
    try {
      final EnpRecord fresh = await _api.review(row.id);
      if (!fresh.canClaim) {
        state = state.copyWith(
          phase: IncomingRequestPhase.taken,
          record: fresh,
          busy: false,
        );
        return null;
      }
      final Map<String, dynamic> estimate = await _api.estimate(row.id);
      if ((estimate['totalTokens'] as num) >
              (estimate['availableTokens'] as num) ||
          (estimate['tokenDebt'] as num) > 0) {
        state = state.copyWith(busy: false);
        throw StateError('qredits');
      }
      final EnpRecord claimed = await _api.claim(row.id);
      state = state.copyWith(
        phase: IncomingRequestPhase.approved,
        record: claimed,
        busy: false,
      );
      return claimed;
    } on DioException catch (e) {
      if (_isTakenConflict(e)) {
        state = state.copyWith(
          phase: IncomingRequestPhase.taken,
          busy: false,
        );
        return null;
      }
      state = state.copyWith(busy: false);
      rethrow;
    } catch (_) {
      state = state.copyWith(busy: false);
      rethrow;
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
