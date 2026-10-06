import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';

/// CON-17 (PAL-68) — a consultation notification lands on that appointment.
///
/// A server payload could only name a route, never an appointment: `session_lobby` opened a
/// lobby for no appointment, `request_quote` resolved to the literal `/request/quote/:id`,
/// and an explicit path with a real id was refused because the registry matched exact
/// strings. The payload now carries a `path`, checked against the registry with its
/// `:param` templates, and the router still applies every gate.
void main() {
  Map<String, Object?> payload(
    String category, {
    String? path,
    String? route,
  }) => <String, Object?>{
    'id': 'n-1',
    'category': category,
    'title': 'Your consultation',
    'body': 'Your lawyer is ready.',
    'sentAt': '2026-10-06T03:00:00Z',
    'path': ?path,
    'route': ?route,
  };

  test('CON17-T01: a session payload lands on the lobby for that '
      'appointment', () {
    final String lobby = AppRoutes.sessionLobbyFor('appt-1');
    final PushPayload? parsed = PushPayload.parse(
      payload('session', path: lobby),
    );
    expect(parsed, isNotNull);
    expect(parsed!.destination(), lobby);
    expect(PushPayload.readTapPayload(parsed.tapPayload).path, lobby);
  });

  test('CON17-T02: a document payload for a quote lands on that quote', () {
    final String quote = AppRoutes.requestQuoteFor('req-1');
    final PushPayload? parsed = PushPayload.parse(
      payload('document', path: quote),
    );
    expect(parsed!.destination(), quote);
    expect(PushPayload.readTapPayload(parsed.tapPayload).path, quote);
  });

  test('CON17-T03: a consultation payload with an unknown category is '
      'dropped, not delivered uncategorised', () {
    expect(
      PushPayload.parse(
        payload('consultation', path: AppRoutes.sessionLobbyFor('a')),
      ),
      isNull,
    );
  });

  test('a server path the registry does not know is ignored, falling back to '
      'the route name', () {
    final PushPayload? parsed = PushPayload.parse(
      payload('document', path: '/not-a-screen/1', route: 'documents'),
    );
    expect(parsed!.destination(), RouteRegistry.byName('documents')!.path);
  });

  test('a server value that is not a path is ignored', () {
    final PushPayload? parsed = PushPayload.parse(
      payload('document', path: 'https://evil.example/request/quote/1'),
    );
    expect(parsed!.destination(), isNull);
  });

  group('the registry matches :param templates', () {
    test('a concrete quote path is the request_quote route', () {
      expect(
        RouteRegistry.byPath('/request/quote/req-1')?.name,
        'request_quote',
      );
    });

    test('an exact route still wins over a template', () {
      expect(RouteRegistry.byPath('/request/payment')?.name, 'request_payment');
    });

    test('a template does not match an empty segment or a longer path', () {
      expect(RouteRegistry.byPath('/request/quote/'), isNull);
      expect(RouteRegistry.byPath('/request/quote/a/b'), isNull);
    });
  });
}
