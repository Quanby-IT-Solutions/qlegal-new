import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
// The file picker's platform seam lets a test answer for the user.
// ignore: depend_on_referenced_packages
import 'package:file_picker_platform_interface/file_picker_platform_interface.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';
// The plugin's platform seam lets this test play the QSIGN page.
// ignore: depend_on_referenced_packages
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';

import 'package:mobile/core/auth/session.dart';
import 'package:mobile/features/session/data/qsign_pages.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart';

import '../../support/fake_webview_platform.dart';
import '../../support/harness.dart';

/// Signing and plotting open the web's own QSIGN pages in the app, signed in with the
/// app's session; the page records the act, and its fallback navigation is the ending.
void main() {
  // A web portal on its own port, as in development.
  final QsignPages pages = QsignPages(Uri.parse('http://localhost:3000'));

  group('the page addresses', () {
    test('signing names the document and the capacity', () {
      final Uri page = pages.sign(
        appointmentId: 'apt 1',
        documentFileId: 'doc-1',
        role: QsignSignRole.witness,
      );
      expect(page.scheme, 'http');
      expect(page.host, 'localhost');
      expect(page.port, 3000);
      expect(page.path, '/appointments/apt%201/qsign-sign');
      expect(page.queryParameters, <String, String>{
        'documentFileId': 'doc-1',
        'role': 'witness',
      });
    });

    test('plotting returns to the appointment, never the web meeting', () {
      final Uri page = pages.plot(
        appointmentId: 'apt-1',
        documentFileId: 'doc-1',
        documentName: '  Deed  ',
      );
      expect(page.path, '/appointments/apt-1/qsign-plot');
      expect(page.queryParameters, <String, String>{
        'documentFileId': 'doc-1',
        'documentName': 'Deed',
        'returnTo': 'appointment',
      });
    });

    test('roster roles map to the page capacity', () {
      expect(QsignSignRole.from('notary'), QsignSignRole.enp);
      expect(QsignSignRole.from('ENP'), QsignSignRole.enp);
      expect(QsignSignRole.from('witness'), QsignSignRole.witness);
      expect(QsignSignRole.from('principal'), QsignSignRole.principal);
      expect(QsignSignRole.from(null), QsignSignRole.principal);
    });
  });

  group('how an address reads', () {
    final Uri page = pages.sign(
      appointmentId: 'apt-1',
      documentFileId: 'doc-1',
      role: QsignSignRole.principal,
    );
    QsignPageState read(String url) => QsignPages.classify(url, page: page);

    test('the page itself, with any query, is still the page', () {
      expect(read(page.toString()), QsignPageState.onPage);
      expect(
        read('http://localhost:3000/appointments/apt-1/qsign-sign?step=2'),
        QsignPageState.onPage,
      );
      expect(read('about:blank'), QsignPageState.onPage);
    });

    test('the fallback after finishing is the ending', () {
      expect(
        read('http://localhost:3000/appointments/apt-1/meeting'),
        QsignPageState.finished,
      );
      expect(
        read('http://localhost:3000/appointments/apt-1'),
        QsignPageState.finished,
      );
    });

    test('the sign-in pages mean the session was not accepted', () {
      expect(
        read('http://localhost:3000/login?next=%2Fappointments'),
        QsignPageState.signInRequired,
      );
      expect(
        read('http://localhost:3000/register'),
        QsignPageState.signInRequired,
      );
    });

    test('another site is not followed', () {
      expect(read('https://example.test/'), QsignPageState.elsewhere);
      expect(
        read('http://localhost:3001/appointments/apt-1/meeting'),
        QsignPageState.elsewhere,
      );
    });
  });

  group('the session cookie', () {
    final Uri https = Uri.parse(
      'https://app.example.test/appointments/a/qsign-sign',
    );

    test('the server\'s own cookie pair is presented as it was set', () {
      final QsignSessionCookie? cookie = QsignSessionCookie.forPage(
        Session(
          accessToken: 'tok',
          refreshToken: 'tok',
          expiresAt: DateTime.utc(2030),
          accountReference: 'u1',
          sessionCookie: '__Secure-better-auth.session_token=abc.sig',
        ),
        https,
      );
      expect(cookie?.name, '__Secure-better-auth.session_token');
      expect(cookie?.value, 'abc.sig');
      expect(cookie?.domain, 'app.example.test');
    });

    test('a signed bearer token stands in, with the https prefix', () {
      final QsignSessionCookie? cookie = QsignSessionCookie.forPage(
        Session(
          accessToken: 'abc.sig',
          refreshToken: 'abc.sig',
          expiresAt: DateTime.utc(2030),
          accountReference: 'u1',
        ),
        https,
      );
      expect(cookie?.name, '__Secure-better-auth.session_token');
      expect(cookie?.value, 'abc.sig');
    });

    test('an unsigned token is not offered as a cookie', () {
      expect(
        QsignSessionCookie.forPage(
          Session(
            accessToken: 'raw',
            refreshToken: 'raw',
            expiresAt: DateTime.utc(2030),
            accountReference: 'u1',
          ),
          https,
        ),
        isNull,
      );
      expect(QsignSessionCookie.forPage(null, https), isNull);
    });
  });

  group('the sheet', () {
    late FakeWebViewPlatform platform;
    setUp(() {
      platform = FakeWebViewPlatform();
      WebViewPlatform.instance = platform;
    });

    final Uri page = pages.sign(
      appointmentId: 'apt-1',
      documentFileId: 'doc-1',
      role: QsignSignRole.principal,
    );

    Future<void> pump(
      WidgetTester tester, {
      required VoidCallback onFinished,
      VoidCallback? onClose,
    }) => pumpComponentRaw(
      tester,
      ProviderScope(
        overrides: [
          qsignSessionCookieProvider.overrideWithValue(
            (Uri _) => const QsignSessionCookie(
              name: 'better-auth.session_token',
              value: 'abc.sig',
              domain: 'localhost',
            ),
          ),
        ],
        child: SessionSigningSheet(
          page: page,
          refusal: null,
          onClose: onClose ?? () {},
          onFinished: onFinished,
        ),
      ),
    );

    testWidgets('signs the page in, then opens it', (
      WidgetTester tester,
    ) async {
      await pump(tester, onFinished: () {});
      await tester.pumpAndSettle();
      expect(platform.cookies.set.single.name, 'better-auth.session_token');
      expect(platform.cookies.set.single.domain, 'localhost');
      expect(platform.controller.loads.single.uri, page);
      expect(find.byKey(const Key('embedded-webview')), findsOneWidget);
    });

    testWidgets('the fallback finishes once and is never loaded', (
      WidgetTester tester,
    ) async {
      int finished = 0;
      await pump(tester, onFinished: () => finished++);
      await tester.pumpAndSettle();

      expect(
        await platform.navigation.request(
          'http://localhost:3000/appointments/apt-1/qsign-sign?documentFileId=doc-1',
        ),
        NavigationDecision.navigate,
      );
      expect(finished, 0);

      expect(
        await platform.navigation.request(
          'http://localhost:3000/appointments/apt-1/meeting',
        ),
        NavigationDecision.prevent,
      );
      platform.navigation.goTo(
        'http://localhost:3000/appointments/apt-1/meeting',
      );
      expect(finished, 1);
    });

    testWidgets(
      'VD-27: the page close is caught on every load and finishes the sheet',
      (WidgetTester tester) async {
        await pump(tester, onFinished: () {});
        await tester.pumpAndSettle();
        expect(platform.controller.channels.keys, contains('QsignHost'));

        platform.navigation.pageStarted!(page.toString());
        await tester.pump();
        platform.navigation.pageFinished!(page.toString());
        await tester.pump();
        expect(platform.controller.scripts, hasLength(2));
        for (final String script in platform.controller.scripts) {
          expect(script, contains('window.close=function()'));
          expect(script, contains("QsignHost.postMessage('close')"));
        }
      },
    );

    testWidgets(
      'VD-27: the close message finishes once, even twice or after finished',
      (WidgetTester tester) async {
        int finished = 0;
        await pump(tester, onFinished: () => finished++);
        await tester.pumpAndSettle();

        platform.controller.post('QsignHost', 'close');
        platform.controller.post('QsignHost', 'close');
        expect(finished, 1);

        // A fallback navigation after the close does not finish it again.
        platform.navigation.goTo(
          'http://localhost:3000/appointments/apt-1/meeting',
        );
        expect(finished, 1);
      },
    );

    testWidgets(
      'VD-27: a close message after the fallback finished is ignored',
      (WidgetTester tester) async {
        int finished = 0;
        await pump(tester, onFinished: () => finished++);
        await tester.pumpAndSettle();

        expect(
          await platform.navigation.request(
            'http://localhost:3000/appointments/apt-1/meeting',
          ),
          NavigationDecision.prevent,
        );
        expect(finished, 1);
        platform.controller.post('QsignHost', 'close');
        platform.controller.post('QsignHost', 'something else');
        expect(finished, 1);
      },
    );

    testWidgets('a sign-in redirect says so instead of finishing', (
      WidgetTester tester,
    ) async {
      int finished = 0;
      await pump(tester, onFinished: () => finished++);
      await tester.pumpAndSettle();

      platform.navigation.goTo('http://localhost:3000/login');
      await tester.pump();
      expect(finished, 0);
      expect(find.textContaining('sign in again'), findsOneWidget);
    });

    testWidgets('on Android the page\'s upload opens the file picker', (
      WidgetTester tester,
    ) async {
      final _AndroidPlatform android = _AndroidPlatform();
      WebViewPlatform.instance = android;
      final FilePickerPlatform real = FilePickerPlatform.instance;
      final _Picker picker = _Picker();
      FilePickerPlatform.instance = picker;
      addTearDown(() => FilePickerPlatform.instance = real);

      await pump(tester, onFinished: () {});
      await tester.pumpAndSettle();
      expect(android.controller.loads.single.uri, page);
      final Future<List<String>> Function(FileSelectorParams) choose =
          (android.controller as _AndroidController).chooser!;

      const FileSelectorParams upload = FileSelectorParams(
        isCaptureEnabled: false,
        acceptTypes: <String>['image/png', 'image/jpeg'],
        mode: FileSelectorMode.open,
      );
      picker.path = '/tmp/my signature.png';
      expect(await choose(upload), <String>['file:///tmp/my%20signature.png']);
      expect(picker.asked, FileType.image);

      picker.path = null;
      expect(await choose(upload), isEmpty, reason: 'a cancelled choice');

      picker.fails = true;
      expect(await choose(upload), isEmpty, reason: 'never left unanswered');
    });
  });
}

