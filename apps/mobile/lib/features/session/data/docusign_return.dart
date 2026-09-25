/// Reading the end of an embedded signing session (`WN-218`).
///
/// **DocuSign uses one return URL for every ending.** Success, decline, timeout and a
/// closed window all land on the same address; the only thing that distinguishes them is
/// an `event` query parameter DocuSign appends itself. A client that treats *arriving* as
/// *finishing* will tell a signer their signature was recorded when it was declined — and
/// then call `mark-signed`, which unblocks the next signer over a signature that does not
/// exist. `apps/web` learned this the hard way; its `docusign-embedded-return-client.tsx`
/// carries the same note, and this is the same rule stated once for Flutter.
///
/// Nothing here touches Flutter or the network: it is a decision about a string, so it is
/// a function over a string, and the tests exercise the real events DocuSign sends.
library;

/// Which embedded view produced this return.
///
/// The signer's app only ever opens [sign]; [plot] exists because the same return URL
/// serves the notary's sender view on web, and a mobile client that silently accepted a
/// plot return as a signature would be reading someone else's ending.
enum SigningViewKind {
  /// The recipient view — the signer applying their signature.
  sign,

  /// The sender view — the notary placing fields and sending. Never opened here.
  plot,
}

/// What actually happened when the signing view closed.
enum SigningOutcome {
  /// A signature exists. **Only** `signing_complete` means this.
  signed,

  /// The signer refused the document. Not a failure to record — a decision to record.
  declined,

  /// The session ended without a signature: cancelled, timed out, or thrown out.
  /// Retryable; nothing has been decided.
  abandoned;

  bool get isSigned => this == SigningOutcome.signed;
}

/// The events DocuSign appends to the return URL of a **recipient** view.
///
/// Transcribed from the embedded-signing event vocabulary rather than inferred. Kept as a
/// set so an event we have never seen is `abandoned` rather than silently successful:
/// the direction to fail in is the one that asks the user to sign again, never the one
/// that claims a signature nobody made.
const Set<String> _signingCompleteEvents = <String>{'signing_complete'};

/// Endings that are a refusal rather than an interruption.
const Set<String> _declineEvents = <String>{'decline', 'id_check_failed'};

/// Every event the embedded views are documented to send, sender view included.
///
/// Used to recognise a return URL whose *path* we cannot predict — see
/// [DocusignReturn.parse]. Membership here does not imply success; that is
/// [_signingCompleteEvents]' job alone.
const Set<String> _knownEvents = <String>{
  ..._signingCompleteEvents,
  ..._declineEvents,
  'cancel',
  'exception',
  'fax_pending',
  'session_timeout',
  'ttl_expired',
  'viewing_complete',
  'send',
  'save',
  'discard',
  'sessionend',
};

/// The path the backend's `docusignEmbeddedReturnUrl()` builds.
///
/// Matched on the **path only**, never the host: the return URL is built from the
/// server's `publicAppUrl()`, which is a different origin in every environment and one
/// the app is not told. Hard-coding a host here would work in development and silently
/// never match in production.
const String _returnPath = '/quicksign/docusign-return';

/// The provider's **own** end-of-signing pages (`QA-SESS-3` F4).
///
/// **Observed live on 2026-09-22, and this is not a return URL.** After the principal
/// signed, DocOnChain showed its own confirmation — *"Thank you! The document has been
/// signed and completed."* — and its **Close** button navigated the WebView to the vendor's
/// public marketing site, SIGN UP and LOGIN and all, still inside a sheet titled "Sign this
/// document". No return URL was produced at any point, so [DocusignReturn.parse] never
/// fired: the app learned the signature existed only from the next roster read.
///
/// Recognising these is a **fallback, not a contract**, and it deliberately decides nothing
/// about the outcome. Whether the provider's return URL is configured on this deployment is
/// a question for the tech lead; until it is answered, this stops a signer who has just
/// completed a notarial act being shown a third party's sign-up page. What it does is close
/// the sheet, after which the caller asks the *server* what landed — the same reconciliation
/// a user-dismissed sheet already performs.
///
/// Matched on path, like [_returnPath] and for the same reason: the vendor's host differs
/// between its sandbox and production, and a hard-coded host would work in one and silently
/// never match in the other.
const Set<String> _vendorCompletionPaths = <String>{
  '/quanby-document-sent',
  '/congratulations',
};

