import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
// The plugin's platform seam lets this test inspect the real controller setup.
// ignore: depend_on_referenced_packages
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';
import 'package:mobile/features/session/data/docusign_return.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart';

import '../../support/harness.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late _WebPlatform platform;
  setUp(() {
    platform = _WebPlatform();
    WebViewPlatform.instance = platform;
  });

  testWidgets(
    'plotter configures desktop browsing before spending its single-use link',
    (tester) async {
      platform.controller.userAgentReady = Completer<void>();
      await pumpComponentRaw(
        tester,
        SessionSigningSheet(
          signUrl: 'https://demo.docusign.net/sender/one-time-ticket',
          refusal: null,
          isPlotting: true,
          onClose: () {},
          onOutcome: (_) {},
          onProviderReturn: (_) {},
        ),
      );
      expect(platform.controller.agent, contains('Macintosh'));
      expect(platform.controller.agent, isNot(contains('Mobile')));
      expect(
        platform.controller.loads,
        isEmpty,
        reason: 'Loading must await the native user-agent change',
      );
      platform.controller.userAgentReady!.complete();
      await tester.pumpAndSettle();
      expect(
        platform.controller.loads.single.uri.toString(),
        'https://demo.docusign.net/sender/one-time-ticket',
      );
      expect(platform.controller.zoom, isTrue);
      platform.navigation.pageFinished!(
        'https://demo.docusign.net/sender/editor',
      );
      await tester.pump();
      expect(platform.controller.scripts.single, contains('width=1024'));
      expect(platform.controller.scripts.single, contains('user-scalable=yes'));
      expect(
        tester.getSize(find.byKey(const Key('embedded-webview'))).width,
        tester.view.physicalSize.width / tester.view.devicePixelRatio,
      );
      expect(find.byType(InteractiveViewer), findsNothing);
      final webState = tester.element(
        find.byKey(const Key('embedded-webview')),
      );
      await tester.tap(find.byTooltip('Fit'));
      await tester.pumpAndSettle();
      expect(platform.controller.loads, hasLength(1));
      expect(platform.controller.scripts, hasLength(2));
      expect(
        tester.element(find.byKey(const Key('embedded-webview'))),
        same(webState),
      );
      tester.view.physicalSize = const Size(844, 390);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpAndSettle();
      expect(platform.controller.loads, hasLength(1));
      expect(
        tester.element(find.byKey(const Key('embedded-webview'))),
        same(webState),
      );
      await tester.pump();
      expect(platform.controller.loads, hasLength(1));
    },
  );

  testWidgets(
    'DocOnChain uses mobile layout and keeps pinch zoom enabled',
    (tester) async {
      await pumpComponentRaw(
        tester,
        SessionSigningSheet(
          signUrl: 'https://link.doconchain.com/test-link',
          refusal: null,
          isPlotting: true,
          onClose: () {},
          onOutcome: (_) {},
        ),
      );
      await tester.pumpAndSettle();
      expect(platform.controller.agent, isNull);
      expect(platform.controller.zoom, isTrue);
      platform.navigation.pageFinished!(
        'https://stg-app.doconchain.com/editor',
      );
      await tester.pumpAndSettle();
      expect(platform.controller.scripts, hasLength(1));
      expect(
        platform.controller.scripts.single,
        contains('width=device-width'),
      );
      expect(platform.controller.scripts.single, contains('user-scalable=yes'));
      expect(platform.controller.scripts.single, isNot(contains('width=1024')));
      expect(find.textContaining('Use Standard Fields'), findsNothing);
      final editor = find.byKey(const Key('embedded-webview'));
      final height =
          tester.view.physicalSize.height / tester.view.devicePixelRatio;
      expect(tester.getBottomLeft(editor).dy, height);
      final state = tester.element(editor);
      await tester.tap(find.byTooltip('Fit'));
      await tester.pumpAndSettle();
      expect(platform.controller.loads, hasLength(1));
      expect(tester.element(editor), same(state));
    },
    variant: TargetPlatformVariant.only(TargetPlatform.iOS),
  );

  testWidgets('client signing keeps the platform mobile browser identity', (
    tester,
  ) async {
    await pumpComponentRaw(
      tester,
      SessionSigningSheet(
        signUrl: 'https://demo.docusign.net/signing/one-time-ticket',
        refusal: null,
        onClose: () {},
        onOutcome: (_) {},
      ),
    );
    await tester.pumpAndSettle();
    expect(platform.controller.agent, isNull);
    expect(platform.controller.loads, hasLength(1));
    expect(platform.controller.channel, isNull);
    expect(find.text('Place field'), findsNothing);
  });

  testWidgets(
    'iOS plotting installs sidebar touch support without reloading',
    (tester) async {
      const asset = 'assets/webview/docusign_standard_fields_touch.js';
      final script = File(asset).readAsStringSync();
      rootBundle.clear();
      tester.binding.defaultBinaryMessenger.setMockMessageHandler(
        'flutter/assets',
        (message) async => const StringCodec().decodeMessage(message) == asset
            ? File(asset).readAsBytesSync().buffer.asByteData()
            : null,
      );
      addTearDown(() {
        rootBundle.clear();
        tester.binding.defaultBinaryMessenger.setMockMessageHandler(
          'flutter/assets',
          null,
        );
      });
      await pumpComponentRaw(
        tester,
        SessionSigningSheet(
          signUrl: 'https://demo.docusign.net/sender/ticket',
          refusal: null,
          isPlotting: true,
          onClose: () {},
          onOutcome: (_) {},
        ),
      );
      await tester.pumpAndSettle();
      platform.navigation.pageFinished!(
        'https://apps-d.docusign.com/send/editor',
      );
      await tester.pumpAndSettle();
      expect(platform.controller.scripts, contains(script));
      expect(platform.controller.loads, hasLength(1));
      expect(platform.controller.channel, isNull);
      expect(find.text('Place field'), findsNothing);
      await tester.tap(find.byTooltip('Fit'));
      await tester.pumpAndSettle();
      expect(platform.controller.loads, hasLength(1));
    },
    variant: TargetPlatformVariant.only(TargetPlatform.iOS),
  );

  testWidgets(
    'recipient changes stay inside the provider editor without custom placement',
    (tester) async {
      final returns = <String>[];
      await pumpComponentRaw(
        tester,
        SessionSigningSheet(
          signUrl: 'https://demo.docusign.net/sender/ticket',
          refusal: null,
          isPlotting: true,
          onClose: () {},
          onOutcome: (_) {},
          onProviderReturn: returns.add,
        ),
      );
      await tester.pumpAndSettle();
      final editor = tester.element(find.byKey(const Key('embedded-webview')));
      expect(find.text('Place field'), findsNothing);
      expect(find.text('Cancel placement'), findsNothing);
      expect(platform.controller.channel, isNull);
      expect(platform.controller.scripts, isEmpty);
      const recipientUrl =
          'https://demo.docusign.net/sender/editor?recipientId=2';
      expect(
        await platform.navigation.navigate!(
          const NavigationRequest(url: recipientUrl, isMainFrame: true),
        ),
        NavigationDecision.navigate,
      );
      platform.navigation.urlChange!(const UrlChange(url: recipientUrl));
      await tester.pumpAndSettle();
      expect(returns, isEmpty);
      expect(platform.controller.loads, hasLength(1));
      expect(platform.controller.scripts, isEmpty);
      expect(
        tester.element(find.byKey(const Key('embedded-webview'))),
        same(editor),
      );
    },
  );

  testWidgets('plot send and cancellation still return to the ENP panel once', (
    tester,
  ) async {
    final returns = <String>[];
    final signatures = <SigningOutcome>[];
    await pumpComponentRaw(
      tester,
      SessionSigningSheet(
        signUrl: 'https://demo.docusign.net/sender/one-time-ticket',
        refusal: null,
        isPlotting: true,
        onClose: () {},
        onOutcome: signatures.add,
        onProviderReturn: returns.add,
      ),
    );
    await tester.pumpAndSettle();
    const url =
        'https://app.example.test/quicksign/docusign-return?kind=plot&event=cancel';
    expect(
      await platform.navigation.navigate!(
        const NavigationRequest(url: url, isMainFrame: true),
      ),
      NavigationDecision.prevent,
    );
    platform.navigation.urlChange!(const UrlChange(url: url));
    expect(returns, [url]);
    expect(signatures, isEmpty);
  });

  testWidgets("the room's signing sheet closes on DocOnChain's finished page", (
    tester,
  ) async {
    // stg-qlegal, 2026-11-02: the client finished signing in the room, DocOnChain
    // showed its "Thank you!" page at /congratulations, and the sheet stayed open.
    // Its Close then opened DocOnChain's sign-up page inside the app.
    var closes = 0;
    final signatures = <SigningOutcome>[];
    await pumpComponentRaw(
      tester,
      SessionSigningSheet(
        signUrl: 'https://app.doconchain.com/k8zvsl5zWBpUCrP?token=t&page=1',
        refusal: null,
        onClose: () => closes++,
        onOutcome: signatures.add,
      ),
    );
    await tester.pumpAndSettle();
    platform.navigation.urlChange!(
      const UrlChange(url: 'https://app.doconchain.com/k8zvsl5zWBpUCrP?page=1'),
    );
    expect(closes, 0, reason: 'the signing page itself is not the end');

    platform.navigation.urlChange!(
      const UrlChange(url: 'https://app.doconchain.com/congratulations'),
    );
    platform.navigation.urlChange!(
      const UrlChange(url: 'https://app.doconchain.com/congratulations'),
    );
    expect(closes, 1);
    expect(
      signatures,
      isEmpty,
      reason: 'the page says nothing about what landed; the server is asked',
    );
  });

  testWidgets(
    'closing during configuration never loads the ticket afterwards',
    (tester) async {
      platform.controller.userAgentReady = Completer<void>();
      await pumpComponentRaw(
        tester,
        SessionSigningSheet(
          signUrl: 'https://demo.docusign.net/sender/one-time-ticket',
          refusal: null,
          isPlotting: true,
          onClose: () {},
          onOutcome: (_) {},
        ),
      );
      await tester.pumpWidget(const SizedBox());
      platform.controller.userAgentReady!.complete();
      await tester.pump();
      expect(platform.controller.loads, isEmpty);
      expect(tester.takeException(), isNull);
    },
  );
}

