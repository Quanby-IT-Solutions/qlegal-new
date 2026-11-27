import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/data/support_tickets.dart';
import 'package:mobile/features/help/presentation/screens/support_ticket_screen.dart';

import '../../support/snapshot_harness.dart';
import '../../support/harness.dart';

/// Replies with a stated body and status, and records what was sent.
class _Adapter implements HttpClientAdapter {
  _Adapter({this.body = '{"id":1042}'});
  final String body;
  static const int status = 200;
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
      body,
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

/// WIR-4 — FR-SUP-01, FR-SUP-04, SF-27.
void main() {
  const SupportTicketDraft complete = SupportTicketDraft(
    name: 'Maria Santos',
    email: 'maria@example.ph',
    subject: 'Liveness keeps failing',
    concern: 'It says try again but never works.',
  );

  Widget screen({
    SupportTicketDraft draft = complete,
    SupportTicketReceipt? receipt,
    bool isSending = false,
    bool hasFailed = false,
    bool showValidation = false,
    VoidCallback? onSend,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      key: ValueKey<String>(
        '${receipt?.reference}-$isSending-$hasFailed-$showValidation-${draft.name}',
      ),
      body: SupportTicketScreen(
        draft: draft,
        receipt: receipt,
        isSending: isSending,
        hasFailed: hasFailed,
        showValidation: showValidation,
        onChanged: (SupportTicketDraft _) {},
        onSend: onSend ?? () {},
        onBack: () {},
      ),
    ),
  );

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — the help topic travels; nothing else does.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR4-T01 — FR-SUP-04: the screen they came from, and nothing more', () {
    test('the route is the anonymous one whose handler reads only the body', () {
      // Verified by reading the handler, not the decorator — the distinction that moved
      // WIR-3 out of Wave FREE (`WN-069`).
      expect(HttpSupportTickets.endpoint, endsWith('/tickets'));
      expect(HttpSupportTickets.endpoint, startsWith('http'));
    });

    test('the help topic is carried in the subject, not an invented field', () {
      // The route has no topic field. Inventing one the server ignores would look like it
      // worked.
      const SupportTicketDraft d = SupportTicketDraft(
        name: 'A',
        email: 'a@example.ph',
        subject: 'Cannot sign in',
        concern: 'x',
        helpTopic: 'identity_verification',
      );
      final Map<String, Object?> json = d.toJson();
      expect(json['subject'], 'Cannot sign in [identity_verification]');
      expect(json.keys, isNot(contains('helpTopic')));
      // The route's own field names, from `CreateTicketSchema` / `CreateMyTicketSchema` —
      // `category` among them since `WN-268`, because the authenticated route requires
      // what the anonymous one defaults.
      expect(json.keys.toSet(), <String>{
        'name',
        'email',
        'subject',
        'concern',
        'priority',
        'category',
      });
    });

    test('a topic-less message still has a subject', () {
      expect(complete.toJson()['subject'], 'Liveness keeps failing');
      expect(
        const SupportTicketDraft(
          name: 'A',
          email: 'a@example.ph',
          concern: 'x',
        ).toJson()['subject'],
        'QLegal mobile',
      );
    });

    test('nothing personal is attached that the user did not type', () {
      const SupportTicketDraft d = SupportTicketDraft(
        name: 'A',
        email: 'a@example.ph',
        concern: 'x',
        helpTopic: 'documents',
      );
      final String body = d.toJson().values.join(' ');
      // The topic names a screen, not a document or a person. A support form that quietly
      // attaches context is a form that leaks it.
      expect(body, contains('documents'));
      expect(body, isNot(contains('Deed')));
    });

    test('every published help topic is a legal subject suffix', () {
      // The topic comes from the FR-NAV-07 registry, so it can only ever be one of these.
      for (final AppRoute route in RouteRegistry.routes) {
        expect(route.helpTopic, isNotEmpty);
        expect(route.helpTopic, matches(RegExp(r'^[a-z_]+$')));
      }
      expect(
        RouteRegistry.byPath(AppRoutes.liveness)?.helpTopic,
        'identity_verification',
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — a reference is shown.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR4-T02 — the reference is the ticket id, rendered as one', () {
    test('a numeric id becomes the reference', () async {
      final _Adapter adapter = _Adapter(body: '{"id":1042}');
      final SupportTicketReceipt r = await HttpSupportTickets(
        Dio()..httpClientAdapter = adapter,
      ).submit(complete);
      expect(r.reference, '1042');
      expect(adapter.sent.single.data, isA<Map<String, Object?>>());
    });

    test('a 2xx with no readable reference is reported as a failure', () async {
      // Telling the user their message arrived with nothing to quote leaves them no way
      // to follow it up — better to report the send as failed and let them retry.
      await expectLater(
        HttpSupportTickets(
          Dio()..httpClientAdapter = _Adapter(body: '{}'),
        ).submit(complete),
        throwsA(isA<Object>()),
      );
      await expectLater(
        HttpSupportTickets(
          Dio()..httpClientAdapter = _Adapter(body: '{"id":0}'),
        ).submit(complete),
        throwsA(isA<Object>()),
      );
    });

    test('the receipt parser refuses a blank or absent id', () {
      expect(SupportTicketReceipt.fromJson(<String, Object?>{}), isNull);
      expect(
        SupportTicketReceipt.fromJson(<String, Object?>{'id': '  '}),
        isNull,
      );
      expect(
        SupportTicketReceipt.fromJson(<String, Object?>{'id': 7})!.reference,
        '7',
      );
    });

    testWidgets('the confirmation shows the reference, selectably', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(receipt: const SupportTicketReceipt(reference: '1042')),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SupportTicketScreen)),
      );
      expect(find.text(l10n.supTicketSentTitle), findsOneWidget);
      expect(find.text(l10n.supTicketReference('1042')), findsOneWidget);
      expect(find.byType(SelectableText), findsOneWidget);
      // The form is gone: leaving it beneath a confirmation invites a second send, and two
      // tickets for one problem is work for the person trying to help.
      expect(find.text(l10n.supTicketSend), findsNothing);
    });

