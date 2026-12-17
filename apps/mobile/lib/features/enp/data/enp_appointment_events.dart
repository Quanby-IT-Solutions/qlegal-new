import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/constants/api_constants.dart';

/// The same user-scoped events consumed by the web document-review inbox.
const enpAppointmentEventNames = [
  'document-review:open',
  'document-review:pending',
  'document-review:updated',
  'appointments:updated',
  // A client's proof of payment arriving, rejected or confirmed (direct payment).
  'appointments:payment-updated',
];

/// Broadcast bus for open-pool upload ids (`document-review:open`).
///
/// Kept alive so the shell-level incoming card can subscribe without changing
/// the existing [enpAppointmentEventsProvider] `int` contract other screens rely on.
final enpOpenReviewBusProvider = Provider<StreamController<String>>((ref) {
  final StreamController<String> controller =
      StreamController<String>.broadcast();
  ref.onDispose(() {
    unawaited(controller.close());
  });
  return controller;
});

/// Broadcast bus for review change events (`document-review:updated`,
/// `document-review:pending`). Emits the affected review id when present in the
/// payload, or `null` when the payload omits an id.
final enpReviewChangeBusProvider = Provider<StreamController<String?>>((ref) {
  final StreamController<String?> controller =
      StreamController<String?>.broadcast();
  ref.onDispose(() {
    unawaited(controller.close());
  });
  return controller;
});

/// Open-pool upload ids as they arrive over the socket.
final enpOpenReviewEventsProvider = StreamProvider<String>((ref) {
  final StreamController<String> bus = ref.watch(enpOpenReviewBusProvider);
  // Keep the shared socket connection alive while anyone listens for opens.
  ref.watch(enpAppointmentEventsProvider);
  return bus.stream;
});

final enpAppointmentEventsProvider = StreamProvider<int>((ref) {
  final updates = StreamController<int>();
  final StreamController<String> openBus = ref.read(enpOpenReviewBusProvider);
  final StreamController<String?> changeBus =
      ref.read(enpReviewChangeBusProvider);
  io.Socket? socket;
  var disposed = false;
  var revision = 0;
  ref.onDispose(() {
    disposed = true;
    socket?.dispose();
    unawaited(updates.close());
  });
  void changed(dynamic _) {
    if (!disposed) updates.add(++revision);
  }

  void onReviewChanged(dynamic data) {
    changed(data);
    if (changeBus.isClosed) return;
    final String? id = _reviewRequestId(data);
    changeBus.add(id);
  }

  void onOpen(dynamic data) {
    changed(data);
    final String? id = _reviewRequestId(data);
    if (id == null || id.isEmpty) {
      debugPrint('[incoming] event document-review:open without reviewRequestId');
      return;
    }
    if (openBus.isClosed) {
      debugPrint(
        '[incoming] event document-review:open id=${_shortId(id)} not forwarded: bus closed',
      );
      return;
    }
    debugPrint(
      '[incoming] event document-review:open id=${_shortId(id)} '
      'forwarded hasListener=${openBus.hasListener}',
    );
    openBus.add(id);
  }

  final store = ref.watch(tokenStoreProvider);
  unawaited(() async {
    try {
      // Bearer and, on a backend without it, the cookie (MQA-5 F1).
      final headers =
          (await store.read())?.authHeaders ?? const <String, String>{};
      if (disposed || headers.isEmpty) return;
      final connection = io.io(
        '${Uri.parse(ApiConstants.baseUrl).origin}/events',
        {
          'path': '/socket.io',
          'transports': ['websocket'],
          'autoConnect': false,
          'forceNew': true,
          'extraHeaders': headers,
          'reconnection': true,
          'reconnectionDelay': 1000,
          'reconnectionDelayMax': 10000,
        },
      );
      socket = connection;
      // Refresh after reconnect too, since events may have been missed offline.
      connection.onConnect((dynamic data) {
        debugPrint('[incoming] socket connected');
        changed(data);
      });
      connection.onDisconnect((dynamic reason) {
        debugPrint('[incoming] socket disconnected: $reason');
      });
      connection.onConnectError((dynamic err) {
        debugPrint('[incoming] socket connect error: $err');
      });
      for (final event in enpAppointmentEventNames) {
        if (event == 'document-review:open') {
          connection.on(event, onOpen);
        } else if (event == 'document-review:updated' ||
            event == 'document-review:pending') {
          connection.on(event, onReviewChanged);
        } else {
          connection.on(event, changed);
        }
      }
      connection.connect();
    } catch (e) {
      debugPrint('[incoming] socket init error: $e');
      // The inbox continues to refresh through its foreground polling fallback.
    }
  }());
  return updates.stream;
});

String _shortId(String id) =>
    id.length <= 6 ? id : id.substring(id.length - 6);

String? _reviewRequestId(dynamic data) {
  if (data is Map) {
    final Object? id = data['reviewRequestId'] ?? data['id'];
    if (id is String && id.trim().isNotEmpty) return id.trim();
  }
  return null;
}
