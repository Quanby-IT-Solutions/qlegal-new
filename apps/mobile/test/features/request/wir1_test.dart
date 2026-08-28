import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/notary_directory.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';

import '../../core/shell/in_memory_secure_store.dart';
import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// A directory that answers with whatever the test states, or refuses.
class _StubDirectory implements NotaryDirectory {
  _StubDirectory({this.entries = const <NotaryOption>[], this.fails = false});

  final List<NotaryOption> entries;
  final bool fails;
  NotarialAct? lastAct;
  SessionMode? lastMode;

  @override
  Future<List<NotaryOption>> search({
    NotarialAct? act,
    SessionMode? mode,
  }) async {
    lastAct = act;
    lastMode = mode;
    if (fails) throw FailureMapper.of(FailureKind.offline);
    return entries;
  }
}

/// WIR-1 — FR-REQ-03, FR-REQ-04, FR-REQ-05.
void main() {
  NotaryOption notary({
    String id = 'n1',
    String first = 'Maria',
    String last = 'Reyes',
    int fee = 750,
    List<String> specs = const <String>['acknowledgment'],
  }) => NotaryOption(
    id: id,
    firstName: first,
    lastName: last,
    city: 'Quezon City',
    province: 'Metro Manila',
    baseFeePhp: fee,
    specializations: specs,
    availableModes: const <String>['remote'],
    rating: 4.8,
    reviewCount: 32,
  );

  Widget step({
    required List<NotaryOption> notaries,
    bool isLoading = false,
    bool isStale = false,
    DateTime? retrievedAt,
    NotarialAct act = NotarialAct.acknowledgment,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      key: ValueKey<String>(
        '${notaries.length}-$isLoading-$isStale-$retrievedAt',
      ),
      body: RequestWizardScreen(
        step: RequestStep.notary,
        draft: RequestDraft(documentId: 'd1', documentTitle: 'Deed', act: act),
        notaries: notaries,
        isDirectoryLoading: isLoading,
        isDirectoryStale: isStale,
        directoryRetrievedAt: retrievedAt,
        onBack: () {},
        onDraftChanged: (RequestDraft _) {},
        onAdvance: () {},
      ),
    ),
  );

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — real notaries, with the fee the server states.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR1-T01 — FR-REQ-03: the list is the server\'s, not ours', () {
    test('the route is the anonymous one, so R-01 does not reach it', () {
      // `GET /appointments/directory` carries `@AllowAnonymous()` on its handler. This is
      // why the ticket needs no auth work at all.
      expect(HttpNotaryDirectory.endpoint, endsWith('/appointments/directory'));
      expect(HttpNotaryDirectory.endpoint, startsWith('http'));
    });

    test('an entry is read from the server\'s own field names', () {
      // Transcribed from `NotaryDirectoryEntrySchema`, not guessed.
      final NotaryOption? parsed = HttpNotaryDirectory.parseEntry(
        <String, Object?>{
          'id': 'enp-1',
          'firstName': 'Maria',
          'lastName': 'Reyes',
          'city': 'Quezon City',
          'province': 'Metro Manila',
          'specializations': <Object?>['acknowledgment', 'jurat'],
          'baseFee': 750,
          'availableModes': <Object?>['video'],
          'rating': 4.8,
          'reviewCount': 32,
        },
      );
      expect(parsed, isNotNull);
      expect(parsed!.fullName, 'Maria Reyes');
      expect(parsed.place, 'Quezon City, Metro Manila');
      expect(parsed.baseFeePhp, 750);
      expect(parsed.specializations, <String>['acknowledgment', 'jurat']);
    });

    test('a row with no fee is dropped, never rendered with a blank price', () {
      // On a screen whose purpose is comparing notaries by price, a missing fee is worse
      // than a missing notary.
      expect(
        HttpNotaryDirectory.parseEntry(<String, Object?>{
          'id': 'x',
          'firstName': 'A',
          'lastName': 'B',
        }),
        isNull,
      );
      expect(
        HttpNotaryDirectory.parseEntry(<String, Object?>{
          'id': '',
          'firstName': 'A',
          'lastName': 'B',
          'baseFee': 1,
        }),
        isNull,
      );
    });

    test('a malformed list entry costs that entry, not the directory', () {
      // `whereType<String>()`, not a cast — the defect found at OPS-1 and shared with
      // NOT-1 (`WN-064`).
      final NotaryOption? parsed = HttpNotaryDirectory.parseEntry(
        <String, Object?>{
          'id': 'x',
          'firstName': 'A',
          'lastName': 'B',
          'baseFee': 500,
          'specializations': <Object?>['jurat', 42, null],
        },
      );
      expect(parsed!.specializations, <String>['jurat']);
    });

    testWidgets(
      'the fee renders through PhFormats, always two decimals (FR-REQ-05)',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          step(notaries: <NotaryOption>[notary(fee: 1500)]),
        );
        await tester.pump();
        expect(find.text('Maria Reyes'), findsOneWidget);
        // ₱1,500.00 — never "₱1500", which invites a different question at the point of
        // payment.
        expect(find.textContaining(PhFormats.currency(1500)), findsWidgets);
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — filtered by the chosen act.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR1-T02 — FR-REQ-04: filtered by the act, on the server', () {
    test(
      'the act and mode are sent as the route\'s own query parameters',
      () async {
        final List<RequestOptions> sent = <RequestOptions>[];
        final Dio dio = Dio()
          ..httpClientAdapter = _RecordingAdapter(sent, <Object?>[]);
        await HttpNotaryDirectory(
          dio,
        ).search(act: NotarialAct.jurat, mode: SessionMode.remote);
        expect(sent.single.queryParameters['notarizationType'], 'jurat');
        expect(
          sent.single.queryParameters['sessionMode'],
          SessionMode.remote.wireName,
        );
      },
    );

    test('filtering is asked of the server, not done in the client', () async {
      // A client that fetched everything and filtered locally would download a national
      // directory to show five rows.
      final _StubDirectory stub = _StubDirectory();
      await NotaryDirectoryLoader(
        directory: stub,
        cache: NotaryDirectoryCache(InMemorySecureStore()),
      ).load(act: NotarialAct.copyCertification);
      expect(stub.lastAct, NotarialAct.copyCertification);
    });

    test('the act uses the appointment enum, not ActTypeEnum (WN-045)', () {
      // Two enums could answer "which act?" — `ActTypeEnum` mixes documents with acts.
      // These wire names are `AppointmentNotarizationTypeEnum`'s.
      expect(NotarialAct.acknowledgment.wireName, 'acknowledgment');
      expect(NotarialAct.jurat.wireName, 'jurat');
      expect(NotarialAct.oathAffirmation.wireName, 'oath_affirmation');
    });

    test('a notary with no stated specialisation is not filtered out', () {
      // An empty list means "not stated", which is not "none" — a directory entry that
      // omits its specialisations should not vanish from every filter.
      expect(
        notary(specs: const <String>[]).performs((wireName: 'jurat')),
        isTrue,
      );
      expect(
        notary(specs: const <String>['jurat']).performs((wireName: 'jurat')),
        isTrue,
      );
      expect(
        notary(
          specs: const <String>['jurat'],
        ).performs((wireName: 'acknowledgment')),
        isFalse,
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — an empty directory says so and offers a way forward.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR1-T03 — SF-26: an empty list is never a blank screen', () {
    testWidgets('no notaries means the assignment path, not an error', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(step(notaries: const <NotaryOption>[]));
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(RequestWizardScreen)),
      );
      // FR-REQ-01 permits automatic assignment; it is a designed state, not a failure.
      expect(find.text(l10n.reqNotaryAssignedTitle), findsOneWidget);
      expect(find.text(l10n.reqNotaryAssignedBody), findsOneWidget);
      expect(find.text(l10n.commonContinue), findsOneWidget);
    });

    test(
      'a failed fetch with nothing cached degrades to that state, not an error',
      () async {
        final NotaryDirectoryState state = await NotaryDirectoryLoader(
          directory: _StubDirectory(fails: true),
          cache: NotaryDirectoryCache(InMemorySecureStore()),
        ).load(act: NotarialAct.jurat);
        // The user never meets a spinner that never resolves or a dialog about a directory
        // they did not ask to see.
        expect(state.notaries, isEmpty);
        expect(state.isStale, isFalse);
      },
    );

    test('the shipped fallback returns empty rather than throwing', () async {
      // Refusing here would replace a designed screen with an error.
      expect(await const UnavailableNotaryDirectory().search(), isEmpty);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 4 — offline shows the cached list, marked stale.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR1-T04 — NFR-OFF-04: the cached list, marked stale', () {
    test(
      'a successful fetch is cached and a later failure serves it',
      () async {
        final InMemorySecureStore vault = InMemorySecureStore();
        final NotaryDirectoryCache cache = NotaryDirectoryCache(vault);

        final NotaryDirectoryState fresh = await NotaryDirectoryLoader(
          directory: _StubDirectory(entries: <NotaryOption>[notary()]),
          cache: cache,
        ).load(act: NotarialAct.acknowledgment);
        expect(fresh.notaries, hasLength(1));
        expect(fresh.isStale, isFalse);

        final NotaryDirectoryState stale = await NotaryDirectoryLoader(
          directory: _StubDirectory(fails: true),
          cache: cache,
        ).load(act: NotarialAct.acknowledgment);
        expect(stale.notaries.single.fullName, 'Maria Reyes');
        expect(stale.isStale, isTrue);
        expect(stale.retrievedAt, isNotNull);
      },
    );

    test(
      'the cache is keyed per act, so one act never shows another\'s notaries',
      () async {
        final NotaryDirectoryCache cache = NotaryDirectoryCache(
          InMemorySecureStore(),
        );
        await cache.save(NotarialAct.jurat, <NotaryOption>[notary(id: 'j')]);
        expect((await cache.read(NotarialAct.jurat))!.notaries.single.id, 'j');
        expect(await cache.read(NotarialAct.acknowledgment), isNull);
        expect(
          NotaryDirectoryCache.keyFor(NotarialAct.jurat),
          isNot(NotaryDirectoryCache.keyFor(NotarialAct.acknowledgment)),
        );
      },
    );

    test(
      'nothing cached reads as null, distinct from "the server said none"',
      () async {
        final NotaryDirectoryCache cache = NotaryDirectoryCache(
          InMemorySecureStore(),
        );
        expect(await cache.read(NotarialAct.jurat), isNull);
        await cache.save(NotarialAct.jurat, const <NotaryOption>[]);
        expect((await cache.read(NotarialAct.jurat))!.notaries, isEmpty);
      },
    );

    test('an unreadable cache reads as nothing cached', () async {
      final InMemorySecureStore vault = InMemorySecureStore();
      await vault.write(
        NotaryDirectoryCache.keyFor(NotarialAct.jurat),
        'not json',
      );
      expect(await NotaryDirectoryCache(vault).read(NotarialAct.jurat), isNull);
    });

    test('the directory drawer is not a vault drawer — it holds public data', () {
      // A public directory of commissioned notaries says nothing about the person holding
      // the phone. SEC-02's audit stays meaningful only while the vault has few doors.
      expect(NotaryDirectoryCache.prefix, 'directory_');
      expect(NotaryDirectoryCache.prefix, isNot(startsWith('auth_')));
    });

    testWidgets('a stale list carries DOC-2\'s notice, not a second vocabulary', (
      WidgetTester tester,
    ) async {
      final DateTime at = DateTime.now().subtract(const Duration(hours: 3));
      await tester.pumpWidget(
        step(
          notaries: <NotaryOption>[notary()],
          isStale: true,
          retrievedAt: at,
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(RequestWizardScreen)),
      );
      expect(
        find.textContaining(l10n.docListRelativeHours(3)),
        findsOneWidget,
        reason:
            'two staleness vocabularies is how one of them says something different',
      );
    });

    testWidgets('an unknown timestamp says so rather than inventing one', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        step(notaries: <NotaryOption>[notary()], isStale: true),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(RequestWizardScreen)),
      );
      expect(find.text(l10n.docListOfflineNoticeUnknown), findsOneWidget);
    });

    testWidgets('a fresh list carries no notice at all', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(step(notaries: <NotaryOption>[notary()]));
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(RequestWizardScreen)),
      );
      expect(find.text(l10n.docListOfflineNoticeUnknown), findsNothing);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR1-T05 — layout: SF-03, DES-20', () {
    testWidgets('the notary list survives 100/150/200% and the guard rail', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'wir-1/notary-directory',
        // A page-level screen: the harness's component chrome gives no Scaffold, and the
        // wizard's step layout needs one. REQ-1's own snapshots use the same chrome.
        chrome: PumpChrome.page,
        builder: (BuildContext context) => RequestWizardScreen(
          step: RequestStep.notary,
          draft: const RequestDraft(
            documentId: 'd1',
            documentTitle: 'Deed of Sale',
            act: NotarialAct.acknowledgment,
          ),
          notaries: <NotaryOption>[
            notary(),
            notary(id: 'n2', first: 'Jose', last: 'Santos', fee: 1200),
          ],
          isDirectoryStale: true,
          onBack: () {},
          onDraftChanged: (RequestDraft _) {},
          onAdvance: () {},
        ),
      );
    });
  });
}

/// Records the requests Dio would have sent, and replies with [replies].
class _RecordingAdapter implements HttpClientAdapter {
  _RecordingAdapter(this.sent, this.replies);

  final List<RequestOptions> sent;
  final List<Object?> replies;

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
      '[]',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