    test('the shipped fallback refuses rather than pretending', () async {
      await expectLater(
        const UnavailableSupportTickets().submit(complete),
        throwsA(isA<Object>()),
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — a failure keeps the message and offers retry.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR4-T03 — SF-26: a failure never loses the message', () {
    testWidgets('the failure says the message is still here', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(hasFailed: true));
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SupportTicketScreen)),
      );
      expect(find.text(l10n.supTicketFailedTitle), findsOneWidget);
      expect(find.text(l10n.supTicketFailedBody), findsOneWidget);
      // The load-bearing sentence: what a person fears when a form fails.
      expect(l10n.supTicketFailedBody.toLowerCase(), contains('still here'));
      // The form is still there, with the text in it.
      expect(find.text('Maria Santos'), findsOneWidget);
      // And retry is offered by name.
      expect(find.text(l10n.supTicketRetry), findsOneWidget);
    });

    testWidgets('retry is the user\'s tap, never automatic', (
      WidgetTester tester,
    ) async {
      int sends = 0;
      await tester.pumpWidget(screen(hasFailed: true, onSend: () => sends++));
      await tester.pump();
      // Nothing has been sent by merely rendering the failure — `NetworkPolicy` refuses to
      // auto-retry a write, and a support message sent twice is two tickets.
      expect(sends, 0);
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SupportTicketScreen)),
      );
      // Scrolled to first: the form is taller than the smallest supported screen, which
      // is exactly where this control must stay reachable.
      await tester.ensureVisible(find.text(l10n.supTicketRetry));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.supTicketRetry));
      await tester.pump();
      expect(sends, 1);
    });

    testWidgets('sending disables the control and says what it is doing', (
      WidgetTester tester,
    ) async {
      int sends = 0;
      await tester.pumpWidget(screen(isSending: true, onSend: () => sends++));
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SupportTicketScreen)),
      );
      // Twice on purpose: QButton renders the loading label *and*, being disabled, its
      // SF-08 reason. Both say the same thing, which is the point.
      expect(find.text(l10n.supTicketSending), findsNWidgets(2));
      await tester.tap(
        find.text(l10n.supTicketSending).first,
        warnIfMissed: false,
      );
      await tester.pump();
      expect(sends, 0, reason: 'a double tap must not send twice');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // Validation — encouraging, not scolding.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR4-T04 — validation states the purpose, not the rule', () {
    test('completeness is the three fields the route requires', () {
      expect(complete.isComplete, isTrue);
      expect(const SupportTicketDraft().isComplete, isFalse);
      expect(
        const SupportTicketDraft(
          name: 'A',
          email: 'not-an-email',
          concern: 'x',
        ).isComplete,
        isFalse,
      );
      // A subject is optional — `toJson` supplies one rather than blocking the user.
      expect(
        const SupportTicketDraft(
          name: 'A',
          email: 'a@example.ph',
          concern: 'x',
        ).isComplete,
        isTrue,
      );
    });

    testWidgets('errors appear only after a send is attempted', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(draft: const SupportTicketDraft()));
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SupportTicketScreen)),
      );
      // A form does not scold someone for not having filled it in yet.
      expect(find.text(l10n.supTicketNameRequired), findsNothing);

      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpWidget(
        screen(draft: const SupportTicketDraft(), showValidation: true),
      );
      await tester.pump();
      expect(find.text(l10n.supTicketNameRequired), findsOneWidget);
      expect(find.text(l10n.supTicketEmailRequired), findsOneWidget);
      expect(find.text(l10n.supTicketConcernRequired), findsOneWidget);
      // Each says why the field matters rather than that it is required.
      expect(l10n.supTicketNameRequired.toLowerCase(), contains('reply to'));
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR4-T05 — layout: SF-03, DES-20, NFR-LOC-01', () {
    testWidgets('the form survives 100/150/200% and the guard rail', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'wir-4/support-ticket',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => SupportTicketScreen(
          draft: const SupportTicketDraft(),
          hasFailed: true,
          showValidation: true,
          onChanged: (SupportTicketDraft _) {},
          onSend: () {},
          onBack: () {},
        ),
      );
    });

    testWidgets('the confirmation survives pseudo-localisation', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'wir-4/support-ticket-sent',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => SupportTicketScreen(
          draft: complete,
          receipt: const SupportTicketReceipt(reference: '1042'),
          onChanged: (SupportTicketDraft _) {},
          onSend: () {},
          onBack: () {},
        ),
      );
    });
  });
}
