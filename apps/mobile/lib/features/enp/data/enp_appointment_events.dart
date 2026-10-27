import 'dart:async';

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

final enpAppointmentEventsProvider = StreamProvider.autoDispose<int>((ref) {
  final updates = StreamController<int>();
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
      connection.onConnect(changed);
      for (final event in enpAppointmentEventNames) {
        connection.on(event, changed);
      }
      connection.connect();
    } catch (_) {
      // The inbox continues to refresh through its foreground polling fallback.
    }
  }());
  return updates.stream;
});
