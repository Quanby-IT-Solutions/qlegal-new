import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/ops/data/maintenance_windows.dart';
import 'package:mobile/features/ops/presentation/screens/maintenance_notice_banner.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter({this.body = '[]', this.status = 200});

  final String body;
  final int status;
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

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

Dio shellLike(HttpClientAdapter a) {
  final Dio dio = Dio()..httpClientAdapter = a;
  dio.interceptors.add(
    ShellInterceptor(
      policy: const NetworkPolicy(),
      connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      client: dio,
      sleep: (Duration _) async {},
    ),
  );
  return dio;
}

String windowJson({
  String id = 'w1',
  String audience = 'client',
  String starts = '2026-08-28T13:00:00Z',
  String ends = '2026-08-28T15:00:00Z',
  String message = 'We are upgrading the signing service.',
}) =>
    '{"id":"$id","title":"Planned maintenance","message":"$message",'
    '"audience":"$audience","startsAt":"$starts","endsAt":"$ends",'
    '"durationMinutes":120,"createdAt":"2026-08-20T00:00:00Z",'
    '"updatedAt":"2026-08-20T00:00:00Z"}';

/// WIR-3 — FR-GEN-10, NFR-REL-05.
void main() {
  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — a scheduled window is stated in Manila time, 12-hour.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR3-T01 — the window, read from the real route', () {
    test('the route is the published one', () {
      expect(HttpMaintenanceWindows.endpoint, endsWith('/maintenance/notices'));
    });

    test('a client window is read in full', () async {
      final _Adapter a = _Adapter(body: '[${windowJson()}]');
      final List<MaintenanceWindow> windows = await HttpMaintenanceWindows(
        shellLike(a),
      ).upcoming();
      expect(windows.single.id, 'w1');
      expect(windows.single.startsAt, DateTime.utc(2026, 8, 28, 13));
      expect(windows.single.endsAt, DateTime.utc(2026, 8, 28, 15));
      // Past windows are the server's to exclude; asking for them would be asking for
      // notices the criterion says not to show.
      expect(a.sent.single.queryParameters['includePast'], isFalse);
    });

    test('soonest first — the next window is the one to plan around', () async {
      final List<MaintenanceWindow> windows = await HttpMaintenanceWindows(
        shellLike(
          _Adapter(
            body:
                '[${windowJson(id: "later", starts: "2026-09-01T13:00:00Z", ends: "2026-09-01T15:00:00Z")},'
                '${windowJson(id: "sooner")}]',
          ),
        ),
      ).upcoming();
      expect(windows.map((MaintenanceWindow w) => w.id), <String>[
        'sooner',
        'later',
      ]);
    });

    testWidgets('the banner states both ends in Manila time, 12-hour', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        MaintenanceNoticeBanner(
          window: MaintenanceWindow(
            id: 'w1',
            title: 'Planned maintenance',
            message: 'We are upgrading the signing service.',
            audience: MaintenanceAudience.client,
            // 21:00–23:00 Manila.
            startsAt: DateTime.utc(2026, 8, 28, 13),
            endsAt: DateTime.utc(2026, 8, 28, 15),
          ),
          now: DateTime.utc(2026, 8, 28, 10),
        ),
      );
      await tester.pump();

      // `DateFormat.jm` separates the time from AM/PM with a narrow no-break space
      // (U+202F), so a literal ' PM' never matches. Normalised rather than matched
      // loosely: the assertion is about the *format*, which is what NFR-LOC-02 requires.
      final String rendered = tester
          .widgetList<Text>(find.byType(Text))
          .map((Text t) => t.data ?? '')
          .join(' ')
          .replaceAll('\u202f', ' ')
          .replaceAll('\u00a0', ' ');
      expect(rendered, contains('9:00 PM'), reason: '21:00 Manila, 12-hour');
      expect(rendered, contains('11:00 PM'), reason: 'and when it ends');
      expect(rendered, isNot(contains('21:00')), reason: 'never 24-hour');
      // The operator's own wording, shown as written.
      expect(
        find.text('We are upgrading the signing service.'),
        findsOneWidget,
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — a window that has passed shows nothing.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR3-T02 — a stale notice is worse than none', () {
    final MaintenanceWindow window = MaintenanceWindow(
      id: 'w1',
      title: 'Planned maintenance',
      message: '',
      audience: MaintenanceAudience.client,
      startsAt: DateTime.utc(2026, 8, 28, 13),
      endsAt: DateTime.utc(2026, 8, 28, 15),
    );

    test('before, during and after are three different answers', () {
      expect(window.isCurrentOrUpcoming(DateTime.utc(2026, 8, 28, 10)), isTrue);
      expect(window.isActive(DateTime.utc(2026, 8, 28, 10)), isFalse);

      expect(window.isCurrentOrUpcoming(DateTime.utc(2026, 8, 28, 14)), isTrue);
      expect(window.isActive(DateTime.utc(2026, 8, 28, 14)), isTrue);

      // Finished. A banner still up teaches the user it does not mean anything.
      expect(
        window.isCurrentOrUpcoming(DateTime.utc(2026, 8, 28, 16)),
        isFalse,
      );
      expect(window.isActive(DateTime.utc(2026, 8, 28, 16)), isFalse);
    });

    test('the chooser skips finished windows and takes the next', () {
      final MaintenanceWindow later = MaintenanceWindow(
        id: 'w2',
        title: 'Later',
        message: '',
        audience: MaintenanceAudience.client,
        startsAt: DateTime.utc(2026, 9, 1, 13),
        endsAt: DateTime.utc(2026, 9, 1, 15),
      );
      expect(
        HttpMaintenanceWindows.nextOf(<MaintenanceWindow>[
          window,
          later,
        ], DateTime.utc(2026, 8, 28, 16))?.id,
        'w2',
      );
      expect(
        HttpMaintenanceWindows.nextOf(<MaintenanceWindow>[
          window,
        ], DateTime.utc(2026, 8, 28, 16)),
        isNull,
      );
      expect(
        HttpMaintenanceWindows.nextOf(
          const <MaintenanceWindow>[],
          DateTime.utc(2026, 8, 28),
        ),
        isNull,
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — a failed fetch changes nothing.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR3-T03 — a notice nobody could fetch is not an incident', () {
    test('a 500 gives no banner and no error', () async {
      expect(
        await HttpMaintenanceWindows(
          shellLike(_Adapter(status: 500)),
        ).upcoming(),
        isEmpty,
      );
    });

    test('a body the app cannot read gives no banner and no error', () async {
      for (final String body in <String>['{}', '"nope"', 'null']) {
        expect(
          await HttpMaintenanceWindows(
            shellLike(_Adapter(body: body)),
          ).upcoming(),
          isEmpty,
          reason: body,
        );
      }
    });

    test('no session means an empty list, which is silence', () async {
      // `listForUser` carries @AllowAnonymous() but returns [] without a session — it does
      // not reject the caller, it tells them nothing (`WN-069`). Silence is the right
      // outcome either way.
      expect(
        await HttpMaintenanceWindows(
          shellLike(_Adapter(body: '[]')),
        ).upcoming(),
        isEmpty,
      );
    });

    test('the refusing implementation is silent, not throwing', () async {
      // An absent advance notice is a missing courtesy; an exception on app open would be
      // an outage. OPS-1's kill-switch is what actually stops anything.
      expect(await const UnavailableMaintenanceWindows().upcoming(), isEmpty);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // The audience, and rows the banner could not state.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR3-T04 — this app is the client audience', () {
    test('all and client reach this app; enp does not', () async {
      final List<MaintenanceWindow> windows = await HttpMaintenanceWindows(
        shellLike(
          _Adapter(
            body:
                '[${windowJson(id: "a", audience: "all")},'
                '${windowJson(id: "c", audience: "client")},'
                '${windowJson(id: "e", audience: "enp")}]',
          ),
        ),
      ).upcoming();
      // A notice about a system this user never touches is noise they learn to scroll past.
      expect(windows.map((MaintenanceWindow w) => w.id), <String>['a', 'c']);
    });

    test(
      'an unrecognised audience is dropped, not shown to everyone',
      () async {
        // Guessing wrong here means telling clients about an ENP-only outage.
        expect(
          await HttpMaintenanceWindows(
            shellLike(_Adapter(body: '[${windowJson(audience: "warehouse")}]')),
          ).upcoming(),
          isEmpty,
        );
      },
    );

    test('a window with no times is dropped', () async {
      // A banner that names no hours is a warning the user cannot plan around.
      expect(
        await HttpMaintenanceWindows(
          shellLike(
            _Adapter(
              body:
                  '[{"id":"w1","audience":"client","title":"x","message":"y"}]',
            ),
          ),
        ).upcoming(),
        isEmpty,
      );
    });

    test('a window with no message still shows its times', () async {
      final List<MaintenanceWindow> windows = await HttpMaintenanceWindows(
        shellLike(_Adapter(body: '[${windowJson(message: "")}]')),
      ).upcoming();
      expect(windows.single.message, '');
      expect(windows.single.startsAt, DateTime.utc(2026, 8, 28, 13));
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 4 — the maintenance screen wins over the banner.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR3-T05 — precedence: the stopped user is not also warned', () {
    testWidgets('the banner is drawn above the app, not over it', (
      WidgetTester tester,
    ) async {
      // A banner is a notice, not a gate: nothing has happened yet, so the app stays
      // entirely usable underneath it.
      await pumpComponent(
        tester,
        Column(
          children: <Widget>[
            MaintenanceNoticeBanner(
              window: MaintenanceWindow(
                id: 'w1',
                title: 'Planned maintenance',
                message: '',
                audience: MaintenanceAudience.client,
                startsAt: DateTime.utc(2026, 8, 28, 13),
                endsAt: DateTime.utc(2026, 8, 28, 15),
              ),
              now: DateTime.utc(2026, 8, 28, 10),
            ),
            const Expanded(child: Text('the app, still usable')),
          ],
        ),
        chrome: PumpChrome.page,
      );
      expect(find.text('the app, still usable'), findsOneWidget);
      expect(find.text('Planned maintenance'), findsOneWidget);
    });

    test('an active window is still shown while the switch is off', () {
      // The switch and the schedule are two different facts. A window that has started
      // without the kill-switch being thrown is exactly when the warning matters most.
      final MaintenanceWindow active = MaintenanceWindow(
        id: 'w1',
        title: 'Planned maintenance',
        message: '',
        audience: MaintenanceAudience.client,
        startsAt: DateTime.utc(2026, 8, 28, 13),
        endsAt: DateTime.utc(2026, 8, 28, 15),
      );
      expect(active.isActive(DateTime.utc(2026, 8, 28, 14)), isTrue);
      expect(
        HttpMaintenanceWindows.nextOf(<MaintenanceWindow>[
          active,
        ], DateTime.utc(2026, 8, 28, 14))?.id,
        'w1',
      );
    });

    test('the gate reaches the banner only after both stop screens', () {
      // Proven by reading the one place the order lives: a forced update returns first, a
      // maintenance screen second, and the banner is built from what is left. A banner
      // underneath a maintenance screen is noise — the user is already stopped, and
      // telling them when it starts answers a question they no longer have.
      final String gate = File(
        'lib/features/ops/presentation/screens/operational_gate.dart',
      ).readAsStringSync();
      final int forced = gate.indexOf('ForcedUpdateScreen(');
      final int maintenance = gate.indexOf('MaintenanceScreen(');
      final int banner = gate.indexOf('MaintenanceNoticeBanner(');
      expect(forced, greaterThan(-1));
      expect(maintenance, greaterThan(forced));
      expect(banner, greaterThan(maintenance));
    });
  });

  group('WIR3-T06 — layout: SF-03, DES-20, NFR-LOC-01', () {
    testWidgets('the banner holds at every scale and in pseudo-locale', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'wir-3/maintenance-notice',
        builder: (BuildContext context) => MaintenanceNoticeBanner(
          window: MaintenanceWindow(
            id: 'w1',
            title: 'Planned maintenance',
            message: 'We are upgrading the signing service.',
            audience: MaintenanceAudience.all,
            startsAt: DateTime.utc(2026, 8, 28, 13),
            endsAt: DateTime.utc(2026, 8, 28, 15),
          ),
          now: DateTime.utc(2026, 8, 28, 10),
        ),
      );
    });
  });
}