class _WebPlatform extends WebViewPlatform {
  final controller = _Controller();
  final navigation = _Navigation();
  @override
  PlatformWebViewController createPlatformWebViewController(
    PlatformWebViewControllerCreationParams params,
  ) => controller;
  @override
  PlatformNavigationDelegate createPlatformNavigationDelegate(
    PlatformNavigationDelegateCreationParams params,
  ) => navigation;
  @override
  PlatformWebViewWidget createPlatformWebViewWidget(
    PlatformWebViewWidgetCreationParams params,
  ) => _WebWidget(params);
}

class _Controller extends PlatformWebViewController {
  _Controller()
    : super.implementation(const PlatformWebViewControllerCreationParams());
  String? agent;
  bool? zoom;
  Completer<void>? userAgentReady;
  final loads = <LoadRequestParams>[];
  final scripts = <String>[];
  JavaScriptChannelParams? channel;
  @override
  Future<void> addJavaScriptChannel(JavaScriptChannelParams params) async {
    channel = params;
  }

  @override
  Future<void> runJavaScript(String script) async {
    scripts.add(script);
  }

  @override
  Future<void> setUserAgent(String? userAgent) async {
    agent = userAgent;
    await userAgentReady?.future;
  }

  @override
  Future<void> enableZoom(bool enabled) async {
    zoom = enabled;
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

class _Navigation extends PlatformNavigationDelegate {
  _Navigation()
    : super.implementation(const PlatformNavigationDelegateCreationParams());
  PageEventCallback? pageFinished;
  @override
  Future<void> setOnPageFinished(PageEventCallback callback) async {
    pageFinished = callback;
  }

  NavigationRequestCallback? navigate;
  void Function(UrlChange)? urlChange;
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
}

class _WebWidget extends PlatformWebViewWidget {
  _WebWidget(super.params) : super.implementation();
  @override
  Widget build(BuildContext context) =>
      const SizedBox(key: Key('embedded-webview'));
}
