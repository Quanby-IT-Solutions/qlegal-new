import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/session/data/doconchain_sign_link.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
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
/// Whether a main-frame error is the WebView reporting a navigation **we** cancelled.
///
/// iOS only ever produces these two for a prevented navigation: WebKit's 102
/// ("frame load interrupted") for a committed frame whose load was stopped, and
/// Foundation's -999 ("cancelled") for a request torn down mid-flight. Android reports
/// nothing at all for a prevented navigation, and its own error codes are negative and
/// small, so neither value collides.
bool isOwnInterception(int errorCode) => errorCode == 102 || errorCode == -999;

class SessionSigningSheet extends StatefulWidget {
  const SessionSigningSheet({
    super.key,
    required this.signUrl,
    required this.refusal,
    required this.onClose,
    required this.onOutcome,
    this.isBusy = false,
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

  @override
  State<SessionSigningSheet> createState() => _SessionSigningSheetState();
}

class _SessionSigningSheetState extends State<SessionSigningSheet> {
  WebViewController? _web;
  String? _loaded;

  /// The page could not be loaded at all — no network, a dead link, a provider outage.
  bool _loadFailed = false;

  /// What the WebView said, kept for the debug-only detail line below the copy.
  ///
  /// **Not shown in release.** FR-GEN-05 keeps engine strings off a user's screen, and
  /// `ERR_CLEARTEXT_NOT_PERMITTED` is exactly the kind of thing it means. But the approved
  /// sentence is identical for a dead host, a blocked scheme and a vendor error page, and
  /// during development that difference is the entire diagnosis — it had been written only
  /// to a terminal that is easy to miss.
  String? _loadErrorDetail;

  /// Cleartext URLs already re-issued over https, so a hop cannot be rewritten twice.
  final Set<String> _upgraded = <String>{};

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
    _loadFailed = false;
    _loadErrorDetail = null;
    _upgraded.clear();
    _reported = false;
    _web = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(
        NavigationDelegate(
          // Both hooks, deliberately. `onNavigationRequest` catches the return before the
          // page is fetched — the page belongs to the web app and has nothing to show a
          // phone — while `onUrlChange` catches a redirect that never asked permission.
          // `_reported` makes the overlap harmless.
          onNavigationRequest: (NavigationRequest request) {
            if (_inspect(request.url)) return NavigationDecision.prevent;

            // **A redirect to cleartext is refused exactly like the first request was.**
            // The link handed to this sheet is already upgraded, but DocOnChain's short
            // link redirects, and the hop it redirects to arrives over http — a navigation
            // the signer never asked for and cannot see. Re-issue it over https instead.
            //
            // `_upgraded` keeps a URL from being rewritten twice: if the secure form is
            // itself refused, it must be allowed to fail and be reported, not bounce.
            final String? secure = cleartextUpgradeTarget(request.url);
            if (secure != null && _upgraded.add(request.url)) {
              _web?.loadRequest(Uri.parse(secure));
              return NavigationDecision.prevent;
            }

            return NavigationDecision.navigate;
          },
          onUrlChange: (UrlChange change) {
            final String? url = change.url;
            if (url != null) _inspect(url);
          },
          onWebResourceError: (WebResourceError error) {
            // **Main frame only.** A signing page pulls in fonts and analytics that fail
            // routinely; declaring the whole act broken because a tracker did not load
            // would take a working signature away from a user.
            if (error.isForMainFrame != true) return;

            // **The sound of our own interception, not a failure** (`WN-231`). This
            // delegate cancels navigations on purpose — the provider's return URL, and
            // every cleartext hop it re-issues as https. On iOS, cancelling a main-frame
            // navigation already underway makes WKWebView report the frame as broken:
            // WebKit error 102, "frame load interrupted", or NSURLError -999, "cancelled".
            // Treating those as a dead page put the failure screen over a signing page
            // that was loading correctly behind it — the https reload this sheet itself
            // had just issued.
            if (isOwnInterception(error.errorCode)) {
              QDiagnostics.debugPrint(
                '[signing] ignored our own interception: '
                '${error.errorCode} ${error.description}',
              );
              return;
            }
            QDiagnostics.debugPrint(
              '[signing] the signing page did not load: '
              '${error.errorCode} ${error.description}',
            );
            if (mounted) {
              setState(() {
                _loadFailed = true;
                // Host only, never the link: a sign link is single-use and carries the
                // signer's token in its query.
                final String host = Uri.tryParse(_loaded ?? '')?.host ?? '';
                _loadErrorDetail =
                    '${error.errorCode} ${error.description}'
                    '${host.isEmpty ? '' : ' — $host'}';
              });
            }
          },
        ),
      )
      ..loadRequest(Uri.parse(url));
    setState(() {});
  }

  /// Whether [url] ends the signing session, reporting the outcome if it does.
  bool _inspect(String url) {
    if (_reported) return true;

    // **The provider's own confirmation page, which is not a return URL** (`QA-SESS-3` F4).
    // Observed live: signing completed, no return URL was ever produced, and the vendor's
    // Close button walked the WebView on to its public marketing site inside this sheet.
    //
    // Reported as a dismissal rather than an outcome, on purpose. Arriving somewhere is not
    // evidence of a signature — that is the whole rule this file exists to state — so the
    // sheet closes and the caller asks the server what actually landed, exactly as it does
    // when the user closes the sheet by hand.
    if (isVendorSigningEnd(url)) {
      _reported = true;
      QDiagnostics.debugPrint(
        '[signing] the provider showed its own completion page; closing and '
        'asking the server what landed',
      );
      widget.onClose();
      return true;
    }

    final DocusignReturn? ending = DocusignReturn.parse(url);
    if (ending == null) return false;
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

    return QProtectedSurface(
      // SEC-06 — **the one signing surface that was not covered** (`QA-SESS-3` F3). The
      // attestation sheet, the notarial book sheet and the review screen all declare this;
      // the sheet that actually shows the document under signature did not, which is the
      // one a screenshot is worth taking. Same surface id as its siblings: it is the same
      // session, and PAL-25's matrix already names it.
      surfaceId: 'notarial_session',
      child: ColoredBox(
        color: theme.colorScheme.surface,
        child: SafeArea(
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.md,
                  vertical: AppSpacing.sm,
                ),
                child: Row(
                  children: <Widget>[
                    Expanded(
                      child: Text(
                        l10n.vidSignSheetTitle,
                        style: theme.textTheme.titleMedium,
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
    if (_loadFailed) {
      final String? detail = _loadErrorDetail;
      return _message(
        theme,
        kDebugMode && detail != null
            ? '${l10n.vidSignFailed}\n\n$detail'
            : l10n.vidSignFailed,
        isError: true,
      );
    }

    final WebViewController? web = _web;
    if (web == null || widget.isBusy) {
      return _message(theme, l10n.vidSignOpening);
    }
    return WebViewWidget(controller: web);
  }

  Widget _message(ThemeData theme, String text, {bool isError = false}) =>
      Center(
        child: Padding(
          padding: AppLayout.pagePadding,
          child: Text(
            text,
            textAlign: TextAlign.center,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: isError ? theme.colorScheme.error : null,
            ),
          ),
        ),
      );
}
