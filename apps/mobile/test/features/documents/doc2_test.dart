import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/l10n/generated/app_localizations_en.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_list_cache.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';
import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// DOC-2 — FR-DOC-05, FR-DOC-06, FR-DOC-09, SF-07, NFR-OFF-04.
void main() {
  _liveSessionReadsAsAnInstruction();
  late RecordingAnalyticsSink sink;
  late AnalyticsService analytics;
  final DateTime now = DateTime.utc(2026, 8, 28, 12);

  setUp(() {
    sink = RecordingAnalyticsSink();
    analytics = AnalyticsService(
      sink: sink,
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  DocumentList listOf(
    List<DocumentSummary> documents, {
    bool stale = false,
    DateTime? at,
  }) => DocumentList(documents: documents, isStale: stale, retrievedAt: at);

  Widget wrap(
    DocumentList list, {
    void Function(DocumentSummary)? onOpen,
    void Function(DocumentSummary)? onHelp,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(
        body: DocumentListScreen(
          list: list,
          now: now,
          onOpen: onOpen ?? (DocumentSummary _) {},
          onGetHelp: onHelp ?? (DocumentSummary _) {},
        ),
      ),
    ),
  );

  group('DOC2-T01 — every backend state is mapped (technical note)', () {
    test('all five scan states, explicitly', () {
      expect(ScanStatus.values, hasLength(5));
      expect(
        DocumentStatusMapper.map(scanStatus: 'pending', lifecycle: 'draft'),
        PlainStatus.beingChecked,
      );
      expect(
        DocumentStatusMapper.map(scanStatus: 'infected', lifecycle: 'draft'),
        PlainStatus.needsAnotherCopy,
      );
      expect(
        DocumentStatusMapper.map(scanStatus: 'error', lifecycle: 'draft'),
        PlainStatus.unknown,
        reason:
            'a scanner that failed has told us nothing about the file, and unlike pending '
            'it will not clear on its own — so it falls back with support attached',
      );
      expect(
        DocumentStatusMapper.map(scanStatus: 'clean', lifecycle: 'completed'),
        PlainStatus.notarized,
      );
      expect(
        DocumentStatusMapper.map(scanStatus: 'skipped', lifecycle: 'completed'),
        PlainStatus.notarized,
        reason:
            'the server skips scanning where it has decided it need not run; treating '
            'that as "still being checked" strands those documents forever',
      );
    });

    test('all six document states, explicitly', () {
      expect(DocumentLifecycle.values, hasLength(6));
      const Map<String, PlainStatus> expected = <String, PlainStatus>{
        'pending_signatures': PlainStatus.readyToSign,
        'partially_signed': PlainStatus.readyToSign,
        'completed': PlainStatus.notarized,
        'expired': PlainStatus.expired,
        'cancelled': PlainStatus.cancelled,
      };
      for (final MapEntry<String, PlainStatus> entry in expected.entries) {
        expect(
          DocumentStatusMapper.map(scanStatus: 'clean', lifecycle: entry.key),
          entry.value,
          reason: entry.key,
        );
      }
    });

    test('all seven notarisation stages, explicitly', () {
      expect(NotarisationStage.values, hasLength(7));
      for (final String waiting in <String>['pending', 'confirmed']) {
        expect(
          DocumentStatusMapper.map(
            scanStatus: 'clean',
            lifecycle: 'draft',
            notarisationStage: waiting,
          ),
          PlainStatus.waitingForNotary,
          reason:
              '$waiting: the server needs two words for "we are working on it"; the user '
              'needs one',
        );
      }
      // **Two stages are not waiting, and used to say they were.** Both hand the decision
      // back to the user, and a row that says "waiting" about a document waiting for
      // *them* is a row they will never tap (`WN-179`, `WN-190`).
      expect(
        DocumentStatusMapper.map(
          scanStatus: 'clean',
          lifecycle: 'draft',
          notarisationStage: 'quote_sent',
        ),
        PlainStatus.quoteReady,
        reason:
            'the same state already reads as a quote when it arrives from the pool',
      );
      expect(
        DocumentStatusMapper.map(
          scanStatus: 'clean',
          lifecycle: 'draft',
          notarisationStage: 'in_session',
        ),
        PlainStatus.sessionLive,
        reason: 'the notary is in the room, waiting for the user',
      );
      expect(
        DocumentStatusMapper.map(
          scanStatus: 'clean',
          lifecycle: 'draft',
          notarisationStage: 'ended',
        ),
        PlainStatus.notarized,
      );
      for (final String stopped in <String>['declined', 'cancelled']) {
        expect(
          DocumentStatusMapper.map(
            scanStatus: 'clean',
            lifecycle: 'draft',
            notarisationStage: stopped,
          ),
          PlainStatus.cancelled,
          reason: stopped,
        );
      }
    });

    test('an unknown state falls back safely, never optimistically', () {
      expect(
        DocumentStatusMapper.map(scanStatus: 'quarantined', lifecycle: 'draft'),
        PlainStatus.unknown,
        reason:
            'assuming the best about a scan value we do not understand is how an '
            'unscanned file reaches a notary',
      );
      expect(
        DocumentStatusMapper.map(scanStatus: null, lifecycle: 'draft'),
        PlainStatus.unknown,
      );
      expect(
        DocumentStatusMapper.map(scanStatus: 'clean', lifecycle: 'brand_new'),
        PlainStatus.unknown,
      );
      // And the fallback is the reassuring one, with a way to a human.
      expect(PlainStatus.unknown.isActionable, isFalse);
      expect(PlainStatus.unknown.offersSupport, isTrue);
    });

    testWidgets('the fallback reads as "being checked", never as an error', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          listOf(<DocumentSummary>[
            DocumentSummary.fromWire(
              id: '1',
              title: 'Deed of Sale',
              scanStatus: 'something_new',
              lifecycle: 'draft',
            ),
          ]),
        ),
      );
      await tester.pump();

      expect(find.text('Being checked'), findsOneWidget);
      for (final String alarming in <String>[
        'Error',
        'error',
        'Failed',
        'failed',
        'Unknown',
        'unknown',
        'infected',
      ]) {
        expect(find.textContaining(alarming), findsNothing, reason: alarming);
      }
    });

    test('an invitation is its own status (FR-DOC-06)', () {
      expect(
        DocumentStatusMapper.map(
          scanStatus: 'clean',
          lifecycle: 'pending_signatures',
          isInvitation: true,
        ),
        PlainStatus.invitedToSign,
      );
      expect(
        DocumentStatusMapper.map(
          scanStatus: 'pending',
          lifecycle: 'pending_signatures',
          isInvitation: true,
        ),
        PlainStatus.beingChecked,
        reason:
            'scanning wins over everything — an invitation to sign a file that might yet '
            'be withdrawn must not be actionable',
      );
    });
  });

  group('DOC2-T02 — a row shows title, plain status and date (AC 1, SF-07)', () {
    testWidgets('all three, with an icon as well as a colour', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          listOf(<DocumentSummary>[
            DocumentSummary(
              id: '1',
              title: 'Authorization Letter',
              reference: 'QL-2026-0826-001',
              status: PlainStatus.waitingForNotary,
              updatedAt: DateTime.utc(2026, 8, 26, 4),
            ),
          ]),
        ),
      );
      await tester.pump();

      expect(find.text('Authorization Letter'), findsOneWidget);
      expect(find.text('Ref No. QL-2026-0826-001'), findsOneWidget);
      expect(
        find.text('Waiting for notary'),
        findsOneWidget,
        reason:
            "Annex A-2's list draws the status as its own line; the chip belongs to the "
            'home screen',
      );
      expect(
        find.byWidgetPredicate(
          (Widget widget) =>
              widget is QIcon && widget.asset == QIcons.trackStatus,
        ),
        findsOneWidget,
        reason: 'text AND icon — the tint is never the only signal (SF-07)',
      );
    });

    testWidgets('every status has its own icon', (WidgetTester tester) async {
      final Set<String> icons = <String>{};
      for (final PlainStatus status in PlainStatus.values) {
        await tester.pumpWidget(
          wrap(
            listOf(<DocumentSummary>[
              DocumentSummary(id: status.name, title: 'X', status: status),
            ]),
          ),
        );
        await tester.pump();
        final QIcon icon = tester.widget<QIcon>(
          find
              .descendant(of: find.byType(QCard), matching: find.byType(QIcon))
              .first,
        );
        icons.add(icon.asset);
      }
      // `unknown` deliberately shares `beingChecked`'s icon — it is shown as that status.
      expect(
        icons.length,
        PlainStatus.values.length - 1,
        reason: 'a status distinguished only by tint fails SF-07',
      );
    });

    testWidgets('the row announces as one node, not five fragments', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(
        wrap(
          listOf(<DocumentSummary>[
            const DocumentSummary(
              id: '1',
              title: 'Affidavit',
              reference: 'QL-1',
              status: PlainStatus.notarized,
            ),
          ]),
        ),
      );
      await tester.pump();

      try {
        expect(
          find.bySemanticsLabel('Affidavit. Ref No. QL-1. Notarized'),
          findsOneWidget,
        );
      } finally {
        handle.dispose();
      }
    });

    testWidgets('the two Annex A-2 sections, in order', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          listOf(<DocumentSummary>[
            const DocumentSummary(
              id: '1',
              title: 'Ongoing',
              status: PlainStatus.waitingForNotary,
            ),
            const DocumentSummary(
              id: '2',
              title: 'Done',
              status: PlainStatus.notarized,
            ),
          ]),
        ),
      );
      await tester.pump();

      // "Finished", not "Completed" (`DES-34`, `WN-188`): the section also holds cancelled
      // and expired documents, and calling those completed tells the user their
      // notarisation went through when it did not.
      expect(
        tester.getTopLeft(find.text('In Progress')).dy,
        lessThan(tester.getTopLeft(find.text('Finished')).dy),
      );
    });
  });

  group('DOC2-T10 — a live session row opens (`WN-190`)', () {
    testWidgets('the row is tappable and reports which document', (
      WidgetTester tester,
    ) async {
      // The notary had started the meeting and the row rendered as "Waiting for notary",
      // which is both untrue and unactionable-looking. This pumps the row rather than
      // reading the source, because a status that is actionable in the enum and dead in
      // the widget is exactly the disagreement source-reading tests miss.
      DocumentSummary? opened;
      await tester.pumpWidget(
        wrap(
          listOf(<DocumentSummary>[
            DocumentSummary(
              id: 'appt-1',
              title: 'Deed',
              status: PlainStatus.sessionLive,
            ),
          ]),
          onOpen: (DocumentSummary d) => opened = d,
        ),
      );
      await tester.pump();

      // The label is an instruction now — see `_liveSessionReadsAsAnInstruction` for why.
      // What it gave up ("your notary is waiting") is still said on the line beneath.
      expect(find.text('Join now'), findsOneWidget);
      expect(find.textContaining('waiting for you'), findsOneWidget);
      await tester.tap(find.text('Deed'));
      await tester.pump();
      expect(opened?.id, 'appt-1');
    });

    test('a live session belongs in the unfinished half of the list', () {
      expect(PlainStatus.sessionLive.isFinished, isFalse);
      expect(PlainStatus.sessionLive.isActionable, isTrue);
    });
  });

  group('DOC2-T09 — a cancelled document is not called completed (`DES-34`)', () {
    test('the heading covers every end state it actually holds', () async {
      // The row's own status line still carries the specific outcome; the heading must not
      // contradict it. Observed on a device: a declined request listed as
      // "Completed · Cancelled" (`WN-188`).
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      expect(l10n.docListSectionCompleted, 'Finished');
      expect(
        l10n.docListSectionCompleted,
        isNot('Completed'),
        reason:
            'a legal instrument that was cancelled did not complete, and "Completed" is '
            'what a user checks to confirm it went through',
      );
      for (final PlainStatus status in <PlainStatus>[
        PlainStatus.notarized,
        PlainStatus.expired,
        PlainStatus.cancelled,
      ]) {
        expect(status.isFinished, isTrue, reason: status.name);
      }
    });
  });

  group('DOC2-T03 — being checked is not actionable (AC 2, FR-DOC-05)', () {
    testWidgets('the row cannot be opened, and says why', (
      WidgetTester tester,
    ) async {
      final List<DocumentSummary> opened = <DocumentSummary>[];
      await tester.pumpWidget(
        wrap(
          listOf(<DocumentSummary>[
            const DocumentSummary(
              id: '1',
              title: 'Deed of Sale',
              status: PlainStatus.beingChecked,
            ),
          ]),
          onOpen: opened.add,
        ),
      );
      await tester.pump();

      await tester.tap(find.text('Deed of Sale'));
      await tester.pumpAndSettle();

      expect(opened, isEmpty);
      expect(
        find.text("You'll be able to open this once the check finishes."),
        findsOneWidget,
        reason:
            'a tap that silently fails is how a user decides the app is broken; the row '
            'says why instead',
      );
      expect(
        find.textContaining('We check every file for safety'),
        findsOneWidget,
      );
    });

    testWidgets('a cleared row can be opened', (WidgetTester tester) async {
      final List<DocumentSummary> opened = <DocumentSummary>[];
      await tester.pumpWidget(
        wrap(
          listOf(<DocumentSummary>[
            const DocumentSummary(
              id: '1',
              title: 'Affidavit',
              status: PlainStatus.notarized,
            ),
          ]),
          onOpen: opened.add,
        ),
      );
      await tester.pump();
      await tester.tap(find.text('Affidavit'));
      await tester.pumpAndSettle();
      expect(opened.single.id, '1');
    });
  });

  group('DOC2-T04 — a refused file is explained, with support (AC 3)', () {
    testWidgets('non-alarming words, and one tap to a human', (
      WidgetTester tester,
    ) async {
      final List<DocumentSummary> helped = <DocumentSummary>[];
      await tester.pumpWidget(
        wrap(
          listOf(<DocumentSummary>[
            DocumentSummary.fromWire(
              id: '1',
              title: 'Scan.pdf',
              scanStatus: 'infected',
              lifecycle: 'draft',
            ),
          ]),
          onHelp: helped.add,
        ),
      );
      await tester.pump();

      expect(find.text('Needs another copy'), findsWidgets);
      expect(
        find.textContaining("Adding it again usually fixes it"),
        findsOneWidget,
        reason: 'names the fix first',
      );
      for (final String alarming in <String>[
        'virus',
        'infected',
        'malware',
        'threat',
        'dangerous',
      ]) {
        expect(
          find.textContaining(alarming),
          findsNothing,
          reason:
              '$alarming: a word that frightens someone who has no idea what it means, '
              'for a malformed scan that is not their fault',
        );
      }

      await tester.tap(find.text('Get help with this'));
      await tester.pumpAndSettle();
      expect(helped.single.id, '1');
    });

    testWidgets('a cleared row offers no support button', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          listOf(<DocumentSummary>[
            const DocumentSummary(
              id: '1',
              title: 'Affidavit',
              status: PlainStatus.notarized,
            ),
          ]),
        ),
      );
      await tester.pump();
      expect(
        find.text('Get help with this'),
        findsNothing,
        reason:
            'FND-4 already puts support on every screen; a per-row button where nothing '
            'is wrong is noise',
      );
    });
  });

  group('DOC2-T05 — the list survives being offline (AC 5, FR-DOC-09)', () {
    testWidgets('cached rows are shown, with a plain staleness notice', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          listOf(
            <DocumentSummary>[
              const DocumentSummary(
                id: '1',
                title: 'Affidavit',
                status: PlainStatus.notarized,
              ),
            ],
            stale: true,
            at: now.subtract(const Duration(hours: 2)),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Affidavit'), findsOneWidget);
      // The banner says the list is old; the card beneath the rows says how old.
      expect(find.text("You're offline."), findsOneWidget);
      expect(
        find.textContaining('Last updated: 2 hours ago'),
        findsOneWidget,
        reason:
            '"may not be current" without a time leaves the user unable to judge how much '
            'to trust it',
      );
      // The state carries a mark as well as a tint, so it survives greyscale (SF-07).
      expect(find.byIcon(Icons.wifi_off), findsOneWidget);
      expect(
        find.byWidgetPredicate(
          (Widget widget) =>
              widget is QIcon && widget.asset == QIcons.information,
        ),
        findsOneWidget,
      );
    });

    testWidgets('with no timestamp it says so rather than inventing one', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          listOf(<DocumentSummary>[
            const DocumentSummary(
              id: '1',
              title: 'Affidavit',
              status: PlainStatus.notarized,
            ),
          ], stale: true),
        ),
      );
      await tester.pump();
      expect(find.text("You're offline."), findsOneWidget);
      expect(
        find.text("We don't know when this list was last updated."),
        findsOneWidget,
      );
    });

    test('staleness is said the way a person would say it', () async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      for (final (Duration elapsed, String expected) in <(Duration, String)>[
        (Duration(seconds: 30), 'just now'),
        (Duration(minutes: 1), '1 minute ago'),
        (Duration(minutes: 45), '45 minutes ago'),
        (Duration(hours: 1), '1 hour ago'),
        (Duration(hours: 23), '23 hours ago'),
        (Duration(days: 1), 'yesterday'),
        (Duration(days: 4), '4 days ago'),
      ]) {
        expect(
          DocumentListScreen.staleness(l10n, now.subtract(elapsed), now),
          expected,
          reason: elapsed.toString(),
        );
      }
    });

    test('the cache round-trips, and comes back marked stale', () async {
      final InMemorySecureStore vault = InMemorySecureStore();
      final DocumentListCache cache = DocumentListCache(vault);

      await cache.save(
        DocumentList(
          documents: <DocumentSummary>[
            const DocumentSummary(
              id: '1',
              title: 'Affidavit',
              reference: 'QL-1',
              status: PlainStatus.notarized,
            ),
          ],
          retrievedAt: now,
        ),
      );

      final DocumentList? read = await cache.read();
      expect(read!.documents.single.title, 'Affidavit');
      expect(read.documents.single.status, PlainStatus.notarized);
      expect(read.retrievedAt, now);
      expect(
        read.isStale,
        isTrue,
        reason:
            'anything from the cache is by definition not the server\'s latest word',
      );
    });

    test('nothing cached is not the same as an empty list', () async {
      final DocumentListCache cache = DocumentListCache(InMemorySecureStore());
      expect(
        await cache.read(),
        isNull,
        reason:
            'showing "No documents yet" to someone who has never been online is a '
            'confident lie',
      );
    });

    test('one corrupt row does not cost the user the others', () async {
      final InMemorySecureStore vault = InMemorySecureStore();
      await vault.write(
        DocumentListCache.listKey,
        '{"retrievedAt":"2026-08-28T12:00:00.000Z","documents":['
        '{"id":"1","title":"Good","status":"notarized"},'
        '{"title":"No id"},'
        '{"id":"2","title":"Also good","status":"whatWasThis"}]}',
      );

      final DocumentList? read = await DocumentListCache(vault).read();
      expect(read!.documents.map((DocumentSummary d) => d.title), <String>[
        'Good',
        'Also good',
      ]);
      expect(
        read.documents.last.status,
        PlainStatus.unknown,
        reason:
            'a cache written by a build that knew a status this one does not is exactly '
            'when guessing would show a stale, confident, wrong answer',
      );
    });

    test(
      'the cache lives in its own vault namespace, and purges by prefix',
      () async {
        final InMemorySecureStore vault = InMemorySecureStore();
        final DocumentListCache cache = DocumentListCache(vault);
        await cache.save(const DocumentList.empty());
        await vault.write('auth_token', 'keep me');

        expect(
          vault.values.keys.any(
            (String k) => k.startsWith(DocumentListCache.prefix),
          ),
          isTrue,
        );
        await cache.clearAll();
        expect(await cache.read(), isNull);
        expect(
          vault.values['auth_token'],
          'keep me',
          reason:
              'D-02: AUTH-1 owns the auth_ keys — same vault, different drawer',
        );
      },
    );
  });

  group('DOC2-T06 — search, and the two empty states', () {
    testWidgets('nothing yet is guided, not blank', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(const DocumentList.empty()));
      await tester.pump();

      expect(find.text('Nothing here yet'), findsOneWidget);
      expect(
        find.byType(QTextField),
        findsNothing,
        reason:
            'a search box over an empty list is a control that cannot succeed',
      );
    });

    test('search matches the reference as well as the title', () {
      final DocumentList list = listOf(<DocumentSummary>[
        const DocumentSummary(
          id: '1',
          title: 'Affidavit',
          reference: 'QL-2026-0826-001',
          status: PlainStatus.notarized,
        ),
        const DocumentSummary(
          id: '2',
          title: 'Deed of Sale',
          reference: 'QL-2026-0815-002',
          status: PlainStatus.notarized,
        ),
      ]);

      expect(list.search('affi').documents.single.id, '1');
      expect(
        list.search('0826').documents.single.id,
        '1',
        reason:
            'the number is what a user reads off an email or hears from an agent — the '
            'one search that has to work',
      );
      expect(list.search('  ').documents, hasLength(2));
      expect(list.search('nothing').documents, isEmpty);
    });

    testWidgets('no matches is not the same as no documents', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          listOf(<DocumentSummary>[
            const DocumentSummary(
              id: '1',
              title: 'Affidavit',
              status: PlainStatus.notarized,
            ),
          ]),
        ),
      );
      await tester.pump();

      await tester.enterText(find.byType(TextField), 'zzz');
      await tester.pumpAndSettle();

      expect(find.textContaining('Nothing matched "zzz"'), findsOneWidget);
      expect(find.text('Nothing here yet'), findsNothing);
    });
  });

  group('DOC2-T07 — the funnel, and every scale', () {
    testWidgets('the list reports itself', (WidgetTester tester) async {
      await tester.pumpWidget(wrap(const DocumentList.empty()));
      await tester.pump();
      expect(
        sink.payloads.firstWhere(
          (Map<String, Object> p) => p['event'] == 'step_viewed',
        ),
        containsPair('step', 'document_list'),
      );
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'doc-2/document-list',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) => DocumentListScreen(
          now: now,
          list: listOf(<DocumentSummary>[
            const DocumentSummary(
              id: '1',
              title: 'Authorization Letter',
              reference: 'QL-2026-0826-001',
              status: PlainStatus.waitingForNotary,
            ),
            const DocumentSummary(
              id: '2',
              title: 'Affidavit',
              reference: 'QL-2026-0820-015',
              status: PlainStatus.notarized,
            ),
          ]),
          onOpen: (DocumentSummary _) {},
          onGetHelp: (DocumentSummary _) {},
        ),
      );
    });

    testWidgets('the offline state too', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'doc-2/document-list-offline',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) => DocumentListScreen(
          now: now,
          list: listOf(
            <DocumentSummary>[
              const DocumentSummary(
                id: '1',
                title: 'Affidavit',
                status: PlainStatus.notarized,
              ),
            ],
            stale: true,
            at: now.subtract(const Duration(hours: 2)),
          ),
          onOpen: (DocumentSummary _) {},
          onGetHelp: (DocumentSummary _) {},
        ),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'doc-2/document-list-pseudo',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) => DocumentListScreen(
          now: now,
          list: listOf(<DocumentSummary>[
            DocumentSummary.fromWire(
              id: '1',
              title: 'Scan.pdf',
              scanStatus: 'infected',
              lifecycle: 'draft',
            ),
          ]),
          onOpen: (DocumentSummary _) {},
          onGetHelp: (DocumentSummary _) {},
        ),
      );
    });
  });
}

