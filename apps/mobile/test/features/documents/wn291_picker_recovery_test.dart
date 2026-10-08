import 'dart:async';

import 'package:dio/dio.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_route.dart';
import 'package:mobile/services/api/api_client.dart';

/// `WN-291` — a pick that never answers must not take the screen with it.
///
/// **Reported from a device (MIUI):** "when i choose from files again its not working i
/// want to change the one i uploaded". Taps were reaching the window — the OS log is full
/// of ACTION_DOWN/ACTION_UP on the right activity — and the app did nothing with them.
///
/// `_busy` gates every control on this screen: the three source tiles, the camera's add-a-
/// page, the upload-limit choice. It is set when a pick starts and cleared when the pick
/// answers, and nothing else clears it. Android's picker runs in another activity, and a
/// result that never comes back — the activity recreated under memory pressure, the
/// plugin's `pendingResult` dropped, `already_active` on the next call — leaves the future
/// hanging and every control on the screen silently inert, with no message, for as long as
/// the user stays there.
void main() {
  late AnalyticsService analytics;

  setUp(() {
    analytics = AnalyticsService(
      sink: RecordingAnalyticsSink(),
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  Future<void> pump(WidgetTester tester, DocumentPicker picker) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          documentPickerProvider.overrideWithValue(picker),
          // The screen reaches the network only through the uploader, which no test here
          // lets it get as far as.
          dioProvider.overrideWithValue(Dio()),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: AddDocumentRoute(onBack: () {}, onAdded: (_) {}),
        ),
      ),
    );
    await tester.pump();
  }

  Future<void> tapFiles(WidgetTester tester) async {
    final Finder tile = find.text('Choose from files');
    await tester.ensureVisible(tile);
    await tester.pumpAndSettle();
    await tester.tap(tile);
    await tester.pump();
  }

  testWidgets('a pick that never answers leaves the screen inert', (
    WidgetTester tester,
  ) async {
    final _HangingPicker picker = _HangingPicker();
    await pump(tester, picker);

    await tapFiles(tester);
    expect(picker.asks, 1);

    // Every later tap is swallowed: this is the bug as the user met it.
    await tapFiles(tester);
    expect(picker.asks, 1);
  });

  testWidgets('coming back to the app offers the screen again', (
    WidgetTester tester,
  ) async {
    final _HangingPicker picker = _HangingPicker();
    await pump(tester, picker);

    await tapFiles(tester);
    expect(picker.asks, 1);

    // The picker is another activity: leaving and returning is what every pick looks
    // like, and a returning user whose result was lost is the case this recovers.
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump(const Duration(seconds: 3));
    await tester.pumpAndSettle();

    await tapFiles(tester);
    expect(
      picker.asks,
      2,
      reason: 'the user must be able to try again without restarting the app',
    );
  });

  testWidgets('and says so on the page, where the user is looking', (
    WidgetTester tester,
  ) async {
    await pump(tester, _HangingPicker());

    await tapFiles(tester);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump(const Duration(seconds: 3));
    await tester.pumpAndSettle();

    // **Not a snackbar.** This page is pushed over the wizard and owns no `Scaffold`, so
    // `ScaffoldMessenger` handed every message to the wizard's messenger underneath —
    // behind an opaque full-screen page, which is a tap that does nothing as far as
    // anyone on the phone can tell.
    expect(find.byKey(const Key('add-document-notice')), findsOneWidget);
    expect(
      find.textContaining('closed without giving us anything'),
      findsOneWidget,
    );
    expect(find.byType(SnackBar), findsNothing);
  });

  testWidgets('a failed picker is reported where it can be seen', (
    WidgetTester tester,
  ) async {
    final _HangingPicker picker = _HangingPicker();
    await pump(tester, picker);

    await tapFiles(tester);
    picker.answer(0, const DocumentChoiceUnavailable());
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('add-document-notice')), findsOneWidget);
    expect(find.byType(SnackBar), findsNothing);
  });

  testWidgets('and the next attempt clears it', (WidgetTester tester) async {
    final _HangingPicker picker = _HangingPicker();
    await pump(tester, picker);

    await tapFiles(tester);
    picker.answer(0, const DocumentChoiceUnavailable());
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('add-document-notice')), findsOneWidget);

    await tapFiles(tester);
    // A message about the last attempt reads as a verdict on this one.
    expect(find.byKey(const Key('add-document-notice')), findsNothing);
  });

  testWidgets('a result that arrives after the user gave up is ignored', (
    WidgetTester tester,
  ) async {
    final _HangingPicker picker = _HangingPicker();
    await pump(tester, picker);

    await tapFiles(tester);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump(const Duration(seconds: 3));
    await tester.pumpAndSettle();
    await tapFiles(tester);

    // The first pick finally answers. It belongs to a pick the screen has moved on from,
    // and taking it now would upload a file the user chose two attempts ago.
    picker.answer(0, const DocumentChoiceCancelled());
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(picker.asks, 2);
  });
}

/// A picker whose futures are completed by the test, never by itself.
class _HangingPicker implements DocumentPicker {
  final List<Completer<DocumentChoice>> _calls = <Completer<DocumentChoice>>[];

  int get asks => _calls.length;

  void answer(int index, DocumentChoice choice) =>
      _calls[index].complete(choice);

  @override
  Future<DocumentChoice> choose(DocumentSource source) {
    final Completer<DocumentChoice> call = Completer<DocumentChoice>();
    _calls.add(call);
    return call.future;
  }
}
