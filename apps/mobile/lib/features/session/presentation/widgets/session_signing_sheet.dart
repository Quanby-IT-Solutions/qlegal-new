import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Signing, over the session (`WN-209`).
///
/// **The signature is captured by DocOnChain and nowhere else.** Every endpoint the backend
/// adapter calls was read before this was written: create a project, add a signer, get a
/// sign link, fetch the signed PDF, fetch the signature image, verify. There is no endpoint
/// that *accepts* a signature, so a "sign it for me" button is not a thing the provider
/// offers — and it is not a thing worth building if it were. The provider's capture and its
/// certificate of completion are the evidence that the act happened.
///
/// What the app can do is remove every step around it: one action, the acknowledgement, and
/// the signing page inside a sheet over the live session. No browser, no app switching, and
/// the call keeps running underneath — which matters, because navigating away used to end
/// it (`WN-201`).
class SessionSigningSheet extends StatefulWidget {
  const SessionSigningSheet({
    super.key,
    required this.signUrl,
    required this.refusal,
    required this.onClose,
    this.isBusy = false,
  });

  /// DocOnChain's page for **this** signer, once the server has opened it.
  final String? signUrl;

  /// The server's own words for why it would not (`WN-211`). Empty means it refused
  /// without a sentence worth showing; null means it has not refused.
  final String? refusal;

  final VoidCallback onClose;
  final bool isBusy;

  @override
  State<SessionSigningSheet> createState() => _SessionSigningSheetState();
}

class _SessionSigningSheetState extends State<SessionSigningSheet> {
  WebViewController? _web;
  String? _loaded;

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
    _web = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..loadRequest(Uri.parse(url));
    setState(() {});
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
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
                vertical: AppSpacing.sm,
              ),
              child: Row(
                children: <Widget>[
                  Expanded(
                    child: Text(
                      l10n.vidSignTitle,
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
