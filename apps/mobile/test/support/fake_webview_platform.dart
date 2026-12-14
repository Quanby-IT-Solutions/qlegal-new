import 'package:flutter/widgets.dart';
// The plugin's platform seam lets a test stand in for the native web view.
// ignore: depend_on_referenced_packages
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';

/// A web view that loads nothing and lets a test play the provider's page: [loads] is what
/// the app asked to open, and [navigation] fires the address changes the page would.
class FakeWebViewPlatform extends WebViewPlatform {
  final FakeWebController controller = FakeWebController();
  final FakeWebNavigation navigation = FakeWebNavigation();

  @override
  PlatformWebViewController createPlatformWebViewController(
    PlatformWebViewControllerCreationParams params,
  ) => controller;

  @override
  PlatformNavigationDelegate createPlatformNavigationDelegate(
    PlatformNavigationDelegateCreationParams params,
  ) => navigation;

  /// Cookies the app set before loading a page, so a test can check the session.
  final FakeCookieManager cookies = FakeCookieManager();

  @override
  PlatformWebViewCookieManager createPlatformCookieManager(
    PlatformWebViewCookieManagerCreationParams params,
  ) => cookies;

  @override
  PlatformWebViewWidget createPlatformWebViewWidget(
    PlatformWebViewWidgetCreationParams params,
  ) => _FakeWebWidget(params);
}

class FakeWebController extends PlatformWebViewController {
  FakeWebController()
    : super.implementation(const PlatformWebViewControllerCreationParams());

  final List<LoadRequestParams> loads = <LoadRequestParams>[];

  /// JavaScript channels the app added, by name.
  final Map<String, void Function(JavaScriptMessage)> channels =
      <String, void Function(JavaScriptMessage)>{};

  /// Scripts the app ran in the page.
  final List<String> scripts = <String>[];

  @override
  Future<void> addJavaScriptChannel(
    JavaScriptChannelParams javaScriptChannelParams,
  ) async {
    channels[javaScriptChannelParams.name] =
        javaScriptChannelParams.onMessageReceived;
  }

  @override
  Future<void> runJavaScript(String javaScript) async {
    scripts.add(javaScript);
  }

  /// The page posts [message] on the channel [name].
  void post(String name, String message) {
    channels[name]!(JavaScriptMessage(message: message));
  }

  @override
  Future<void> setJavaScriptMode(JavaScriptMode mode) async {}

  @override
  Future<void> setPlatformNavigationDelegate(
    PlatformNavigationDelegate handler,
  ) async {}

  @override
  Future<void> loadRequest(LoadRequestParams params) async {
    loads.add(params);
  }
}

class FakeWebNavigation extends PlatformNavigationDelegate {
  FakeWebNavigation()
    : super.implementation(const PlatformNavigationDelegateCreationParams());

  NavigationRequestCallback? navigate;
  void Function(UrlChange)? urlChange;
  PageEventCallback? pageStarted;
  PageEventCallback? pageFinished;

  @override
  Future<void> setOnPageStarted(PageEventCallback callback) async {
    pageStarted = callback;
  }

  @override
  Future<void> setOnPageFinished(PageEventCallback callback) async {
    pageFinished = callback;
  }

  @override
  Future<void> setOnNavigationRequest(
    NavigationRequestCallback callback,
  ) async {
    navigate = callback;
  }

  @override
  Future<void> setOnUrlChange(void Function(UrlChange) callback) async {
    urlChange = callback;
  }

  @override
  Future<void> setOnWebResourceError(WebResourceErrorCallback callback) async {}

  /// The page navigates to [url], as the provider does when it ends.
  void goTo(String url) {
    urlChange?.call(UrlChange(url: url));
  }

  /// The page asks to load [url] in its main frame; answers what the app decided.
  Future<NavigationDecision> request(String url) async =>
      await navigate!(NavigationRequest(url: url, isMainFrame: true));
}

class _FakeWebWidget extends PlatformWebViewWidget {
  _FakeWebWidget(super.params) : super.implementation();

  @override
  Widget build(BuildContext context) =>
      const SizedBox(key: Key('embedded-webview'));
}

class FakeCookieManager extends PlatformWebViewCookieManager {
  FakeCookieManager()
    : super.implementation(const PlatformWebViewCookieManagerCreationParams());

  final List<WebViewCookie> set = <WebViewCookie>[];

  @override
  Future<bool> clearCookies() async => true;

  @override
  Future<void> setCookie(WebViewCookie cookie) async {
    set.add(cookie);
  }
}
