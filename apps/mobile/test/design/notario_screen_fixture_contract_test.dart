import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../support/harness.dart';
import 'support/notario_screen_entry.dart';
import 'support/notario_screen_manifest.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late List<NotarioScreenEntry> screens;

  setUpAll(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    final SharedPreferences preferences = await SharedPreferences.getInstance();
    screens = NotarioScreenManifest.screens(preferences);
  });

  testWidgets(
    'tab-root evidence uses the real shell and selected destination',
    (WidgetTester tester) async {
      const List<(String, int, String)> cases = <(String, int, String)>[
        ('main-home-dashboard-final.png', 0, 'Home'),
        ('main-home-empty-final.png', 0, 'Home'),
        ('documents-list-final.png', 1, 'Requests'),
        ('documents-list-offline-final.png', 1, 'Requests'),
        // VD-26: Notifications and Help are reached from Others, which stays marked.
        ('notifications-centre-final.png', 3, 'Others'),
        ('help-centre-final.png', 3, 'Others'),
      ];

      for (final (String file, int index, String label) in cases) {
        await _pumpEntry(tester, screens, file);

        expect(find.byType(QAppShell), findsOneWidget, reason: file);
        final QClientNavBar bar = tester.widget<QClientNavBar>(find.byType(QClientNavBar));
        expect(bar.selectedIndex, index, reason: file);
        expect(bar.destinations[index].label, label, reason: file);
        expect(
          bar.destinations.map((QNavDestination item) => item.label),
          <String>['Home', 'Requests', 'QChat', 'Others'],
          reason: file,
        );
      }
    },
  );

  testWidgets('tab-root fixture follows a real navigation tap', (
    WidgetTester tester,
  ) async {
    await _pumpEntry(tester, screens, 'main-home-dashboard-final.png');

    await tester.tap(find.text('Requests').last);
    await tester.pump();
    await tester.pump(AppMotion.slow);

    expect(tester.takeException(), isNull);
    expect(tester.widget<QClientNavBar>(find.byType(QClientNavBar)).selectedIndex, 1);
    expect(find.text('Documents destination'), findsOneWidget);
  });

  testWidgets(
    'home operational states are framed inside the production shell',
    (WidgetTester tester) async {
      const List<(String, Type)> cases = <(String, Type)>[
        ('state-loading-final.png', QLoadingView),
        ('state-error-final.png', QErrorView),
        ('state-connection-required-final.png', QConnectionRequiredView),
        ('state-timeout-warning-final.png', QTimeoutWarning),
        ('state-timeout-expired-final.png', QTimeoutExpiredView),
      ];

      for (final (String file, Type stateType) in cases) {
        await _pumpEntry(tester, screens, file);

        expect(find.byType(QAppShell), findsOneWidget, reason: file);
        expect(find.byType(QClientNavBar), findsOneWidget, reason: file);
        expect(find.byType(stateType), findsOneWidget, reason: file);
        final Rect frame = tester.getRect(
          find.byKey(const Key('home-shell-state-frame')),
        );
        final Rect navigation = tester.getRect(find.byType(QClientNavBar));
        expect(frame.left, AppLayout.pageGutter, reason: file);
        expect(
          frame.top,
          greaterThanOrEqualTo(AppLayout.pageGutter),
          reason: file,
        );
        expect(frame.right, 390 - AppLayout.pageGutter, reason: file);
        expect(frame.bottom, lessThan(navigation.top), reason: file);
      }
    },
  );

  testWidgets('ID review shows a truthful captured sample composition', (
    WidgetTester tester,
  ) async {
    await _pumpEntry(tester, screens, 'onboarding-id-review-final.png');

    final Finder preview = find.byKey(const Key('sample-captured-id-preview'));
    expect(preview, findsOneWidget);
    final SemanticsNode previewSemantics = tester.getSemantics(preview);
    expect(previewSemantics.label, 'Sample captured government ID preview.');
    expect(previewSemantics.flagsCollection.isImage, isTrue);
    expect(find.text('MARIA SANTOS'), findsOneWidget);
    expect(find.text('ID No. •••• 4821'), findsOneWidget);
    expect(find.text('Retake'), findsOneWidget);
    expect(find.text('Use this photo'), findsOneWidget);
  });

  testWidgets('live-session evidence distinguishes remote and self video', (
    WidgetTester tester,
  ) async {
    await _pumpEntry(tester, screens, 'session-live-final.png');
    await tester.pumpAndSettle();

    final Finder remote = find.byKey(const Key('notary-video-fixture'));
    final Finder self = find.byKey(const Key('self-video-fixture'));
    final Finder remoteImage = find.byKey(const Key('notary-video-image'));
    final Finder selfImage = find.byKey(const Key('self-video-image'));
    expect(remote, findsOneWidget);
    expect(self, findsOneWidget);
    expect(remoteImage, findsOneWidget);
    expect(selfImage, findsOneWidget);
    expect(tester.widget(remoteImage), isA<Image>());
    expect(tester.widget(selfImage), isA<Image>());
    expect(find.text('Notary video'), findsOneWidget);
    expect(find.text('Connected'), findsOneWidget);
    expect(find.text('You'), findsOneWidget);
    final SemanticsNode remoteSemantics = tester.getSemantics(remote);
    final SemanticsNode selfSemantics = tester.getSemantics(self);
    expect(
      remoteSemantics.label,
      'Remote notary video. Atty. Maria Reyes. Connected.',
    );
    expect(remoteSemantics.flagsCollection.isImage, isTrue);
    // The room's own label since CON-DEV-15, which replaced an unlabelled self-view;
    // the fixture's label beneath it is no longer what a screen reader hears.
    expect(
      selfSemantics.label,
      'Your camera — this is how your notary will see you.',
    );
    expect(selfSemantics.flagsCollection.isImage, isTrue);
    final Rect stage = tester.getRect(
      find.byKey(const Key('session-video-region')),
    );
    final Rect remoteBounds = tester.getRect(remote);
    final Rect selfBounds = tester.getRect(self);
    expect(remoteBounds, stage);
    expect(stage.contains(selfBounds.topLeft), isTrue);
    expect(stage.contains(selfBounds.bottomRight), isTrue);
    expect(
      selfBounds.width * selfBounds.height,
      lessThan(stage.width * stage.height),
    );
    expect(tester.takeException(), isNull);
  });

  test('session portrait fixture files exist and decode', () async {
    await _expectDecodedPortrait(
      'test/design/assets/session/notary-video-sample.webp',
      const Size(900, 1200),
    );
    await _expectDecodedPortrait(
      'test/design/assets/session/self-video-sample.webp',
      const Size(360, 480),
    );
  });

  testWidgets('review-and-sign evidence includes a readable document page', (
    WidgetTester tester,
  ) async {
    await _pumpEntry(tester, screens, 'session-review-and-sign-final.png');

    expect(find.byKey(const Key('review-document-preview')), findsOneWidget);
    expect(find.text('AFFIDAVIT OF LOSS'), findsOneWidget);
    expect(find.textContaining('I, Maria Santos'), findsOneWidget);
  });

  testWidgets('final-product copy remains truthful in settings and states', (
    WidgetTester tester,
  ) async {
    await _pumpEntry(tester, screens, 'settings-appearance-final.png');
    expect(find.text('Light'), findsOneWidget);
    expect(find.text('Dark'), findsNothing);
    expect(find.text('Match my device'), findsNothing);

    await _pumpEntry(tester, screens, 'state-error-final.png');
    expect(find.text('Support reference: QL20'), findsOneWidget);
  });
}

Future<void> _expectDecodedPortrait(String path, Size expectedSize) async {
  final File file = File(path);
  expect(file.existsSync(), isTrue, reason: path);
  final ui.Codec codec = await ui.instantiateImageCodec(
    await file.readAsBytes(),
  );
  final ui.FrameInfo frame = await codec.getNextFrame();
  expect(
    Size(frame.image.width.toDouble(), frame.image.height.toDouble()),
    expectedSize,
    reason: path,
  );
  frame.image.dispose();
  codec.dispose();
}

Future<void> _pumpEntry(
  WidgetTester tester,
  List<NotarioScreenEntry> screens,
  String fileName,
) async {
  // Matched on the slug rather than the leading number: adding a screen earlier in the
  // manifest renumbers every frame after it, and these fixtures name surfaces, not
  // positions.
  final NotarioScreenEntry entry = screens.singleWhere(
    (NotarioScreenEntry item) => item.fileName.endsWith(fileName),
  );
  await pumpComponent(
    tester,
    Builder(builder: entry.builder),
    surfaceSize: const Size(390, 844),
    chrome: PumpChrome.page,
  );
}