/// Whether [url] is the provider's own "you are finished here" page.
///
/// **Says nothing about whether a signature exists.** It answers one question — is this
/// signing session over — and the server answers the other.
bool isVendorSigningEnd(String url) {
  final Uri? uri = Uri.tryParse(url);
  if (uri == null) return false;
  final String path = uri.path.toLowerCase();
  // Exact, never a prefix: the signing flow's own pages live under the same host, and a
  // prefix match would close the sheet in the middle of the act.
  return _vendorCompletionPaths.contains(
    path.endsWith('/') && path.length > 1
        ? path.substring(0, path.length - 1)
        : path,
  );
}

/// A navigation that ends an embedded signing session.
class DocusignReturn {
  const DocusignReturn({
    required this.kind,
    required this.event,
    required this.outcome,
  });

  final SigningViewKind kind;

  /// DocuSign's own word for the ending, lower-cased. Null when the return URL carried
  /// none, which older configurations did.
  final String? event;

  final SigningOutcome outcome;

  /// Whether [url] is the end of a signing session, and what kind of end.
  ///
  /// Returns null for every other navigation — which is almost all of them, since the
  /// signing page itself navigates constantly while the user works through it.
  ///
  /// **Two ways to recognise the return.** The path the backend builds is the normal
  /// one. But `DOCUSIGN_EMBEDDED_RETURN_URL` overrides that path wholesale, and when it
  /// is set the backend returns it *verbatim* — dropping the `kind` parameter it would
  /// otherwise add. So a URL carrying a known DocuSign event is treated as a return
  /// whatever its path, which is the only thing left that identifies it. Without this
  /// second rule, any deployment that sets the override has a signing sheet that never
  /// closes.
  static DocusignReturn? parse(String url) {
    final Uri? uri = Uri.tryParse(url);
    if (uri == null) return null;

    final String? event = _event(uri);
    final bool onReturnPath = uri.path.endsWith(_returnPath);
    // A known event identifies the return when the path cannot. An *unknown* event on an
    // unknown path is just a page with a query string — the signing page's own
    // navigations must not be mistaken for its ending.
    if (!onReturnPath && (event == null || !_knownEvents.contains(event))) {
      return null;
    }

    final SigningViewKind kind =
        (uri.queryParameters['kind'] ?? '').trim().toLowerCase() == 'plot'
        ? SigningViewKind.plot
        : SigningViewKind.sign;

    return DocusignReturn(
      kind: kind,
      event: event,
      outcome: outcomeOf(kind: kind, event: event),
    );
  }

  /// What an ending means, given which view produced it.
  ///
  /// **A missing event is success**, matching `docusignReturnSucceeded` in `apps/web`.
  /// That is a deliberate compatibility allowance rather than an oversight: the return
  /// URL has not always carried an event, and treating those deployments' every
  /// signature as abandoned would break signing outright. Where an event *is* present it
  /// is believed, and only `signing_complete` is a signature.
  static SigningOutcome outcomeOf({
    required SigningViewKind kind,
    required String? event,
  }) {
    final String normalized = (event ?? '').trim().toLowerCase();
    if (normalized.isEmpty) return SigningOutcome.signed;
    if (_declineEvents.contains(normalized)) return SigningOutcome.declined;
    if (kind == SigningViewKind.plot) {
      // Only "send" put the envelope out. Save, cancel and discard did not — and none of
      // them is a signature under any reading.
      return SigningOutcome.abandoned;
    }
    return _signingCompleteEvents.contains(normalized)
        ? SigningOutcome.signed
        : SigningOutcome.abandoned;
  }

  /// The `event` parameter, lower-cased, or null when absent or blank.
  static String? _event(Uri uri) {
    final String raw = (uri.queryParameters['event'] ?? '').trim();
    return raw.isEmpty ? null : raw.toLowerCase();
  }
}
