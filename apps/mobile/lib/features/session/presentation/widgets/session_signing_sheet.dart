import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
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
    required this.step,
    required this.attestation,
    required this.onAcknowledge,
    required this.onClose,
    this.isBusy = false,
    this.failed = false,
  });

  final SigningStep step;

  /// The words to acknowledge, fetched from the server. Null when it holds none for this
  /// act, which is refused rather than papered over.
  final AttestationText? attestation;

  /// Records the acknowledgement and re-resolves. Returns the next step.
  final Future<void> Function() onAcknowledge;

  final VoidCallback onClose;
  final bool isBusy;
  final bool failed;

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
    final String? url = widget.step.signUrl;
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
    if (widget.failed) {
      return _message(theme, l10n.vidSignFailed, isError: true);
    }

    // The acknowledgement comes first, and the URL does not exist until it is recorded.
    if (widget.step.needsAcknowledgement) {
      final AttestationText? words = widget.attestation;
      if (words == null) {
        return _message(theme, l10n.vidSignAcknowledgeMissing, isError: true);
      }
      return SingleChildScrollView(
        padding: AppLayout.pagePadding,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            // The server's wording, rendered as it came. Nothing is summarised: this is
            // the sentence the signer is answering for.
            Text(words.content, style: theme.textTheme.bodyLarge),
            const SizedBox(height: AppSpacing.lg),
            QButton.primary(
              label: l10n.vidSignAcknowledgeConfirm,
              // SF-08 — disabled while recording, so one acknowledgement cannot be
              // entered twice against a notarial act, and the reason is stated. The
              // design system asserts on a disabled control with no explanation, which
              // is what caught this being omitted.
              onPressed: widget.isBusy ? null : widget.onAcknowledge,
              disabledReason: widget.isBusy ? l10n.vidSignAcknowledging : null,
            ),
          ],
        ),
      );
    }

    final WebViewController? web = _web;
    if (web == null) {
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
