import 'dart:async';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/data/android_signing_cookie.dart';
import 'package:mobile/features/session/presentation/widgets/session_sheet_chrome.dart';
import 'package:mobile/features/session/data/qsign_pages.dart';
import 'package:mobile/features/session/presentation/widgets/session_plotter_workspace.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Answers the Android web view's file chooser with the URIs of the picked files. An
/// empty list is a cancelled choice.
typedef SigningFileChooser =
    Future<List<String>> Function(FileSelectorParams params);

/// The device's file picker behind the signing page's upload. A provider so a test can
/// answer for the user.
final Provider<SigningFileChooser> signingFileChooserProvider =
    Provider<SigningFileChooser>((Ref ref) => _chooseFiles);

Future<List<String>> _chooseFiles(FileSelectorParams params) async {
  try {
    // The page asks for images when it wants a signature picture.
    final bool images =
        params.acceptTypes.isNotEmpty &&
        params.acceptTypes.every((String type) => type.startsWith('image/'));
    final FileType type = images ? FileType.image : FileType.any;
    final List<PlatformFile> picked;
    if (params.mode == FileSelectorMode.openMultiple) {
      picked = await FilePicker.pickFiles(type: type);
    } else {
      final PlatformFile? one = await FilePicker.pickFile(type: type);
      picked = <PlatformFile>[?one];
    }
    return <String>[
      for (final PlatformFile file in picked)
        if (file.path != null) Uri.file(file.path!).toString(),
    ];
  } on Object {
    // The web view waits for an answer; a picker that failed is a cancelled choice.
    QDiagnostics.debugPrint('[signing] could not pick a file');
    return const <String>[];
  }
}

/// A QSIGN page — signing or plotting — inside a sheet over the session.
///
/// **The page does the act and records it.** `qsign-sign` applies the signature and
/// `qsign-plot` saves the fields, both against the server, with the app's own session.
/// The app never reports a signature itself: when the page is finished it falls back to
/// another address on the same site (its tab cannot close inside an app), and the sheet
/// reads that as [onFinished]. The caller then asks the server what landed.
///
/// The fallback is stopped before it loads, so a finished signing page never opens the
/// web meeting (`/appointments/:id/meeting`) inside the app.
class SessionSigningSheet extends ConsumerStatefulWidget {
  const SessionSigningSheet({
    super.key,
    required this.page,
    required this.refusal,
    required this.onClose,
    required this.onFinished,
    this.isBusy = false,
    this.title,
    this.isPlotting = false,
  });

  /// The QSIGN page to open, once it is known.
  final Uri? page;

  /// Why signing cannot start (`WN-211`). Empty means a refusal without a sentence worth
  /// showing; null means there is none.
  final String? refusal;

  /// Dismissed by the user. Not the same as failing: the caller asks the server.
  final VoidCallback onClose;

  /// The page finished and moved off itself. Not a claim that anything was signed.
  final VoidCallback onFinished;

  final bool isBusy;
  final String? title;

  /// Plotting fills the screen and lets the web view own pinch zoom.
  final bool isPlotting;

  @override
  ConsumerState<SessionSigningSheet> createState() =>
      _SessionSigningSheetState();
}

/// Number of currently mounted QSign/IEN signing WebView sheets, used to defer
/// the ENP incoming-request pop-up until the notary leaves the WebView flow.
final ValueNotifier<int> activeSigningWebViewCount = ValueNotifier<int>(0);

class _SessionSigningSheetState extends ConsumerState<SessionSigningSheet> {
  WebViewController? _web;
  Uri? _loaded;

  /// The page could not be loaded at all.
  bool _loadFailed = false;

  /// The site asked the user to sign in: the app's session was not accepted.
  bool _signInRequired = false;

  /// Waiting on [QsignPages.storagePrimer] before the page itself is loaded.
  bool _priming = false;

  /// [SessionSigningSheet.onFinished] has been called. The fallback can arrive as a
  /// navigation request *and* as a URL change; finishing twice would reconcile twice.
  bool _reported = false;

  @override
  void initState() {
    super.initState();
    activeSigningWebViewCount.value += 1;
    _loadIfReady();
  }

  @override
  void dispose() {
    if (activeSigningWebViewCount.value > 0) {
      activeSigningWebViewCount.value -= 1;
    }
    super.dispose();
  }

  @override
  void didUpdateWidget(SessionSigningSheet old) {
    super.didUpdateWidget(old);
    _loadIfReady();
  }

  void _loadIfReady() {
    final Uri? page = widget.page;
    if (page == null || page == _loaded) return;
    _loaded = page;
    _loadFailed = false;
    _signInRequired = false;
    _reported = false;
    _web = null;
    unawaited(_open(page));
  }

