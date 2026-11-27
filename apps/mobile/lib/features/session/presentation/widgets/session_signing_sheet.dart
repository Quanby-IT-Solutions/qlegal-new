import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:mobile/features/session/presentation/widgets/session_plotter_workspace.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/data/docusign_return.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Signing, over the session (`WN-209`, `WN-218`).
///
/// **The signature is captured by the signing provider and nowhere else.** Every endpoint
/// the backend adapter calls was read before this was written: create a document, add a
/// party, open a signing view, fetch the signed PDF, fetch the signature image. There is
/// no endpoint that *accepts* a signature, so a "sign it for me" button is not a thing the
/// provider offers — and it is not a thing worth building if it were. The provider's
/// capture and its certificate of completion are the evidence that the act happened.
///
/// What the app can do is remove every step around it: one action, and the signing page
/// inside a sheet over the live session. No browser, no app switching, and the call keeps
/// running underneath — which matters, because navigating away used to end it (`WN-201`).
///
/// **And it can watch how the page ends** (`WN-218`). This sheet used to load a URL into a
/// controller with no navigation delegate at all, which meant the app never learned what
/// happened inside it. DocuSign returns to the same address for every ending — a completed
/// signature, a decline, an expired link — distinguished only by an `event` parameter. So
/// the sheet closed on nothing, the server was never told a signature existed, and the next
/// signer's link stayed refused while the notary waited.
class SessionSigningSheet extends StatefulWidget {
  const SessionSigningSheet({
    super.key,
    required this.signUrl,
    required this.refusal,
    required this.onClose,
    required this.onOutcome,
    this.isBusy = false,
    this.title,
    this.onProviderReturn,
    this.isPlotting = false,
  });

  /// The provider's page for **this** signer, once the server has opened it.
  final String? signUrl;

  /// The server's own words for why it would not (`WN-211`). Empty means it refused
  /// without a sentence worth showing; null means it has not refused.
  final String? refusal;

  /// Dismissed by the user, with no outcome observed.
  ///
  /// **Not the same as failing.** Providers other than DocuSign have no return URL to
  /// intercept, so closing the sheet is the only signal there is; the caller reconciles
  /// with the server rather than assuming either way.
  final VoidCallback onClose;

  /// The page said how it ended.
  final ValueChanged<SigningOutcome> onOutcome;

  final bool isBusy;
  final String? title;
  final ValueChanged<String>? onProviderReturn;

  /// Plotting fills the available screen and enables native pinch zoom.
  /// Only DocuSign needs the desktop browser identity for its sender editor.
  final bool isPlotting;

  @override
  State<SessionSigningSheet> createState() => _SessionSigningSheetState();
}

class _SessionSigningSheetState extends State<SessionSigningSheet> {
  WebViewController? _web;
  String? _loaded;
  String? _editorUrl;

  static bool _isDocusign(String url) {
    final host = Uri.tryParse(url)?.host.toLowerCase() ?? '';
    return host == 'docusign.com' ||
        host.endsWith('.docusign.com') ||
        host == 'docusign.net' ||
        host.endsWith('.docusign.net');
  }

  /// The page could not be loaded at all — no network, a dead link, a provider outage.
  bool _loadFailed = false;

  /// An outcome has been reported. Guards against reporting twice: the return URL can
  /// arrive as a navigation request *and* as a URL change, and marking a signature twice
  /// would be a second write against a completed act.
  bool _reported = false;

  @override
  void didUpdateWidget(SessionSigningSheet old) {
    super.didUpdateWidget(old);
    _loadIfReady();
  }

  @override
  void initState() {
    super.initState();
    _loadIfReady();
  }