/// The Android web view, as far as the sheet asks for it.
class _AndroidPlatform extends FakeWebViewPlatform {
  @override
  FakeWebController get controller => _android;

  final _AndroidController _android = _AndroidController();
}

class _AndroidController extends FakeWebController
    implements AndroidWebViewController {
  Future<List<String>> Function(FileSelectorParams)? chooser;

  @override
  Future<void> setOnShowFileSelector(
    Future<List<String>> Function(FileSelectorParams params)?
    onShowFileSelector,
  ) async {
    chooser = onShowFileSelector;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Picker extends FilePickerPlatform {
  String? path;
  bool fails = false;
  FileType? asked;

  @override
  Future<PlatformFile?> pickFile({
    String? dialogTitle,
    String? initialDirectory,
    FileType type = FileType.any,
    List<String>? allowedExtensions,
    Function(FilePickerStatus)? onFileLoading,
    int compressionQuality = 0,
    AndroidOptions androidOptions = const AndroidOptions(),
    DarwinOptions darwinOptions = const DarwinOptions(),
    WindowsOptions windowsOptions = const WindowsOptions(),
    LinuxOptions linuxOptions = const LinuxOptions(),
    WebOptions webOptions = const WebOptions(),
  }) async {
    if (fails) throw StateError('no picker');
    asked = type;
    return path == null ? null : _Picked(path!);
  }
}

final class _Picked extends PlatformFile {
  _Picked(this.filePath);

  final String filePath;

  @override
  String get name => filePath.split('/').last;

  @override
  Uri get uri => Uri.file(filePath);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
