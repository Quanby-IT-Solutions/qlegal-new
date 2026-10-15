import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Every button's action hands its `Future` to the guard.
///
/// **The rule.** `QButton`, `QCard` and `QScreenHeader` run their action through
/// `QSingleTap`, which refuses a second activation while the first is still running — but
/// only while it has a `Future` to wait on. `unawaited(x)` answers **void**, so
/// `onPressed: () => unawaited(controller.doThing())` silently removes the guard from a
/// control that still looks guarded. Returning the future instead — `() =>
/// controller.doThing()` — is the whole fix; the field can stay a `VoidCallback`, because
/// the erasure is static and the closure still answers a `Future` at run time.
///
/// **Why this is a source test.** A widget test supplies its own action, so it passes
/// whether or not the route supplies a `Future` — which is exactly how the signing screen
/// shipped with five unguarded callbacks while its tests were green. Only the wiring can
/// be read for this, and only here.
void main() {
  String read(String path) => File(path).readAsStringSync();

  /// Callbacks a **person taps**, per file. Everything here must return its future.
  const Map<String, List<String>> tapped = <String, List<String>>{
    'lib/features/session/presentation/ien_sign/ien_sign_route.dart': <String>[
      'onCheckSigned',
      'onConfirmSigned',
      'onBookRetry',
      'onBookSign',
      'onOpenSealed',
    ],
    'lib/features/session/presentation/screens/notarial_session_route.dart':
        <String>['onConfirm', 'onSign', 'onClose'],
    'lib/features/session/presentation/screens/session_lobby_route.dart':
        <String>[
          'onRecheck',
          'onJoinAudioOnly',
          'onViewDocument',
          'onDownload',
          'onShare',
        ],
    'lib/features/home/presentation/screens/home_route.dart': <String>[
      'onSignPending',
      'onConfirmEmail',
      'onStartRequest',
      'onSeeAllDocuments',
      'onOpenDocument',
      'onOpenMessages',
    ],
    'lib/features/documents/presentation/screens/document_list_route.dart':
        <String>['onSignPending'],
    'lib/features/delivery/presentation/screens/certified_copy_route.dart':
        <String>['onSubmit', 'onCheck', 'onRefresh'],
    'lib/features/request/presentation/screens/offers_route.dart': <String>[
      'onChoose',
    ],
    'lib/features/request/presentation/screens/request_wizard_route.dart':
        <String>['onCheckPayment'],
    'lib/features/settings/presentation/screens/settings_route.dart': <String>[
      'onCheckIdentityAgain',
    ],
    'lib/features/liveness/presentation/widgets/daily_liveness_tile.dart':
        <String>['onStart'],
    'lib/features/help/presentation/screens/messages_route.dart': <String>[
      'onRetryPending',
      'onRetryOlder',
      'onRetrySupport',
      'onPick',
      'onOpen',
      'onOpenAttachment',
    ],
  };

  for (final MapEntry<String, List<String>> entry in tapped.entries) {
    test('${entry.key.split('/').last} returns its futures', () {
      final String source = read(entry.key);
      for (final String callback in entry.value) {
        // The callback name through to the `unawaited(` that would swallow it, across at
        // most one wrap — enough to catch every shape these files are written in without
        // depending on where the formatter broke the line.
        final RegExp swallowed = RegExp(
          '$callback:\\s*(\\([^)]*\\))?\\s*=>\\s*\\n?\\s*unawaited\\(',
        );
        expect(
          swallowed.hasMatch(source),
          isFalse,
          reason:
              '$callback is tapped by a person: `unawaited` answers void, so QSingleTap '
              'has nothing to hold the control with and every tap runs the action again',
        );
      }
    });
  }

  /// The exceptions, asserted so the rule above reads as a decision rather than a ban —
  /// and so nobody "finishes the sweep" by removing one of these.
  group('what stays unawaited, and why', () {
    test('an OS picker handoff, which can never answer (WN-291)', () {
      // `QSingleTap` releases on the action's future. A picker that never returns would
      // hold the control for the rest of the screen's life, which is the reported bug
      // rather than a fix for it. These screens guard themselves with a releasable flag.
      expect(
        read(
          'lib/features/help/presentation/screens/messages_route.dart',
        ).contains('onAttach: () => unawaited(_attach('),
        isTrue,
      );
      expect(
        read(
          'lib/features/payment/presentation/screens/external_payment_route.dart',
        ).contains('onPickFromLibrary: () => unawaited(_pickFromLibrary())'),
        isTrue,
      );
    });

    test('a switch, which must stay flippable', () {
      // Refusing the second activation would leave someone who turned MFA on unable to
      // turn it off until the write returned.
      expect(
        read(
          'lib/features/settings/presentation/widgets/mfa_preference_tile.dart',
        ).contains('onChanged: (bool next) => unawaited(_set('),
        isTrue,
      );
    });

    test('a callback no finger is behind', () {
      // The signing provider reporting an outcome, and a list reaching its top: there is
      // no control being held open, so there is nothing to hand a future to.
      expect(
        read(
          'lib/features/session/presentation/ien_sign/ien_sign_route.dart',
        ).contains('unawaited(controller.signingOutcome('),
        isTrue,
      );
      expect(
        read(
          'lib/features/help/presentation/screens/messages_route.dart',
        ).contains('onReachTop: () => unawaited(_loadOlder())'),
        isTrue,
      );
    });
  });

  /// The other way a control loses its guard: a **block body that drops the future**.
  ///
  /// `onOpen: (doc) { context.push(...); }` is not caught by the rule above — there is no
  /// `unawaited` in sight — but a void block body answers nothing, so `QSingleTap` has
  /// nothing to wait on just the same. That is how My requests shipped: three taps on a
  /// document pushed three screens ("i clicked many times the documents"). The fix is
  /// `async` plus an `await` on each branch.
  ///
  /// Scanned across `lib` rather than listed per file, because this shape is invisible to
  /// a grep for `unawaited` and nobody will remember to add their new screen here.
  group('no tapped callback drops its future in a block body', () {
    /// Callbacks a person taps. A provider callback (`onPageFinished`), a lifecycle hook
    /// or a stream listener is not one, and nothing holds a control open for those.
    bool isTapped(String name) => !const <String>{
      'onPageFinished',
      'onWebViewCreated',
      'onNavigationRequest',
      'onProgress',
      'onMessageReceived',
      'onOutcome',
      'onSigningOutcome',
      'onSigningReturn',
      'onReachTop',
      'onChanged',
      'onDraftChanged',
      'onRefresh',
    }.contains(name);

    /// Known-benign block bodies, each with the reason it is allowed to drop a future.
    const Map<String, String> allowed = <String, String>{
      // Closes the thread, then refreshes the list it returns to. Spamming Back closes an
      // already-closed thread: the second tap has nothing left to do.
      'lib/features/help/presentation/screens/messages_route.dart:onBack':
          'idempotent close',
      // A retry on the lawyer's in-person screen. Sets `_loading` in the same frame, which
      // replaces the button with a progress bar, and the action is an idempotent GET.
      'lib/features/enp/presentation/enp_ien_session_screen.dart:onPressed':
          'idempotent refetch behind a synchronous loading flag',
    };

    test('every block-bodied tap handler in lib answers a future', () {
      final List<String> offenders = <String>[];

      for (final FileSystemEntity file in Directory(
        'lib',
      ).listSync(recursive: true)) {
        if (file is! File || !file.path.endsWith('.dart')) continue;
        if (file.path.endsWith('.g.dart')) continue;
        final String source = file.readAsStringSync();

        // `onSomething: (args) {` or `onSomething: () {` — a block body, not an arrow.
        final RegExp declaration = RegExp(
          r'(on[A-Z][A-Za-z]*):\s*(\([^)]*\))?\s*(async\s*)?\{',
        );
        for (final RegExpMatch match in declaration.allMatches(source)) {
          final String name = match.group(1)!;
          if (!isTapped(name)) continue;
          if (match.group(3) != null) continue; // already async

          // Brace-match the body, so a nested closure cannot end it early.
          int depth = 1;
          int i = match.end;
          while (i < source.length && depth > 0) {
            if (source[i] == '{') {
              depth++;
            } else if (source[i] == '}') {
              depth--;
            }
            i++;
          }
          final String body = source.substring(match.end, i);
          // Only the handler itself; a 4k body is a builder, not a tap handler.
          if (body.length > 4000) continue;

          final bool dropsFuture =
              body.contains('unawaited(') ||
              RegExp(
                r'(^|\n)\s*(context|router)\.(push|pushReplacement)\(',
              ).hasMatch(body);
          if (!dropsFuture) continue;
          if (allowed.containsKey('${file.path}:$name')) continue;

          offenders.add(
            '${file.path}:${source.substring(0, match.start).split('\n').length} '
            '$name',
          );
        }
      }

      expect(
        offenders,
        isEmpty,
        reason:
            'a void block body gives QSingleTap nothing to wait on, so every tap runs '
            'the action again — make the handler `async` and await each branch, or add '
            'it to `allowed` with the reason it is safe',
      );
    });
  });

  /// Controls built from raw Flutter widgets, which the library cannot guard for them.
  ///
  /// `QButton`, `QCard` and `QScreenHeader` route their taps through `QSingleTap`; a
  /// hand-rolled `IconButton`, `TextButton` or `InkWell` does not, so it has to say so at
  /// the call site. These five do real work — post into a session record, push the
  /// scanner, open a document mid-act, re-run the device checks — and each was running
  /// once per tap.
  ///
  /// **Not fixed in `QTapTarget`**, which wraps most raw controls and would have covered
  /// them in one line: `QBackControl` goes through it too, and a user waiting on a slow
  /// fetch must always be able to leave the screen.
  group('a raw control names its own guard', () {
    const Map<String, String> guarded = <String, String>{
      'lib/features/session/presentation/widgets/session_chat_panel.dart':
          'the send button posts into a live session record',
      'lib/features/documents/presentation/screens/document_list_screen.dart':
          'the row\'s Scan pushes the scanner, and Get help opens a surface',
      'lib/features/session/presentation/widgets/session_document_queue.dart':
          'a queue row opens a document during the act',
      'lib/features/session/presentation/screens/session_lobby_screen.dart':
          'Check again re-runs the four device checks',
    };

    for (final MapEntry<String, String> entry in guarded.entries) {
      test(entry.key.split('/').last, () {
        expect(
          File(entry.key).readAsStringSync().contains('QSingleTap('),
          isTrue,
          reason:
              'this file builds a control from a raw Flutter widget: ${entry.value}. '
              'Wrap its action in QSingleTap, because nothing else will.',
        );
      });
    }
  });

  /// The third way a guard is lost: a **`void` helper that starts a navigation**.
  ///
  /// Both guards release when the action's `Future` completes, so a helper that pushes a
  /// route and returns `void` releases them the moment the screen *begins* opening rather
  /// than when it closes. `_openPreview` on the documents list did exactly that —
  /// `Navigator.push` with the result dropped — so a Waiting-for-notary row could be
  /// pressed again and again with both guards in place: "i can still press many waiting
  /// for notary".
  ///
  /// A navigating helper must answer `Future<void>`, and its callers must await it.
  group('no void helper starts a navigation', () {
    test('every function in lib that navigates answers a future', () {
      final List<String> offenders = <String>[];
      // `void _name(...) {` — a helper, not a callback.
      final RegExp declaration = RegExp(
        r'(?:^|\n)\s*(?:static\s+)?void\s+(_?[A-Za-z0-9]+)\s*\([^;{]*\)\s*\{',
      );
      // A navigation whose result is dropped on its own line.
      final RegExp navigates = RegExp(
        r'(^|\n)\s*(Navigator\.of\([^)]*\)|context|router|GoRouter\.of\(context\))'
        r'\.(push|pushReplacement|pushNamed)',
      );

      for (final FileSystemEntity file in Directory(
        'lib',
      ).listSync(recursive: true)) {
        if (file is! File || !file.path.endsWith('.dart')) continue;
        if (file.path.endsWith('.g.dart')) continue;
        final String source = file.readAsStringSync();

        for (final RegExpMatch match in declaration.allMatches(source)) {
          int depth = 1;
          int i = match.end;
          while (i < source.length && depth > 0) {
            if (source[i] == '{') {
              depth++;
            } else if (source[i] == '}') {
              depth--;
            }
            i++;
          }
          if (!navigates.hasMatch(source.substring(match.end, i))) continue;
          offenders.add(
            '${file.path}:'
            '${source.substring(0, match.start).split('\n').length + 1} '
            'void ${match.group(1)}()',
          );
        }
      }

      expect(
        offenders,
        isEmpty,
        reason:
            'a void helper that navigates releases the tap guard as soon as the screen '
            'starts opening, so the control goes live again while it is still opening — '
            'return Future<void> and await it at the call sites',
      );
    });
  });

  /// The fourth way a screen ends up ungoverned: **pushed with a raw page route**.
  ///
  /// `QTapScopeHost` is installed by `QPage.branch` and `QPage.hierarchical`, so a
  /// `GoRoute` inherits the screen gate by existing. A `MaterialPageRoute` pushed from a
  /// screen is built under the `Navigator` instead — not under the pushing screen's host —
  /// so it had no gate, and three different controls on it would all fire. The document
  /// preview, the certified-copy flow and the ENP appointment screens are all pushed that
  /// way.
  ///
  /// `QPage.imperative` is the one place that builds such a route now.
  group('an imperatively pushed screen is governed too', () {
    test('nothing in lib builds a page route by hand', () {
      final List<String> offenders = <String>[];
      final RegExp raw = RegExp(
        r'(MaterialPageRoute|CupertinoPageRoute|PageRouteBuilder)\s*(<[^>]*>)?\s*\(',
      );

      for (final FileSystemEntity file in Directory(
        'lib',
      ).listSync(recursive: true)) {
        if (file is! File || !file.path.endsWith('.dart')) continue;
        if (file.path.endsWith('.g.dart')) continue;
        // The helper is the exception, because it is the implementation.
        if (file.path.endsWith('core/navigation/page_transitions.dart')) {
          continue;
        }

        final String source = file.readAsStringSync();
        for (final RegExpMatch match in raw.allMatches(source)) {
          offenders.add(
            '${file.path}:'
            '${source.substring(0, match.start).split('\n').length} '
            '${match.group(1)}',
          );
        }
      }

      expect(
        offenders,
        isEmpty,
        reason:
            'a hand-built page route carries no screen gate, so the controls on it are '
            'guarded one at a time and nothing coordinates between them — push it with '
            'QPage.imperative instead',
      );
    });
  });
}
