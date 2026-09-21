import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/data/upload_manager.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_route.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_screen.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/onboarding/domain/camera_permission.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// QA-DOC-1 AC5 — what a user gets when the camera has been refused.
///
/// **Observed on a real iPhone with the camera switched off in Settings: tapping "Take
/// photos of paper pages" does nothing at all.** No message, no screen, no prompt.
///
/// `image_picker` does report the refusal — its iOS plugin answers
/// `camera_access_denied` for `AVAuthorizationStatusDenied` — and the route does try to
/// say so. It says so with a `SnackBar`:
///
/// ```dart
/// // add_document_route.dart:152
/// case DocumentChoiceUnavailable():
///   setState(() => _session = null);
///   _report(context.l10n.docSourceUnavailable);
/// ```
///
/// `ScaffoldMessenger` paints a snackbar into a registered `Scaffold`, and this route has
/// none: `QPage.hierarchical` wraps a pushed page in a `Builder` and a `ColoredBox`, and
/// neither `AddDocumentScreen` nor `CapturePagesScreen` is a `Scaffold`. The only one still
/// mounted belongs to the request wizard, underneath an opaque full-screen page.
///
/// So all three `_report` call sites are mute, and one of them is the whole of AC5.
void main() {
  Widget underTest({
    CameraPermissionStatus camera = CameraPermissionStatus.permanentlyDenied,
    _FakeCameraPermission? permission,
  }) => ProviderScope(
    overrides: [
      cameraPermissionProvider.overrideWithValue(
        permission ?? _FakeCameraPermission(camera),
      ),
      documentPickerProvider.overrideWithValue(
        const UnavailableDocumentPicker(),
      ),
      uploadManagerProvider.overrideWithValue(
        UploadManager(
          uploader: const UnavailableDocumentUploader(),
          connectivity: ConnectivityMonitor(probe: const _Online()),
        ),
      ),
    ],
    child: MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: AnalyticsScope(
        service: AnalyticsService(
          sink: RecordingAnalyticsSink(),
          consent: AnalyticsConsent.unknown,
          releaseTag: const ReleaseTag(
            version: '1.0.0',
            build: '1',
            environment: 'test',
          ),
        ),
        // **The request wizard, modelled.** It is a `Scaffold` and it stays mounted
        // while add-document is pushed over it, which is why the device logs no
        // assertion: the messenger does have somewhere to paint. On the phone that
        // somewhere is underneath an opaque full-screen page.
        child: Scaffold(
          body: ColoredBox(
            color: AppTheme.light().colorScheme.surface,
            child: AddDocumentRoute(onBack: () {}, onAdded: (_) {}),
          ),
        ),
      ),
    ),
  );

  group('DOC1-T09 — a refused camera leaves the user with nothing (AC5)', () {
    testWidgets('the route carries no Scaffold, so it can show no snackbar', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(underTest());
      await tester.pump();

      expect(
        find.descendant(
          of: find.byType(AddDocumentRoute),
          matching: find.byType(Scaffold),
        ),
        findsNothing,
        reason:
            'every `_report` on this route calls `ScaffoldMessenger.showSnackBar`, and '
            'the route owns no Scaffold for it to paint into — `QPage.hierarchical` '
            'wraps a pushed page in a Builder and a ColoredBox, and neither screen is a '
            'Scaffold',
      );
    });

    /// **On the phone this does not even assert.** The request wizard underneath is a
    /// `Scaffold` and stays mounted while this page is pushed over it, so the messenger
    /// has somewhere to paint — it paints behind an opaque full-screen page. Isolated
    /// here, the framework says the quiet part out loud instead.
    ///
    /// Either way the user is told nothing, and in a **release** build neither warns:
    /// `_scaffolds.isNotEmpty` is an `assert`, and asserts are compiled out.
    ///
    /// The device's own trace of the same tap: `capture_pages` viewed, then abandoned
    /// after **26 milliseconds**. A screen that appears and leaves inside two frames is
    /// the whole of the feedback.
    testWidgets('a refused camera is answered on the page, with a way out', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(underTest());
      await tester.pump();

      await tester.tap(find.text('Take photos of paper pages'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 600));

      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      // **On this page**, which is the whole point: a snackbar from here is painted into
      // the request wizard's Scaffold, underneath an opaque full-screen route.
      expect(
        find.descendant(
          of: find.byType(AddDocumentRoute),
          matching: find.text(l10n.docCameraDeniedTitle),
        ),
        findsOneWidget,
      );
      expect(find.text(l10n.docCameraOpenSettings), findsOneWidget);
      expect(
        find.text(l10n.docCameraDeniedBody),
        findsOneWidget,
        reason:
            'SF-26: the two routes that need no camera are named, so this is not a dead '
            'end while the user decides whether to change the setting',
      );
    });

    testWidgets('the settings control actually opens settings', (
      WidgetTester tester,
    ) async {
      final _FakeCameraPermission permission = _FakeCameraPermission(
        CameraPermissionStatus.permanentlyDenied,
      );
      await tester.pumpWidget(underTest(permission: permission));
      await tester.pump();

      await tester.tap(find.text('Take photos of paper pages'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 600));

      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.tap(find.text(l10n.docCameraOpenSettings));
      await tester.pump();

      expect(permission.settingsOpened, 1);
    });

    /// **Asked, not discovered.** The picker is never opened on a refused camera, so the
    /// reason is known before anything can swallow it — `PlatformDocumentPicker` collapses
    /// a denial, a managed-device restriction and a missing channel into one outcome.
    testWidgets('the picker is not opened at all when the camera is refused', (
      WidgetTester tester,
    ) async {
      final _CountingPicker picker = _CountingPicker();
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            cameraPermissionProvider.overrideWithValue(
              _FakeCameraPermission(CameraPermissionStatus.permanentlyDenied),
            ),
            documentPickerProvider.overrideWithValue(picker),
            uploadManagerProvider.overrideWithValue(
              UploadManager(
                uploader: const UnavailableDocumentUploader(),
                connectivity: ConnectivityMonitor(probe: const _Online()),
              ),
            ),
          ],
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: AnalyticsScope(
              service: AnalyticsService(
                sink: RecordingAnalyticsSink(),
                consent: AnalyticsConsent.unknown,
                releaseTag: const ReleaseTag(
                  version: '1.0.0',
                  build: '1',
                  environment: 'test',
                ),
              ),
              child: Scaffold(
                body: AddDocumentRoute(onBack: () {}, onAdded: (_) {}),
              ),
            ),
          ),
        ),
      );
      await tester.pump();

      await tester.tap(find.text('Take photos of paper pages'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 600));

      expect(picker.opened, isEmpty);
    });

    /// The gate documents now uses is the one `identity_route` has used since ONB-7.
    test('documents asks the same permission seam onboarding does', () {
      final List<String> readers = <String>[];
      for (final FileSystemEntity entity in Directory(
        'lib/features/documents',
      ).listSync(recursive: true)) {
        if (entity is! File || !entity.path.endsWith('.dart')) continue;
        if (entity.path.endsWith('.g.dart')) continue;
        if (entity.readAsStringSync().contains('cameraPermissionProvider')) {
          readers.add(entity.path);
        }
      }
      expect(
        readers,
        isNotEmpty,
        reason:
            'documents used to discover a refused camera by opening the picker and '
            'watching it fail, and then report it through a snackbar it could not show',
      );
    });

    /// The state a user actually lands on, at the sizes AC-A-01 asks for.
    testWidgets('the recovery, as a phone shows it', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'doc-1/add-document-camera-denied',
        chrome: PumpChrome.bare,
        builder: (BuildContext context) => AnalyticsScope(
          service: AnalyticsService(
            sink: RecordingAnalyticsSink(),
            consent: AnalyticsConsent.unknown,
            releaseTag: const ReleaseTag(
              version: '1.0.0',
              build: '1',
              environment: 'test',
            ),
          ),
          child: AddDocumentScreen(
            onChoose: (DocumentSource _) {},
            onBack: () {},
            constraints: const UploadConstraints.undecided(),
            isCameraDenied: true,
            onOpenSettings: () {},
          ),
        ),
      );
    });
  });
}

class _FakeCameraPermission implements CameraPermission {
  _FakeCameraPermission(this._status);

  final CameraPermissionStatus _status;
  int settingsOpened = 0;

  @override
  Future<CameraPermissionStatus> status() async => _status;

  @override
  Future<CameraPermissionStatus> request() async => _status;

  @override
  Future<bool> openSettings() async {
    settingsOpened++;
    return true;
  }
}

class _CountingPicker implements DocumentPicker {
  final List<DocumentSource> opened = <DocumentSource>[];

  @override
  Future<DocumentChoice> choose(DocumentSource source) async {
    opened.add(source);
    return const DocumentChoiceUnavailable();
  }
}

class _Online implements ConnectivityProbe {
  const _Online();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}
