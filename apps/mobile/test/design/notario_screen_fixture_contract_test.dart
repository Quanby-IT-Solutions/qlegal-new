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
        ('18-main-home-dashboard-final.png', 0, 'Home'),
        ('19-main-home-empty-final.png', 0, 'Home'),
        ('20-documents-list-final.png', 1, 'Documents'),
        ('21-documents-list-offline-final.png', 1, 'Documents'),
        ('23-notifications-centre-final.png', 2, 'Notifications'),
        ('24-help-centre-final.png', 3, 'Help'),
      ];

      for (final (String file, int index, String label) in cases) {
        await _pumpEntry(tester, screens, file);

        expect(find.byType(QAppShell), findsOneWidget, reason: file);
        final QNavBar bar = tester.widget<QNavBar>(find.byType(QNavBar));
        expect(bar.selectedIndex, index, reason: file);
        expect(bar.destinations[index].label, label, reason: file);
        expect(
          bar.destinations.map((QNavDestination item) => item.label),
          <String>['Home', 'Documents', 'Notifications', 'Help'],
          reason: file,
        );
      }
    },
  );

  testWidgets('tab-root fixture follows a real navigation tap', (
    WidgetTester tester,
  ) async {
    await _pumpEntry(tester, screens, '18-main-home-dashboard-final.png');

    await tester.tap(find.text('Documents').last);
    await tester.pump();
    await tester.pump(AppMotion.slow);

    expect(tester.takeException(), isNull);
    expect(tester.widget<QNavBar>(find.byType(QNavBar)).selectedIndex, 1);
    expect(find.text('Documents destination'), findsOneWidget);
  });

  testWidgets(
    'home operational states are framed inside the production shell',
    (WidgetTester tester) async {
      const List<(String, Type)> cases = <(String, Type)>[
        ('57-state-loading-final.png', QLoadingView),
        ('58-state-error-final.png', QErrorView),
        ('59-state-connection-required-final.png', QConnectionRequiredView),
        ('60-state-timeout-warning-final.png', QTimeoutWarning),
        ('61-state-timeout-expired-final.png', QTimeoutExpiredView),
      ];

      for (final (String file, Type stateType) in cases) {
        await _pumpEntry(tester, screens, file);

        expect(find.byType(QAppShell), findsOneWidget, reason: file);
        expect(find.byType(QNavBar), findsOneWidget, reason: file);
        expect(find.byType(stateType), findsOneWidget, reason: file);
        final Rect frame = tester.getRect(
          find.byKey(const Key('home-shell-state-frame')),
        );
        final Rect navigation = tester.getRect(find.byType(QNavBar));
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
    await _pumpEntry(tester, screens, '09-onboarding-id-review-final.png');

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
    await _pumpEntry(tester, screens, '45-session-live-final.png');

    final Finder remote = find.byKey(const Key('notary-video-fixture'));
    final Finder self = find.byKey(const Key('self-video-fixture'));
    expect(remote, findsOneWidget);
    expect(self, findsOneWidget);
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
    expect(selfSemantics.label, 'Self-view video preview. You.');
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
  });

  testWidgets('review-and-sign evidence includes a readable document page', (
    WidgetTester tester,
  ) async {
    await _pumpEntry(tester, screens, '46-session-review-and-sign-final.png');

    expect(find.byKey(const Key('review-document-preview')), findsOneWidget);
    expect(find.text('AFFIDAVIT OF LOSS'), findsOneWidget);
    expect(find.textContaining('I, Maria Santos'), findsOneWidget);
  });

  testWidgets('final-product copy remains truthful in settings and states', (
    WidgetTester tester,
  ) async {
    await _pumpEntry(tester, screens, '51-settings-appearance-final.png');
    expect(find.text('Light'), findsOneWidget);
    expect(find.text('Dark'), findsNothing);
    expect(find.text('Match my device'), findsNothing);

    await _pumpEntry(tester, screens, '54-settings-privacy-final.png');
    expect(find.text('Continue'), findsOneWidget);

    await _pumpEntry(tester, screens, '58-state-error-final.png');
    expect(find.text('Support reference: QL20'), findsOneWidget);
  });
}

Future<void> _pumpEntry(
  WidgetTester tester,
  List<NotarioScreenEntry> screens,
  String fileName,
) async {
  final NotarioScreenEntry entry = screens.singleWhere(
    (NotarioScreenEntry item) => item.fileName == fileName,
  );
  await pumpComponent(
    tester,
    Builder(builder: entry.builder),
    surfaceSize: const Size(390, 844),
    chrome: PumpChrome.page,
  );
}