  Future<void> _open(Uri page) async {
    try {
      await _signIn(page);
      final WebViewController web = WebViewController();
      await web.setJavaScriptMode(JavaScriptMode.unrestricted);
      if (widget.isPlotting) await web.enableZoom(true);
      // Android only: without this the page's "upload signature" does nothing. iOS
      // opens its own chooser.
      final Object platform = web.platform;
      if (platform is AndroidWebViewController) {
        await platform.setOnShowFileSelector(
          ref.read(signingFileChooserProvider),
        );
      }
      // VD-27: when the page is done it calls window.close(). In an Android web view that
      // was opened with loadRequest the close is allowed, so the page never navigates to
      // its fallback and nothing below would see it finish. The page's close is handed to
      // the app instead, and read as the page finishing.
      await web.addJavaScriptChannel(
        _hostChannel,
        onMessageReceived: (JavaScriptMessage message) {
          if (message.message != 'close') return;
          _finish(page);
        },
      );
      final String? seed = QsignPages.storageScript(page);
      _priming = seed != null;
      await web.setNavigationDelegate(
        NavigationDelegate(
          onPageStarted: (String _) => unawaited(_catchClose(web, page)),
          onPageFinished: (String _) {
            if (_priming) {
              unawaited(_prime(web, page, seed!));
            } else {
              unawaited(_catchClose(web, page));
            }
          },
          onNavigationRequest: (NavigationRequest request) {
            if (!request.isMainFrame) return NavigationDecision.navigate;
            return _inspect(request.url, page)
                ? NavigationDecision.navigate
                : NavigationDecision.prevent;
          },
          onUrlChange: (UrlChange change) {
            final String? url = change.url;
            if (url != null) _inspect(url, page);
          },
          onWebResourceError: (WebResourceError error) {
            if (error.isForMainFrame != true) return;
            if (mounted && _loaded == page) {
              setState(() => _loadFailed = true);
            }
          },
        ),
      );
      if (!mounted || _loaded != page) return;
      await web.loadRequest(
        seed == null ? page : QsignPages.storagePrimer(page),
      );
      if (seed == null && mounted && _loaded == page) {
        setState(() => _web = web);
      }
    } on Object {
      if (mounted && _loaded == page) setState(() => _loadFailed = true);
    }
  }

  /// Writes what the page reads on load, then loads it.
  Future<void> _prime(WebViewController web, Uri page, String script) async {
    if (!mounted || _loaded != page || !_priming) return;
    try {
      await web.runJavaScript(script);
      _priming = false;
      await web.loadRequest(page);
      if (mounted && _loaded == page) setState(() => _web = web);
    } on Object {
      if (mounted && _loaded == page) setState(() => _loadFailed = true);
    }
  }

  /// Presents the app's session to the site, so the page knows who is signing.
  ///
  /// Best effort: a platform without a cookie store, or a session without a cookie
  /// form, leaves the page to ask for sign-in, which [_inspect] reports.
  Future<void> _signIn(Uri page) async {
    try {
      final QsignSessionCookie? cookie = ref.read(qsignSessionCookieProvider)(
        page,
      );
      if (cookie == null) return;
      // Android: the plugin passes the bare host as the URL and omits `Secure`, so the
      // session cookie was silently rejected. Set it natively instead.
      if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
        await setAndroidSigningCookie(cookie, page);
        return;
      }
      await WebViewCookieManager().setCookie(
        WebViewCookie(
          name: cookie.name,
          value: cookie.value,
          domain: cookie.domain,
        ),
      );
    } on Object {
      QDiagnostics.debugPrint('[signing] could not present the session');
    }
  }

  /// The JavaScript channel the page's window.close() is redirected to.
  static const String _hostChannel = 'QsignHost';

  /// Replaces the page's window.close() with a message to [_hostChannel]. Safe to run
  /// more than once on the same page.
  static const String _catchCloseScript =
      "(function(){try{window.close=function(){"
      "if(window.QsignHost){window.QsignHost.postMessage('close');}};}catch(e){}})();";

  Future<void> _catchClose(WebViewController web, Uri page) async {
    if (!mounted || _loaded != page) return;
    try {
      await web.runJavaScript(_catchCloseScript);
    } on Object {
      // The page may have gone; its fallback navigation is still read by _inspect.
      QDiagnostics.debugPrint('[signing] could not catch the page close');
    }
  }

  /// Reports that the page finished, once.
  void _finish(Uri page) {
    if (!mounted || _loaded != page || _reported) return;
    _reported = true;
    widget.onFinished();
  }

  /// Whether the view may go to [url], acting on what it means.
  bool _inspect(String url, Uri page) {
    if (!mounted || _loaded != page) return false;
    // The primer is ours, not the page moving off itself.
    if (Uri.tryParse(url) == QsignPages.storagePrimer(page)) return true;
    switch (QsignPages.classify(url, page: page)) {
      case QsignPageState.onPage:
        return true;
      case QsignPageState.finished:
        _finish(page);
        return false;
      case QsignPageState.signInRequired:
        if (!_signInRequired) setState(() => _signInRequired = true);
        return false;
      case QsignPageState.elsewhere:
        return false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return ColoredBox(
      color: theme.colorScheme.surfaceContainerLowest,
      child: SafeArea(
        child: Column(
          children: <Widget>[
            SessionSheetHeader(
              icon: QIcons.signature,
              title: widget.title ?? l10n.vidSignSheetTitle,
              onClose: widget.onClose,
              closeTooltip: l10n.vidSignClose,
              showHandle: false,
            ),
            Expanded(child: _body(theme, l10n)),
          ],
        ),
      ),
    );
  }

  Widget _body(ThemeData theme, AppL10n l10n) {
    final String? refusal = widget.refusal;
    if (refusal != null) {
      return _message(
        refusal.isEmpty ? l10n.vidSignRefusedUnknown : refusal,
        isError: true,
      );
    }
    if (_signInRequired) {
      return _message(l10n.vidSignSignInRequired, isError: true);
    }
    if (_loadFailed) return _message(l10n.vidSignFailed, isError: true);

    final WebViewController? web = _web;
    if (web == null || widget.isBusy) return _message(l10n.vidSignOpening);
    if (widget.isPlotting) {
      return SessionPlotterWorkspace(
        child: WebViewWidget(
          controller: web,
          gestureRecognizers: <Factory<OneSequenceGestureRecognizer>>{
            Factory<OneSequenceGestureRecognizer>(EagerGestureRecognizer.new),
          },
        ),
      );
    }
    return WebViewWidget(controller: web);
  }

  Widget _message(String text, {bool isError = false}) => Center(
    child: Padding(
      padding: AppLayout.pagePadding,
      child: QStatusBadge(
        label: text,
        tone: isError ? QStatusTone.error : QStatusTone.inProgress,
      ),
    ),
  );
}