/// The live session says what to do, not what is happening.
///
/// **Two statuses on one list meant opposite things and read almost the same.** "Waiting
/// for notary" says do nothing; "Your notary is waiting" says act now — and told apart by
/// word order alone, on a label people glance at, they were mistaken for each other. The
/// live one opens with a verb so it cannot be skimmed as passive.
///
/// The other two are verbatim from Annex A-2 and are not ours to reword; this one was
/// authored during `WN-190`, which is why it is the one that moved.
void _liveSessionReadsAsAnInstruction() {
  test(
    'the live-session label is an instruction, and the waiting one is not',
    () {
      final AppL10n l10n = AppL10nEn();

      expect(
        l10n.docStatusSessionLive,
        'Join now',
        reason: 'a status that needs the user to act must open with the verb',
      );
      expect(
        l10n.docStatusWaitingForNotary,
        'Waiting for notary',
        reason: 'verbatim from Annex A-2 screen 10 — not ours to change',
      );

      // The point of the change: the two no longer share their opening words, so a glance
      // cannot confuse them.
      expect(
        l10n.docStatusSessionLive.split(' ').first.toLowerCase(),
        isNot(l10n.docStatusWaitingForNotary.split(' ').first.toLowerCase()),
      );

      // And what the label gave up is still said, one line down.
      expect(l10n.docStatusSessionLiveDetail, contains('waiting for you'));
      expect(l10n.docStatusSessionLiveDetail, contains('join'));
    },
  );
}