  /// Builds the view once, for one URL.
  ///
  /// **The sign link is single-use.** The adapter's own note says resolving the short link
  /// server-side "burns the one-time redirect", so loading it twice would spend a link the
  /// user still needs. Guarded on the URL rather than on a bool, so a *different* link —
  /// a second document — still loads.
  void _loadIfReady() {
    final String? url = widget.signUrl;
    if (url == null || url.isEmpty || url == _loaded) return;
    _loaded = url;
    _editorUrl = null;
    _loadFailed = false;
    _reported = false;
    _web = null;
    unawaited(_open(url, isPlotting: widget.isPlotting));
  }

  Future<void> _open(String url, {required bool isPlotting}) async {
    try {
      final web = WebViewController();
      await web.setJavaScriptMode(JavaScriptMode.unrestricted);
      if (isPlotting && _isDocusign(url)) {
        // Set the browser identity before the first request, including redirects.
        // An iPhone user agent can lead the sender view to the mobile app upsell.
        await web.setUserAgent(
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) '
          'AppleWebKit/605.1.15 (KHTML, like Gecko) '
          'Version/18.0 Safari/605.1.15',
        );
      }
      if (isPlotting) {
        // Let the native browser own zoom and touch coordinates. On iOS disabling
        // zoom also injects a conflicting device-width viewport into each page.
        await web.enableZoom(true);
      }
      await web.setNavigationDelegate(
        NavigationDelegate(
          onPageFinished: (pageUrl) {
            if (!mounted || _loaded != url) return;
            _editorUrl = pageUrl;
            if (isPlotting) unawaited(_setPlotterViewport(web, url));
          },
          onNavigationRequest: (NavigationRequest request) =>
              _inspect(request.url)
              ? NavigationDecision.prevent
              : NavigationDecision.navigate,
          onUrlChange: (UrlChange change) {
            final String? url = change.url;
            if (url != null) _inspect(url);
          },
          onWebResourceError: (WebResourceError error) {
            if (error.isForMainFrame != true) return;
            if (mounted && _loaded == url) {
              setState(() => _loadFailed = true);
            }
          },
        ),
      );
      // Do not spend a one-time link if the sheet closed during native setup.
      if (!mounted || _loaded != url) return;
      await web.loadRequest(Uri.parse(url));
      if (mounted && _loaded == url) setState(() => _web = web);
    } on Object {
      if (mounted && _loaded == url) setState(() => _loadFailed = true);
    }
  }

  Future<void> _setPlotterViewport(
    WebViewController web,
    String sourceUrl, {
    bool reset = false,
  }) async {
    if (!mounted || _loaded != sourceUrl || _reported) return;
    try {
      final isDocusign = _isDocusign(_editorUrl ?? sourceUrl);
      final fit = (MediaQuery.sizeOf(context).width / 1024).clamp(0.25, 1.0);
      // DocOnChain uses its responsive layout at the device width. Preserve the
      // wide sender workspace only for DocuSign. Fit changes the browser viewport
      // without reloading the URL or replacing plotted fields.
      final viewport = isDocusign
          ? 'width=1024, initial-scale=$fit, minimum-scale=0.25, maximum-scale=3.0, user-scalable=yes'
          : 'width=device-width, initial-scale=1.0, minimum-scale=0.25, maximum-scale=5.0, user-scalable=yes';
      await web.runJavaScript('''(() => {
        if (window.__notarioPlotViewportApplied && !$reset) return;
        const viewports = Array.from(document.querySelectorAll('meta[name="viewport"]'));
        if (viewports.length === 0) {
          const meta = document.createElement('meta');
          meta.name = 'viewport';
          document.head.appendChild(meta);
          viewports.push(meta);
        }
        for (const meta of viewports) {
          meta.content = '$viewport';
        }
        window.__notarioPlotViewportApplied = true;
      })();''');
      if (isDocusign &&
          !kIsWeb &&
          defaultTargetPlatform == TargetPlatform.iOS) {
        // The sender's Standard Fields palette starts a mouse-based placement.
        // On iPhone a tap can show its hover preview without the mouseup that
        // commits the field. Complete that gesture on the provider's PDF page;
        // recipient selection and field persistence remain owned by DocuSign.
        final script = await rootBundle.loadString(
          'assets/webview/docusign_standard_fields_touch.js',
        );
        if (!mounted || _loaded != sourceUrl || _reported) return;
        await web.runJavaScript(script);
      }
    } on Object {
      QDiagnostics.debugPrint('[plotting] could not configure the editor');
    }
  }

  /// Whether [url] ends the signing session, reporting the outcome if it does.
  bool _inspect(String url) {
    if (!mounted || _reported) return true;
    final DocusignReturn? ending = DocusignReturn.parse(url);
    if (widget.onProviderReturn != null) {
      if (ending == null && !isVendorSigningEnd(url)) return false;
      _reported = true;
      widget.onProviderReturn!(url);
      return true;
    }
    if (ending == null) {
      // **The vendor's own "finished" page closes the room's sheet too** (2026-11-02,
      // stg-qlegal: DocOnChain's /congratulations stayed open, and its Close led to the
      // vendor's sign-up page). Closing says nothing about what landed: [onClose] is the
      // same dismissal as the X, after which the room asks the server.
      if (!isVendorSigningEnd(url)) return false;
      _reported = true;
      widget.onClose();
      return true;
    }
    _reported = true;
    QDiagnostics.debugPrint(
      '[signing] the signing page ended: '
      'event=${ending.event ?? 'none'} outcome=${ending.outcome.name}',
    );
    widget.onOutcome(ending.outcome);
    return true;
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return ColoredBox(
      color: theme.colorScheme.surface,
      child: SafeArea(
        child: Column(
          children: <Widget>[
            Padding(
              padding: EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
                vertical: widget.isPlotting ? 0 : AppSpacing.sm,
              ),
              child: Row(
                children: <Widget>[
                  Expanded(
                    child: Text(
                      widget.title ?? l10n.vidSignSheetTitle,
                      style: theme.textTheme.titleMedium,
                    ),
                  ),
                  if (widget.isPlotting && _web != null)
                    QTapTarget(
                      child: IconButton(
                        onPressed: () => unawaited(
                          _setPlotterViewport(_web!, _loaded!, reset: true),
                        ),
                        icon: const Icon(Icons.fit_screen),
                        tooltip: l10n.vidPlotFit,
                      ),
                    ),
                  QTapTarget(
                    child: IconButton(
                      onPressed: widget.onClose,
                      icon: const Icon(Icons.close),
                      tooltip: l10n.vidSignClose,
                    ),
                  ),
                ],
              ),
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
      // **The server's sentence, verbatim where there is one.** Its refusals name the
      // actual state — waiting on an earlier signer, already signed, not assigned — and
      // each is more use than anything this screen could infer (`WN-210`).
      return _message(
        theme,
        refusal.isEmpty ? l10n.vidSignRefusedUnknown : refusal,
        isError: true,
      );
    }

    // A page that never arrived is not a page the user should be staring at. Before this
    // the sheet showed the WebView's own blank white rectangle, indefinitely.
    if (_loadFailed) return _message(theme, l10n.vidSignFailed, isError: true);

    final WebViewController? web = _web;
    if (web == null || widget.isBusy) {
      return _message(theme, l10n.vidSignOpening);
    }
    if (widget.isPlotting) {
      return SessionPlotterWorkspace(
        child: WebViewWidget(
          controller: web,
          gestureRecognizers: {
            Factory<OneSequenceGestureRecognizer>(EagerGestureRecognizer.new),
          },
        ),
      );
    }
    return WebViewWidget(controller: web);
  }

  Widget _message(ThemeData theme, String text, {bool isError = false}) =>
      Center(
        child: Padding(
          padding: AppLayout.pagePadding,
          child: QStatusBadge(
            label: text,
            tone: isError ? QStatusTone.error : QStatusTone.inProgress,
          ),
        ),
      );
}
