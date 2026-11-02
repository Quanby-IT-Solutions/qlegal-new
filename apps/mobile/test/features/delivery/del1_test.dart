import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/security/retention.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/data/delivery_seams.dart';
import 'package:mobile/features/delivery/data/delivery_store.dart';
import 'package:mobile/features/delivery/data/document_verifier.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';
import 'package:mobile/features/delivery/domain/verification_outcome.dart';
import 'package:mobile/features/delivery/presentation/screens/completion_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_document_screen.dart';

import '../../core/shell/in_memory_secure_store.dart';
import '../../support/evidence.dart';
import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../session/task5_evidence_contract.dart';

/// DEL-1 — FR-DEL-01..05, SEC-05, NFR-OFF-04, INT-07.
void main() {
  final DateTime notarizedAt = DateTime.utc(2026, 8, 26, 2, 30);

  NotarizedDocument document({
    String? code = 'QL-4F2A-9C31',
    String? localPath,
    DateTime? downloadedAt,
    NotarialRegisterEntry register = const NotarialRegisterEntry(
      documentNumber: '142',
      pageNumber: '29',
      bookNumber: 'IV',
      seriesOf: '2026',
    ),
  }) => NotarizedDocument(
    id: 'doc-1',
    title: 'Deed of Sale',
    notaryName: 'Atty. Reyes',
    notarizedAt: notarizedAt,
    actNumber: 'ACT-2026-0142',
    verificationCode: code,
    register: register,
    localPath: localPath,
    downloadedAt: downloadedAt,
  );

  Widget wrap(Widget child, {String key = 'k'}) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(key: ValueKey<String>(key), body: child),
  );

  Widget documentView({
    NotarizedDocument? doc,
    VerificationResult? verification,
    bool isOffline = false,
    bool isChecking = false,
    bool justCopied = false,
    bool downloadAvailable = false,
    bool shareAvailable = false,
    bool showSigningNotice = false,
    VoidCallback? onCopy,
    VoidCallback? onCheck,
    VoidCallback? onDownload,
    VoidCallback? onShare,
    VoidCallback? onView,
    bool isViewLoading = false,
    bool isDownloadLoading = false,
    ({String title, String body})? notice,
  }) => wrap(
    NotarizedDocumentScreen(
      document: doc ?? document(),
      verification: verification,
      isOffline: isOffline,
      isChecking: isChecking,
      justCopied: justCopied,
      isDownloadAvailable: downloadAvailable,
      isShareAvailable: shareAvailable,
      showSigningNotice: showSigningNotice,
      onView: onView,
      isViewLoading: isViewLoading,
      isDownloadLoading: isDownloadLoading,
      notice: notice,
      onCopyCode: onCopy ?? () {},
      onCheckNow: onCheck ?? () {},
      onDownload: onDownload ?? () {},
      onShare: onShare ?? () {},
      onBack: () {},
    ),
    key:
        '$isOffline-$isChecking-$justCopied-$downloadAvailable-'
        '$shareAvailable-$showSigningNotice-${verification?.outcome}-'
        '${onView != null}-$isViewLoading-$isDownloadLoading-${notice?.title}',
  );

  // ───────────────────────────────────────────────────────────────────────────────────
  // `WN-262` — View, the affordance web has always had.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WN-262 — reading the sealed PDF, not only saving it', () {
    testWidgets('View is offered where a viewer can be reached', (
      WidgetTester tester,
    ) async {
      int opened = 0;
      await tester.pumpWidget(
        documentView(downloadAvailable: true, onView: () => opened++),
      );
      await tester.pumpAndSettle();

      final Finder view = find.byKey(const Key('document-view-action'));
      expect(view, findsOneWidget);
      // The controls sit below the fold on a phone-sized surface.
      await tester.ensureVisible(view);
      await tester.pumpAndSettle();
      await tester.tap(view);
      await tester.pump();
      expect(opened, 1);
    });

    testWidgets('and absent — not disabled — where one cannot', (
      WidgetTester tester,
    ) async {
      // A greyed View would promise a reader that is not reachable from this surface. The
      // rule on this screen has always been that an unavailable control is not drawn.
      await tester.pumpWidget(documentView(downloadAvailable: true));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('document-view-action')), findsNothing);
    });

    testWidgets('the wait says it is working, and cannot be pressed twice', (
      WidgetTester tester,
    ) async {
      // The 425 wait runs for tens of seconds. Silence there is indistinguishable from a
      // button that does nothing, and a second tap would start a second fetch.
      int opened = 0;
      await tester.pumpWidget(
        documentView(
          downloadAvailable: true,
          onView: () => opened++,
          isViewLoading: true,
        ),
      );
      // `pump`, never `pumpAndSettle`: the loading indicator animates for as long as the
      // fetch runs, so there is deliberately nothing to settle to.
      await tester.pump();

      final Finder view = find.byKey(const Key('document-view-action'));
      await tester.ensureVisible(view);
      await tester.pump();
      await tester.tap(view, warnIfMissed: false);
      await tester.pump();
      expect(opened, 0, reason: 'a fetch already in flight is not restarted');
      // Said on the View button and again as the reason Download is briefly unavailable —
      // both are the same fact, and SF-08 requires each disabled control to state it.
      expect(find.text('Opening your document…'), findsAtLeastNWidgets(1));
    });

    testWidgets('a seal that has not published yet is a wait, not a failure', (
      WidgetTester tester,
    ) async {
      // Nothing has gone wrong: the act finished and the vault is still writing. Saying
      // "Support reference: QL20" here would be alarming and false.
      await tester.pumpWidget(
        documentView(
          downloadAvailable: true,
          onView: () {},
          notice: (
            title: 'Your sealed copy is still being prepared',
            body: 'The notarization is finished.',
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('document-delivery-notice')), findsOneWidget);
      expect(
        find.text('Your sealed copy is still being prepared'),
        findsOneWidget,
      );
      // Still a way forward, so the notice is never a dead end (SF-26).
      expect(find.byKey(const Key('document-view-action')), findsOneWidget);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — completion notifies and deep-links (FR-DEL-01, NOT-1).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('DEL1-T01 — FR-DEL-01: completion, and the route a notification lands on', () {
    testWidgets('Annex A-2 screen 9 renders exactly its approved elements', (
      WidgetTester tester,
    ) async {
      int viewed = 0;
      int home = 0;
      await tester.pumpWidget(
        wrap(
          CompletionScreen(
            onViewDocument: () => viewed++,
            onDownload: () {},
            onShare: () {},
            onBackToHome: () => home++,
          ),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(CompletionScreen)),
      );

      expect(find.text(l10n.delCompletedTitle), findsOneWidget);
      expect(find.text(l10n.delCompletedBody), findsOneWidget);
      expect(find.text('Your document has been notarized!'), findsOneWidget);
      expect(
        find.text('A copy has been saved to your documents.'),
        findsOneWidget,
      );
      expect(find.text(l10n.delViewDocument), findsOneWidget);
      expect(find.text(l10n.delDownload), findsOneWidget);
      expect(find.text(l10n.delShare), findsOneWidget);
      expect(find.text(l10n.delBackToHome), findsOneWidget);

      await tester.tap(find.text(l10n.delViewDocument));
      await tester.pump();
      expect(viewed, 1);
      await tester.ensureVisible(find.text(l10n.delBackToHome));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.delBackToHome));
      await tester.pump();
      expect(home, 1);
    });

    test('the document route is published, so a notification can deep-link to it', () {
      // FR-DEL-01 requires the notification to deep-link to the document. NOT-1 resolves a
      // payload's `route` name against this registry and drops anything unpublished, so
      // the link only exists if the route is here — which is why this is asserted rather
      // than assumed.
      final AppRoute? route = RouteRegistry.byName('notarizedDocument');
      expect(route, isNotNull);
      expect(route!.helpTopic, 'delivery');
      expect(
        route.gate,
        RouteGate.verified,
        reason:
            'a notarized document is not readable without a verified session',
      );
      expect(
        route.isFullScreen,
        isTrue,
        reason:
            'the registry cannot express "inside a tab but not its root" — see WN-056; '
            'claiming the shell would render a shell with no bar',
      );
      // NAV-1's invariant still holds: exactly one route per destination, the tab root.
      expect(
        RouteRegistry.routes.where(
          (AppRoute r) => r.destination == NavDestination.documents,
        ),
        hasLength(1),
      );

      final AppRoute? completion = RouteRegistry.byName('deliveryCompleted');
      expect(completion, isNotNull);
      expect(
        completion!.isFullScreen,
        isTrue,
        reason: 'a bottom bar under "You\'re all set!" invites walking away',
      );
    });

    testWidgets('the disabled controls carry their reason (SF-08)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          CompletionScreen(
            onViewDocument: () {},
            onDownload: () {},
            onShare: () {},
            onBackToHome: () {},
            isDownloadAvailable: false,
            isShareAvailable: false,
          ),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(CompletionScreen)),
      );
      // The reason travels with the control — QButton renders it beneath the button and
      // wraps the pair in one semantics container, so the reason is never orphaned from
      // the button it explains.
      expect(find.text(l10n.delDownloadUnavailableTitle), findsOneWidget);
      expect(find.text(l10n.delShareUnavailableTitle), findsOneWidget);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — notarial details and verification reference in plain language
  //        (FR-DEL-02, FR-DEL-04).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('DEL1-T02 — FR-DEL-02 / FR-DEL-04: what the document view shows', () {
    testWidgets('notarial details, the register entry and the code all render', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(documentView());
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotarizedDocumentScreen)),
      );

      expect(find.text('Deed of Sale'), findsOneWidget);
      expect(find.text(l10n.delDetailsHeading), findsOneWidget);
      expect(find.text('Atty. Reyes'), findsOneWidget);
      expect(find.text(PhFormats.dateLong(notarizedAt)), findsOneWidget);
      expect(find.text('ACT-2026-0142'), findsOneWidget);

      // The Doc./Page/Book/Series block — how an act is located in the notary's register.
      expect(find.text(l10n.delRegisterHeading), findsOneWidget);
      for (final String value in <String>['142', '29', 'IV', '2026']) {
        expect(find.text(value), findsOneWidget);
      }

      expect(find.text(l10n.delVerificationHeading), findsOneWidget);
      expect(find.text('QL-4F2A-9C31'), findsOneWidget);
      // FR-DEL-04's required one-line "what this proves".
      expect(find.text(l10n.delVerificationExplainer), findsOneWidget);
    });

    testWidgets('a label and its value are announced as one node', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(documentView());
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotarizedDocumentScreen)),
      );
      final List<String> labels = tester
          .widgetList<Semantics>(find.byType(Semantics))
          .where((Semantics s) => s.properties.label != null)
          .map((Semantics s) => s.properties.label!)
          .toList();
      expect(
        labels,
        contains('${l10n.delDetailNotary}. Atty. Reyes'),
        reason:
            'a label and value read separately are two unrelated fragments, on a screen '
            'someone may be reading aloud to another person',
      );
    });

    test('an unknown register field is omitted, never dashed', () {
      const NotarialRegisterEntry partial = NotarialRegisterEntry(
        documentNumber: '142',
        bookNumber: 'IV',
      );
      expect(partial.isEmpty, isFalse);
      expect(partial.toJson().keys, <String>['documentNumber', 'bookNumber']);
    });

    testWidgets('an empty register draws no heading at all', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        documentView(doc: document(register: const NotarialRegisterEntry())),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotarizedDocumentScreen)),
      );
      expect(find.text(l10n.delRegisterHeading), findsNothing);
    });

    testWidgets('a document with no code offers no verification affordance', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(documentView(doc: document(code: null)));
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotarizedDocumentScreen)),
      );
      // A disabled "Check it now" would be a promise the app cannot keep.
      expect(find.text(l10n.delVerificationHeading), findsNothing);
      expect(find.text(l10n.delCheckNow), findsNothing);
    });

    test('a blank code is not a code', () {
      expect(document(code: '   ').isVerifiable, isFalse);
      expect(document(code: null).isVerifiable, isFalse);
      expect(document().isVerifiable, isTrue);
    });

    testWidgets('copying confirms itself (SF-25)', (WidgetTester tester) async {
      int copied = 0;
      await tester.pumpWidget(documentView(onCopy: () => copied++));
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotarizedDocumentScreen)),
      );
      expect(find.text(l10n.delCopiedConfirmation), findsNothing);

      // Scrolled to first: the verification block sits below the fold on the smallest
      // supported screen, which is exactly where this control has to remain reachable.
      await tester.ensureVisible(find.text(l10n.delCopyReference));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.delCopyReference));
      await tester.pump();
      expect(copied, 1);

      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpWidget(documentView(justCopied: true));
      expect(find.text(l10n.delCopiedConfirmation), findsOneWidget);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // The verification mapping — the heart of FR-DEL-04.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('DEL1-T03 — FR-DEL-04: "could not check" is never "not valid"', () {
    test('every server status the backend can emit is mapped explicitly', () {
      // Transcribed from `doconchain-adapter.service.ts`, not guessed.
      expect(
        VerificationOutcome.fromStatus('verified'),
        VerificationOutcome.verified,
      );
      for (final String negative in <String>[
        'not_found',
        'not_verified',
        'failed',
      ]) {
        expect(
          VerificationOutcome.fromStatus(negative),
          VerificationOutcome.notVerified,
          reason: '$negative is the registry taking a negative view',
        );
      }
      for (final String ours in <String>[
        'unavailable',
        'invalid_request',
        // Our DocOnChain credentials — never the user's document.
        'unauthorized',
      ]) {
        expect(
          VerificationOutcome.fromStatus(ours),
          VerificationOutcome.couldNotCheck,
          reason: '$ours is our problem, not a verdict on the document',
        );
      }
    });

    test('an unrecognised status is "could not check", never "not verified"', () {
      for (final String? unknown in <String?>[
        null,
        '',
        'something_new',
        'VERIFIED_WITH_CAVEATS',
      ]) {
        expect(
          VerificationOutcome.fromStatus(unknown),
          isNot(VerificationOutcome.notVerified),
          reason:
              'a vocabulary gap in the client must never be reported as "your document '
              'is not real"',
        );
      }
      // Case is not significant — the server is not required to shout or whisper.
      expect(
        VerificationOutcome.fromStatus('VERIFIED'),
        VerificationOutcome.verified,
      );
      expect(
        VerificationOutcome.fromStatus(' verified '),
        VerificationOutcome.verified,
      );
    });

    test('a negative answer reads verificationStatus, never isValid false', () {
      // The backend returns `isValid: false` for BOTH "not authentic" and "we could not
      // reach DocOnChain". Reading it would tell a user with a perfectly good deed that it
      // failed verification because a third party was down (WN-054).
      final VerificationResult unreachable =
          VerificationResult.fromJson(<String, Object?>{
            'isValid': false,
            'verificationStatus': 'unavailable',
            'documentCode': 'QL-4F2A-9C31',
          });
      expect(unreachable.outcome, VerificationOutcome.couldNotCheck);
      expect(unreachable.isVerified, isFalse);

      final VerificationResult genuinelyBad = VerificationResult.fromJson(
        <String, Object?>{'isValid': false, 'verificationStatus': 'not_found'},
      );
      expect(genuinelyBad.outcome, VerificationOutcome.notVerified);
    });

    test('isValid true is verified, whatever word DocOnChain used', () {
      // stg-qlegal, 2026-11-02, code DCAY6L1UHIDNK9 from a session sealed that evening:
      // the server confirmed the document and the phone said "We couldn't check just
      // now", because `verificationStatus` is DocOnChain's own word and it was SUCCEED.
      // The server sets `isValid: true` only when DocOnChain confirmed the document
      // (`verify.service.ts`), so true is never ambiguous; only false is.
      final VerificationResult confirmed =
          VerificationResult.fromJson(<String, Object?>{
            'isValid': true,
            'verificationStatus': 'SUCCEED',
            'documentCode': 'DCAY6L1UHIDNK9',
            'title': 'document(4)',
            'enpName': null,
          });
      expect(confirmed.outcome, VerificationOutcome.verified);
      expect(confirmed.documentCode, 'DCAY6L1UHIDNK9');
    });

    testWidgets('a verdict with no notary or date never reads the field labels', (
      WidgetTester tester,
    ) async {
      // The same 11/2 answer carried `enpName: null, executedAt: null`, and the card read
      // "notarized by Notarized by on Date notarized".
      late AppL10n l10n;
      await tester.pumpWidget(
        MaterialApp(
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Builder(
            builder: (BuildContext context) {
              l10n = context.l10n;
              return const SizedBox();
            },
          ),
        ),
      );
      const VerificationResult bare = VerificationResult(
        outcome: VerificationOutcome.verified,
      );
      expect(bare.bodyOf(l10n), l10n.delVerifiedBodyPlain);
      expect(bare.bodyOf(l10n), isNot(contains(l10n.delDetailNotary)));

      final VerificationResult full = VerificationResult(
        outcome: VerificationOutcome.verified,
        notaryName: 'Atty. Reyes',
        executedAt: DateTime(2026, 11, 2),
      );
      expect(full.bodyOf(l10n), contains('Atty. Reyes'));
    });

    test('nullable fields are read as absent, never as the word "null"', () {
      final VerificationResult result =
          VerificationResult.fromJson(<String, Object?>{
            'verificationStatus': 'verified',
            'enpName': null,
            'title': '   ',
            'executedAt': 'not-a-date',
          });
      expect(result.notaryName, isNull);
      expect(result.title, isNull, reason: 'whitespace is not a title');
      expect(result.executedAt, isNull);
    });

    test('the shipped verifier never returns a negative verdict', () async {
      const DocumentVerifier verifier = UnavailableDocumentVerifier();
      final VerificationResult result = await verifier.verifyByCode('x');
      expect(result.outcome, VerificationOutcome.couldNotCheck);
    });

    test(
      'the real verifier targets the anonymous route, so R-01 does not block it',
      () {
        // `POST /verify/document` carries `@AllowAnonymous()` and `security: []`, unlike the
        // rest of the API. This is the second genuinely reachable route in the app.
        expect(HttpDocumentVerifier.endpoint, endsWith('/verify/document'));
        expect(HttpDocumentVerifier.endpoint, startsWith('http'));
      },
    );

    testWidgets(
      'each of the three verdicts renders its own words and icon (SF-07)',
      (WidgetTester tester) async {
        for (final VerificationOutcome outcome in VerificationOutcome.values) {
          await tester.pumpWidget(const SizedBox.shrink());
          await tester.pumpWidget(
            documentView(
              verification: VerificationResult(
                outcome: outcome,
                notaryName: 'Atty. Reyes',
                executedAt: notarizedAt,
              ),
            ),
          );
          final AppL10n l10n = AppL10n.of(
            tester.element(find.byType(NotarizedDocumentScreen)),
          );
          expect(
            find.text(outcome.titleOf(l10n)),
            findsOneWidget,
            reason: '$outcome must state itself in words',
          );
        }
      },
    );

    testWidgets('the unchecked verdict says the document is not implicated', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        documentView(
          verification: const VerificationResult(
            outcome: VerificationOutcome.couldNotCheck,
          ),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotarizedDocumentScreen)),
      );
      expect(find.text(l10n.delUncheckedBody), findsOneWidget);
      expect(
        l10n.delUncheckedBody.toLowerCase(),
        contains("doesn't mean anything is wrong"),
        reason:
            'the conclusion a worried user would otherwise draw has to be denied out loud',
      );
    });

    testWidgets(
      'checking is unavailable offline, with the reason on the control',
      (WidgetTester tester) async {
        await tester.pumpWidget(documentView(isOffline: true));
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(NotarizedDocumentScreen)),
        );
        expect(find.text(l10n.delOfflineNotice), findsWidgets);

        int checked = 0;
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pumpWidget(
          documentView(isOffline: true, onCheck: () => checked++),
        );
        await tester.ensureVisible(find.text(l10n.delCheckNow));
        await tester.pumpAndSettle();
        await tester.tap(find.text(l10n.delCheckNow), warnIfMissed: false);
        await tester.pump();
        expect(
          checked,
          0,
          reason: 'a control that spins and fails is worse than a reason',
        );
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — download and share (FR-DEL-03).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('DEL1-T04 — FR-DEL-03: download and share', () {
    test('the downloader refuses rather than writing a placeholder', () async {
      const NotarizedDocumentDownloader downloader =
          UnavailableNotarizedDocumentDownloader();
      await expectLater(
        downloader.download(document()),
        throwsA(isA<Object>()),
        reason:
            'a zero-byte "notarized document" is the one a user would take to a bank',
      );
    });

    test(
      'the share sheet reports that it did not open, and never that it did',
      () async {
        const ShareSheet sheet = UnavailableShareSheet();
        expect(await sheet.shareFile('/tmp/x.pdf', title: 't'), isFalse);
        expect(await sheet.shareText('code'), isFalse);
      },
    );

    testWidgets(
      'when download is unavailable the screen names the route that remains',
      (WidgetTester tester) async {
        await tester.pumpWidget(documentView());
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(NotarizedDocumentScreen)),
        );
        expect(find.text(l10n.delDownloadUnavailableTitle), findsWidgets);
        expect(find.text(l10n.delDownloadUnavailableBody), findsOneWidget);
        // SF-26 — the alternative is named, not implied.
        expect(
          l10n.delDownloadUnavailableBody.toLowerCase(),
          contains('email'),
        );
        // …and the code, which does work, stays reachable.
        expect(find.text(l10n.delCopyReference), findsOneWidget);
      },
    );

    testWidgets(
      'with download working but sharing not, the share notice is the one shown',
      (WidgetTester tester) async {
        await tester.pumpWidget(documentView(downloadAvailable: true));
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(NotarizedDocumentScreen)),
        );
        expect(find.text(l10n.delShareUnavailableBody), findsOneWidget);
        expect(find.text(l10n.delDownloadUnavailableBody), findsNothing);
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 4 — SEC-05 storage, retention, purge, and offline reading (FR-DEL-05, NFR-OFF-04).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('DEL1-T05 — FR-DEL-05 / NFR-OFF-04: the saved copy', () {
    test(
      'the drawer is its own namespace, never AUTH-1 keys (D-02, SEC-02)',
      () {
        expect(DeliveryStore.documentsKey, startsWith('delivery_'));
        expect(DeliveryStore.documentsKey, isNot(startsWith('auth_')));
      },
    );

    test('documents round-trip, register entry included', () async {
      final DeliveryStore store = DeliveryStore(InMemorySecureStore());
      await store.save(<NotarizedDocument>[document()]);
      final List<NotarizedDocument> read = await store.read();
      expect(read, hasLength(1));
      expect(read.single.title, 'Deed of Sale');
      expect(read.single.register.bookNumber, 'IV');
      expect(read.single.verificationCode, 'QL-4F2A-9C31');
      expect(read.single.notarizedAt, notarizedAt);
    });

    test('a corrupt blob reads as empty rather than throwing', () async {
      final InMemorySecureStore vault = InMemorySecureStore();
      await vault.write(DeliveryStore.documentsKey, 'not json');
      expect(await DeliveryStore(vault).read(), isEmpty);
    });

    test(
      'retention is undecided, so nothing expires on a schedule nobody approved',
      () async {
        final DeliveryStore store = DeliveryStore(InMemorySecureStore());
        expect(store.retention.isDecided, isFalse);
        await store.save(<NotarizedDocument>[
          document(
            localPath: '/nowhere/x.pdf',
            downloadedAt: DateTime.utc(2020, 1, 1),
          ),
        ]);
        // Six years old and still here — Annex E open item #14 has not set a limit, and
        // inventing one would be the Developer writing the Client's privacy policy.
        expect(await store.read(), hasLength(1));
        expect(await store.purgeExpired(), 0);
      },
    );

    test('with a limit set, an aged document and its file both go', () async {
      final Directory dir = await Directory.systemTemp.createTemp('del1');
      addTearDown(() => dir.delete(recursive: true));
      final File file = File('${dir.path}/sealed.pdf')
        ..writeAsStringSync('sealed');

      final DeliveryStore store = DeliveryStore(
        InMemorySecureStore(),
        retention: RetentionPolicy.of(const Duration(days: 30)),
      );
      await store.save(<NotarizedDocument>[
        document(localPath: file.path, downloadedAt: DateTime.utc(2026, 1, 1)),
      ]);

      final int removed = await store.purgeExpired(
        now: DateTime.utc(2026, 8, 26),
      );
      expect(removed, 1);
      expect(
        file.existsSync(),
        isFalse,
        reason:
            'a purge that clears the index and leaves the PDF is a purge in name only',
      );
      expect(await store.read(), isEmpty);
    });

    test(
      'a never-downloaded document does not expire — it holds no file and no clock',
      () async {
        final DeliveryStore store = DeliveryStore(
          InMemorySecureStore(),
          retention: RetentionPolicy.of(const Duration(days: 1)),
        );
        await store.save(<NotarizedDocument>[document()]);
        expect(
          await store.read(now: DateTime.utc(2030)),
          hasLength(1),
          reason:
              'expiring metadata the server can re-send would silently empty the list',
        );
      },
    );

    test('expiry applies on read, not only on write', () async {
      final DeliveryStore store = DeliveryStore(
        InMemorySecureStore(),
        retention: RetentionPolicy.of(const Duration(days: 7)),
      );
      await store.save(<NotarizedDocument>[
        document(
          localPath: '/nowhere/x.pdf',
          downloadedAt: DateTime.utc(2026, 1, 1),
        ),
      ]);
      expect(
        await store.read(now: DateTime.utc(2026, 8, 26)),
        isEmpty,
        reason:
            'a document that aged out while the app was closed must not be served',
      );
    });

    test(
      'sign-out deletes the files as well as the records (FR-AU-05, SEC-05)',
      () async {
        final Directory dir = await Directory.systemTemp.createTemp(
          'del1-purge',
        );
        addTearDown(() => dir.delete(recursive: true));
        final File file = File('${dir.path}/sealed.pdf')
          ..writeAsStringSync('x');

        final InMemorySecureStore vault = InMemorySecureStore();
        final DeliveryStore store = DeliveryStore(vault);
        await store.save(<NotarizedDocument>[
          document(
            localPath: file.path,
            downloadedAt: DateTime.utc(2026, 8, 26),
          ),
        ]);

        await store.clear();

        expect(file.existsSync(), isFalse);
        expect(
          vault.values.keys.where(
            (String k) => k.startsWith(DeliveryStore.prefix),
          ),
          isEmpty,
        );
      },
    );

    test(
      'a missing file does not stop the purge reaching the others',
      () async {
        final Directory dir = await Directory.systemTemp.createTemp(
          'del1-partial',
        );
        addTearDown(() => dir.delete(recursive: true));
        final File present = File('${dir.path}/b.pdf')..writeAsStringSync('x');

        final DeliveryStore store = DeliveryStore(InMemorySecureStore());
        await store.save(<NotarizedDocument>[
          NotarizedDocument(
            id: 'a',
            title: 'Gone',
            localPath: '${dir.path}/missing.pdf',
            downloadedAt: DateTime.utc(2026, 8, 26),
          ),
          NotarizedDocument(
            id: 'b',
            title: 'Here',
            localPath: present.path,
            downloadedAt: DateTime.utc(2026, 8, 26),
          ),
        ]);

        await store.clear();
        expect(present.existsSync(), isFalse);
      },
    );

    testWidgets(
      'a saved copy says so, so the user knows it opens without signal',
      (WidgetTester tester) async {
        final DateTime saved = DateTime.utc(2026, 8, 26, 2, 30);
        await tester.pumpWidget(
          documentView(
            doc: document(localPath: '/x/y.pdf', downloadedAt: saved),
          ),
        );
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(NotarizedDocumentScreen)),
        );
        expect(
          find.text(l10n.delDownloadedAt(PhFormats.dateTime(saved))),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      'offline, the document still reads and the notice says what does not',
      (WidgetTester tester) async {
        await tester.pumpWidget(documentView(isOffline: true));
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(NotarizedDocumentScreen)),
        );
        // NFR-OFF-04 — the whole record is still on screen.
        expect(find.text('Atty. Reyes'), findsOneWidget);
        expect(find.text('ACT-2026-0142'), findsOneWidget);
        expect(find.text('QL-4F2A-9C31'), findsOneWidget);
        expect(find.text(l10n.delRegisterHeading), findsOneWidget);
        // …and only the check is called out as unavailable.
        expect(find.text(l10n.delOfflineNotice), findsWidgets);
      },
    );

    test('the document password is never part of the delivery model', () {
      // The server holds `documentPassword` — it opens the sealed PDF itself. It is not
      // the verification code and must never reach a shareable surface, so the model has
      // no field that could carry it.
      final Map<String, Object?> json = document().toJson();
      expect(json.keys, isNot(contains('documentPassword')));
      expect(json.keys, isNot(contains('password')));
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // SGN-1's branch of this shared surface — named, not guessed at.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('DEL1-T06 — the signing branch is named, not invented (FR-SGN-01)', () {
    testWidgets('the notice states the dependency without drawing a signing view', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(documentView(showSigningNotice: true));
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotarizedDocumentScreen)),
      );
      expect(find.text(l10n.delSignedPending), findsOneWidget);
      expect(find.text(l10n.delSignedPendingBody), findsOneWidget);
      // It promises nothing about what a signed document will show, because Annex E open
      // item #24 has not chosen the service (FR-SGN-01 forbids assuming either answer).
      expect(l10n.delSignedPendingBody.toLowerCase(), contains('will depend'));
    });

    testWidgets('and it is absent by default', (WidgetTester tester) async {
      await tester.pumpWidget(documentView());
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotarizedDocumentScreen)),
      );
      expect(find.text(l10n.delSignedPending), findsNothing);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  group('DEL1-T07 — layout: SF-03, DES-20, NFR-LOC-01', () {
    testWidgets(
      '390x844 completion hierarchy keeps delivery controls reachable',
      (WidgetTester tester) async {
        await tester.binding.setSurfaceSize(const Size(390, 844));
        addTearDown(() => tester.binding.setSurfaceSize(null));
        await tester.pumpWidget(
          wrap(
            CompletionScreen(
              onViewDocument: () {},
              onDownload: () {},
              onShare: () {},
              onBackToHome: () {},
            ),
          ),
        );
        await tester.pump();

        final Finder root = find.byKey(const Key('completion-root'));
        final Finder card = find.byKey(const Key('completion-card'));
        final Finder primary = find.byKey(
          const Key('completion-primary-action'),
        );
        final Finder controls = find.byKey(
          const Key('completion-delivery-controls'),
        );
        expect(tester.getSize(root), const Size(390, 844));
        expect(
          tester.getRect(card).bottom,
          lessThanOrEqualTo(tester.getRect(primary).top),
        );
        expect(controls, findsOneWidget);
        await tester.ensureVisible(find.text('Download'));
        await tester.pumpAndSettle();
        expect(find.text('Download').hitTestable(), findsOneWidget);
        expect(
          tester.getRect(primary).bottom,
          lessThanOrEqualTo(tester.getRect(controls).top),
        );
        await tester.ensureVisible(find.text('Share'));
        await tester.pumpAndSettle();
        expect(find.text('Share').hitTestable(), findsOneWidget);
      },
    );

    testWidgets('document delivery controls remain reachable at 310%', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(
        MediaQuery(
          data: const MediaQueryData(
            size: Size(390, 844),
            textScaler: TextScaler.linear(3.1),
          ),
          child: documentView(),
        ),
      );
      await tester.pump();

      final Finder controls = find.byKey(
        const Key('document-delivery-controls'),
      );
      expect(controls, findsOneWidget);
      await tester.ensureVisible(find.text('Download'));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.text('Download').hitTestable(), findsOneWidget);
      await tester.ensureVisible(find.text('Share'));
      await tester.pumpAndSettle();
      expect(find.text('Share').hitTestable(), findsOneWidget);
      expect(tester.getSize(controls).width, 390 - AppLayout.pageGutter * 2);
    });

    testWidgets(
      'verification continuation is intentional and every action remains tappable',
      (WidgetTester tester) async {
        for (final ({Size size, double scale}) variant
            in <({Size size, double scale})>[
              (size: const Size(390, 844), scale: 1),
              (size: const Size(375, 667), scale: 1),
              (size: const Size(375, 667), scale: 1.5),
              (size: const Size(375, 667), scale: 2),
              (size: const Size(375, 667), scale: 3.1),
            ]) {
          int copied = 0;
          int checked = 0;
          int downloaded = 0;
          int shared = 0;
          await tester.pumpWidget(const SizedBox.shrink());
          await tester.pump();
          await tester.binding.setSurfaceSize(variant.size);
          await tester.pumpWidget(
            MediaQuery(
              data: MediaQueryData(
                size: variant.size,
                textScaler: TextScaler.linear(variant.scale),
              ),
              child: documentView(
                downloadAvailable: true,
                shareAvailable: true,
                onCopy: () => copied++,
                onCheck: () => checked++,
                onDownload: () => downloaded++,
                onShare: () => shared++,
              ),
            ),
          );
          await tester.pump();

          final Finder cue = find.byKey(
            const Key('document-verification-continuation'),
          );
          final Finder verification = find.byKey(
            const Key('document-verification-section'),
          );
          expect(cue, findsOneWidget, reason: '$variant');
          expect(
            tester.getRect(verification).top,
            greaterThanOrEqualTo(tester.getRect(cue).bottom),
            reason: '$variant',
          );
          if (variant.size == const Size(390, 844) && variant.scale == 1) {
            expect(tester.getRect(cue).bottom, lessThanOrEqualTo(844));
            expect(tester.getRect(verification).top, greaterThanOrEqualTo(844));
          }

          for (final ({Key key, VoidCallback verify}) target
              in <({Key key, VoidCallback verify})>[
                (
                  key: const Key('document-copy-action'),
                  verify: () => expect(copied, 1, reason: '$variant'),
                ),
                (
                  key: const Key('document-check-action'),
                  verify: () => expect(checked, 1, reason: '$variant'),
                ),
                (
                  key: const Key('document-download-action'),
                  verify: () => expect(downloaded, 1, reason: '$variant'),
                ),
                (
                  key: const Key('document-share-action'),
                  verify: () => expect(shared, 1, reason: '$variant'),
                ),
              ]) {
            final Finder keyed = find.byKey(target.key);
            expect(keyed, findsOneWidget, reason: '${target.key}');
            await tester.ensureVisible(keyed);
            await tester.pumpAndSettle();
            expect(
              keyed.hitTestable(),
              findsOneWidget,
              reason: '${target.key}',
            );
            await tester.tap(keyed);
            await tester.pump();
            target.verify();
          }
        }
        await tester.binding.setSurfaceSize(null);
      },
    );

    testWidgets(
      'the completion screen survives 100/150/200% and the guard rail',
      (WidgetTester tester) async {
        await SnapshotHarness.verify(
          tester,
          name: 'del-1/completed',
          surfaceSize: const Size(390, 844),
          chrome: PumpChrome.page,
          builder: (BuildContext context) => CompletionScreen(
            onViewDocument: () {},
            onDownload: () {},
            onShare: () {},
            onBackToHome: () {},
            isDownloadAvailable: false,
            isShareAvailable: false,
          ),
        );
        await expectTask5EvidenceFrames(
          tester,
          task5ScaleFrames('del-1/completed'),
        );
      },
    );

    testWidgets('the document view survives 100/150/200% and the guard rail', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'del-1/notarized-document',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => NotarizedDocumentScreen(
          document: document(),
          verification: VerificationResult(
            outcome: VerificationOutcome.verified,
            notaryName: 'Atty. Reyes',
            executedAt: notarizedAt,
          ),
          isDownloadAvailable: false,
          isShareAvailable: false,
          onCopyCode: () {},
          onCheckNow: () {},
          onDownload: () {},
          onShare: () {},
          onBack: () {},
        ),
      );
      await expectTask5EvidenceFrames(
        tester,
        task5ScaleFrames('del-1/notarized-document'),
      );
      await SnapshotHarness.verify(
        tester,
        name: 'del-1/notarized-document-round3',
        surfaceSize: const Size(390, 844),
        scales: const <double>[3.1],
        checkGuardRail: false,
        chrome: PumpChrome.page,
        builder: (BuildContext context) => NotarizedDocumentScreen(
          document: document(),
          verification: VerificationResult(
            outcome: VerificationOutcome.verified,
            notaryName: 'Atty. Reyes',
            executedAt: notarizedAt,
          ),
          isDownloadAvailable: false,
          isShareAvailable: false,
          onCopyCode: () {},
          onCheckNow: () {},
          onDownload: () {},
          onShare: () {},
          onBack: () {},
        ),
      );
      await expectTask5EvidenceFrames(tester, const <String>[
        'del-1/notarized-document-round3@310',
      ]);
    });

    testWidgets('the document view survives pseudo-localisation', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'del-1/notarized-document',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => NotarizedDocumentScreen(
          document: document(),
          isOffline: true,
          showSigningNotice: true,
          isDownloadAvailable: false,
          isShareAvailable: false,
          onCopyCode: () {},
          onCheckNow: () {},
          onDownload: () {},
          onShare: () {},
          onBack: () {},
        ),
      );
      await expectTask5EvidenceFrames(
        tester,
        task5ScaleFrames('del-1/notarized-document-pseudo'),
      );
    });

    testWidgets('delivery loading, error, and empty states remain usable', (
      WidgetTester tester,
    ) async {
      final Map<
        String,
        ({NotarizedDocument doc, VerificationResult? result, bool checking})
      >
      states =
          <
            String,
            ({NotarizedDocument doc, VerificationResult? result, bool checking})
          >{
            'checking': (doc: document(), result: null, checking: true),
            'not-verified': (
              doc: document(),
              result: const VerificationResult(
                outcome: VerificationOutcome.notVerified,
              ),
              checking: false,
            ),
            'without-verification-code': (
              doc: document(code: null),
              result: null,
              checking: false,
            ),
          };

      for (final MapEntry<
            String,
            ({NotarizedDocument doc, VerificationResult? result, bool checking})
          >
          entry
          in states.entries) {
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pump();
        await SnapshotHarness.verify(
          tester,
          name: 'del-1/notarized-document-${entry.key}',
          surfaceSize: const Size(390, 844),
          chrome: PumpChrome.page,
          builder: (BuildContext context) => NotarizedDocumentScreen(
            document: entry.value.doc,
            verification: entry.value.result,
            isChecking: entry.value.checking,
            isDownloadAvailable: false,
            isShareAvailable: false,
            onCopyCode: () {},
            onCheckNow: () {},
            onDownload: () {},
            onShare: () {},
            onBack: () {},
          ),
        );
        await expectTask5EvidenceFrames(
          tester,
          task5ScaleFrames('del-1/notarized-document-${entry.key}'),
        );
      }
    });

    testWidgets('delivery state evidence shows its meaningful content', (
      WidgetTester tester,
    ) async {
      final String? fontFamily = await ensureEvidenceFonts(tester);
      final List<
        ({
          String name,
          VerificationResult? result,
          bool checking,
          String target,
        })
      >
      states =
          <
            ({
              String name,
              VerificationResult? result,
              bool checking,
              String target,
            })
          >[
            (
              name: 'checking',
              result: null,
              checking: true,
              target: 'Checking this code against the registry…',
            ),
            (
              name: 'not-verified',
              result: const VerificationResult(
                outcome: VerificationOutcome.notVerified,
              ),
              checking: false,
              target: 'This does not match the registry',
            ),
          ];

      for (final state in states) {
        final Key captureKey = Key('delivery-${state.name}-evidence');
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pump();
        await pumpComponent(
          tester,
          RepaintBoundary(
            key: captureKey,
            child: NotarizedDocumentScreen(
              document: document(),
              verification: state.result,
              isChecking: state.checking,
              isDownloadAvailable: false,
              isShareAvailable: false,
              onCopyCode: () {},
              onCheckNow: () {},
              onDownload: () {},
              onShare: () {},
              onBack: () {},
            ),
          ),
          chrome: PumpChrome.page,
          surfaceSize: const Size(390, 844),
          theme: AppTheme.light(fontFamily: fontFamily),
        );
        final Finder target = find.text(state.target).first;
        await tester.ensureVisible(target);
        await tester.pump(AppMotion.slow);
        expect(target.hitTestable(), findsOneWidget);
        await captureEvidence(
          tester,
          captureKey,
          'del-1/notarized-document-${state.name}@100-scrolled',
        );
        await expectTask5EvidenceFrames(tester, <String>[
          'del-1/notarized-document-${state.name}@100-scrolled',
        ]);
      }
    });
  });
}
