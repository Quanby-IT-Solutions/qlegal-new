import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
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
import 'package:mobile/features/session/data/android_signing_cookie.dart';
import 'package:mobile/features/session/data/qsign_pages.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart';

import '../../support/fake_webview_platform.dart';
import '../../support/harness.dart';

/// Signing and plotting open the web's own QSIGN pages in the app, signed in with the
/// app's session; the page records the act, and its fallback navigation is the ending.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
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

  group('the Android session cookie', () {
    const QsignSessionCookie secure = QsignSessionCookie(
      name: '__Secure-better-auth.session_token',
      value: 'abc%2Bdef.sig',
      domain: 'app.example.test',
    );
    const QsignSessionCookie plain = QsignSessionCookie(
      name: 'better-auth.session_token',
      value: 'abc.sig',
      domain: 'localhost',
    );
    const MethodChannel channel = MethodChannel(
      'ph.qlegal.mobile/webview_cookies',
    );
    TestDefaultBinaryMessenger messenger() =>
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    final Uri https = Uri.parse(
      'https://app.example.test/appointments/a/qsign-sign',
    );

    tearDown(() => messenger().setMockMethodCallHandler(channel, null));

    test(
      'the URL is the page origin with a trailing slash, without the port',
      () {
        expect(androidSigningCookieUrl(https), 'https://app.example.test/');
        expect(
          androidSigningCookieUrl(Uri.parse('http://localhost:3000/x')),
          'http://localhost/',
        );
      },
    );

    test('over https the cookie is marked Secure, value as stored', () {
      expect(
        androidSigningCookieString(secure, https),
        '__Secure-better-auth.session_token=abc%2Bdef.sig; Path=/; SameSite=Lax; Secure',
      );
    });

    test('over http the cookie is not marked Secure', () {
      expect(
        androidSigningCookieString(
          plain,
          Uri.parse('http://localhost:3000/appointments/a/qsign-sign'),
        ),
        'better-auth.session_token=abc.sig; Path=/; SameSite=Lax',
      );
    });

    test('Android is asked through the native channel', () async {
      final List<MethodCall> calls = <MethodCall>[];
      messenger().setMockMethodCallHandler(channel, (MethodCall call) async {
        calls.add(call);
        return true;
      });
      expect(await setAndroidSigningCookie(secure, https), isTrue);
      expect(calls.single.method, 'setSessionCookie');
      expect(calls.single.arguments, <String, Object?>{
        'url': 'https://app.example.test/',
        'cookie':
            '__Secure-better-auth.session_token=abc%2Bdef.sig; Path=/; SameSite=Lax; Secure',
      });
    });

    test('a refusal or a failure is logged without the cookie value', () async {
      final List<String> logs = <String>[];
      final DebugPrintCallback real = debugPrint;
      debugPrint = (String? message, {int? wrapWidth}) {
        if (message != null) logs.add(message);
      };
      addTearDown(() => debugPrint = real);

      messenger().setMockMethodCallHandler(
        channel,
        (MethodCall call) async => false,
      );
      expect(await setAndroidSigningCookie(secure, https), isFalse);

      messenger().setMockMethodCallHandler(channel, (MethodCall call) async {
        throw PlatformException(
          code: 'cookie_failed',
          message: 'rejected abc%2Bdef.sig',
        );
      });
      expect(await setAndroidSigningCookie(secure, https), isFalse);

      // No handler at all: MissingPluginException.
      messenger().setMockMethodCallHandler(channel, null);
      expect(await setAndroidSigningCookie(secure, https), isFalse);

      debugPrint = real;
      expect(logs, hasLength(3));
      for (final String line in logs) {
        expect(line, startsWith('[signing]'));
        expect(line, isNot(contains('abc')));
        expect(line, isNot(contains('session_token')));
      }
    });
  });

  group('the sheet', () {
    late FakeWebViewPlatform platform;
    // Widget tests run as Android, where the session cookie goes through the native
    // cookie channel rather than the plugin's cookie manager.
    const MethodChannel cookieChannel = MethodChannel(
      'ph.qlegal.mobile/webview_cookies',
    );
    TestDefaultBinaryMessenger messenger() =>
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    late List<MethodCall> nativeCookies;
    setUp(() {
      platform = FakeWebViewPlatform();
      WebViewPlatform.instance = platform;
      nativeCookies = <MethodCall>[];
      messenger().setMockMethodCallHandler(cookieChannel, (
        MethodCall call,
      ) async {
        nativeCookies.add(call);
        return true;
      });
    });

    tearDown(() {
      messenger().setMockMethodCallHandler(cookieChannel, null);
      debugDefaultTargetPlatformOverride = null;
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
      Uri? open,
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
          page: open ?? page,
          refusal: null,
          onClose: onClose ?? () {},
          onFinished: onFinished,
        ),
      ),
    );

    testWidgets('the IEN workspace is told which document before it loads', (
      WidgetTester tester,
    ) async {
      final Uri ien = pages.ienSession('p1');
      final Uri primer = QsignPages.storagePrimer(ien);
      int finished = 0;
      await pump(tester, open: ien, onFinished: () => finished++);
      await tester.pumpAndSettle();
      expect(platform.controller.loads.single.uri, primer);
      // The primer is not the page moving off itself.
      platform.navigation.goTo(primer.toString());
      expect(finished, 0);

      platform.navigation.pageFinished!(primer.toString());
      await tester.pumpAndSettle();
      expect(platform.controller.scripts.single, contains('p1'));
      expect(platform.controller.loads.last.uri, ien);
      expect(find.byKey(const Key('embedded-webview')), findsOneWidget);
    });

    testWidgets('signs the page in, then opens it', (
      WidgetTester tester,
    ) async {
      await pump(tester, onFinished: () {});
      await tester.pumpAndSettle();
      expect(nativeCookies.single.method, 'setSessionCookie');
      expect(nativeCookies.single.arguments, <String, Object?>{
        'url': 'http://localhost/',
        'cookie': 'better-auth.session_token=abc.sig; Path=/; SameSite=Lax',
      });
      expect(platform.cookies.set, isEmpty);
      expect(platform.controller.loads.single.uri, page);
      expect(find.byKey(const Key('embedded-webview')), findsOneWidget);
    });

    testWidgets(
      'off Android the plugin cookie manager still signs the page in',
      (WidgetTester tester) async {
        debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
        await pump(tester, onFinished: () {});
        await tester.pumpAndSettle();
        expect(platform.cookies.set.single.name, 'better-auth.session_token');
        expect(platform.cookies.set.single.domain, 'localhost');
        expect(nativeCookies, isEmpty);
        debugDefaultTargetPlatformOverride = null;
      },
    );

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
