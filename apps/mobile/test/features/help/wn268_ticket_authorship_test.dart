import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/help/data/support_tickets.dart';

/// `WN-268` — a message sent from the app arrived with no sender.
///
/// **The app is authenticated and posted the anonymous route.** `POST /tickets` carries
/// `@AllowAnonymous()` and `TicketsService.submit` inserts name, email, subject, concern
/// and priority — and no `author_id`. `POST /tickets/mine` performs the same insert *plus*
/// the author, and web's own submit dialog has always used it.
///
/// Three consequences, all of them invisible from inside the app:
///
///   * `listMine` filters on `authorId`, so the ticket never appeared in the sender's own
///     list on web;
///   * whoever read the admin queue knew the sender only by the name and address they had
///     typed by hand, which the form asked for even when the profile held both;
///   * `findLinkedSupportReply` looks for a super-admin message in a conversation with the
///     *author*, so a reply had nowhere to arrive — leaving the typed email as the only
///     route back.
class _Adapter implements HttpClientAdapter {
  final List<RequestOptions> sent = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    return ResponseBody.fromString(
      '{"id":1042}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

void main() {
  const SupportTicketDraft draft = SupportTicketDraft(
    name: 'Ada Lovelace',
    email: 'ada@example.ph',
    subject: 'Cannot open my document',
    concern: 'It says the copy could not be opened.',
  );

  test('the two routes are the two the server actually publishes', () {
    expect(HttpSupportTickets.endpoint, endsWith('/tickets'));
    expect(HttpSupportTickets.mineEndpoint, endsWith('/tickets/mine'));
    expect(HttpSupportTickets.mineEndpoint, startsWith('http'));
  });

  test('a signed-in sender is attached to the ticket', () async {
    final _Adapter adapter = _Adapter();
    final SupportTicketReceipt receipt = await HttpSupportTickets(
      Dio()..httpClientAdapter = adapter,
    ).submit(draft, asSignedInUser: true);

    expect(receipt.reference, '1042');
    expect(
      adapter.sent.single.path,
      endsWith('/tickets/mine'),
      reason: 'this is the route that writes author_id',
    );
  });

  test('and a signed-out one still gets the anonymous route', () async {
    // The form is reachable before sign-in, which is what the anonymous route is for.
    final _Adapter adapter = _Adapter();
    await HttpSupportTickets(Dio()..httpClientAdapter = adapter).submit(draft);

    expect(adapter.sent.single.path, endsWith('/tickets'));
    expect(adapter.sent.single.path, isNot(endsWith('/mine')));
  });

  test('the body carries the category the authenticated route requires', () async {
    // `CreateMyTicketSchema` picks `category` without a default, where
    // `CreateTicketSchema` defaults it to "other". Sending that same default keeps the
    // triage label identical to every ticket already in the queue rather than guessing one
    // from the help topic — the topic travels in the subject either way.
    final _Adapter adapter = _Adapter();
    await HttpSupportTickets(
      Dio()..httpClientAdapter = adapter,
    ).submit(draft, asSignedInUser: true);

    final Map<String, Object?> body =
        jsonDecode(jsonEncode(adapter.sent.single.data))
            as Map<String, Object?>;
    expect(body['category'], 'other');
    expect(body['name'], 'Ada Lovelace');
    expect(body['email'], 'ada@example.ph');
  });
}
