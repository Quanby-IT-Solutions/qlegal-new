/// Reading a DocOnChain signing URL out of whatever shape the server sent it in.
///
/// **A port of `apps/web/features/appointments/lib/extract-doconchain-link.ts`, kept
/// deliberately literal.** Both clients call the same two endpoints for the same act, and
/// the web one had already been taught every shape those endpoints answer in. Mobile read
/// `body['link']` and nothing else, so the shapes web learned the hard way arrived here as
/// "we couldn't open the signing page" with the link sitting in the payload.
///
/// `ien_signing_client.dart` says it itself, one method further down: "oRPC answers some
/// routes inside a `data` envelope and some bare; both shapes are read rather than
/// assumed, which is the mistake `WN-212` cost a round on." The signing link was the one
/// place that still assumed.
///
/// Nothing here performs I/O, so the shapes can be exercised directly.
library;

/// Whether [link] is the ENP's plotting workspace rather than a signer's session.
///
/// The two arrive from the same field. Opening the plotter in a signer's web view shows
/// them the notary's field-placement tools for a document nobody can sign yet — which is
/// not a signing page that happens to look wrong, but a different page entirely.
bool isDoconchainPlotWorkspaceLink(String link) {
  final Uri? url = Uri.tryParse(link.trim());
  if (url == null) return false;
  return url.queryParameters['user_type'] == 'ENTERPRISE_API' &&
      url.queryParameters['rm'] == 'true';
}

/// The signing URL in any shape either endpoint answers with, or null.
///
/// Checked in the same order as web, which is the order they were found in:
/// `link`, `signLink`, `data.link`, `data.url`, `message.link`. The `http` prefix is part
/// of the test rather than a later check — a relative path or an error string in the
/// field is not a link, and accepting one only moves the failure into the web view.
String? extractDoconchainLink(Object? body) {
  if (body is! Map<String, Object?>) return null;

  String? at(Object? holder, String key) {
    if (holder is! Map<String, Object?>) return null;
    final Object? value = holder[key];
    return value is String && value.startsWith('http') ? value : null;
  }

  return at(body, 'link') ??
      at(body, 'signLink') ??
      at(body['data'], 'link') ??
      at(body['data'], 'url') ??
      at(body['message'], 'link');
}

/// The signing URL, refusing plot payloads and the plotting workspace.
///
/// `kind` is the server's own word for which link it just handed over —
/// `InitiateMeetingSigningResultSchema` pins it to `"sign"`. A payload that names itself
/// something else is answered as absent rather than opened, so a plot link reaching this
/// path cannot become a signer's page.
String? extractMeetingSignLink(Object? body) {
  if (body is! Map<String, Object?>) return null;

  final Object? kind = body['kind'];
  if (kind != null && kind != 'sign') return null;

  final String? link = extractDoconchainLink(body);
  if (link == null || isDoconchainPlotWorkspaceLink(link)) return null;
  return link;
}

/// The link as a WebView on this device can actually open it.
///
/// **DocOnChain answers signing with `http://link.doconchain.com/…`.** The app denies
/// cleartext to every destination (SEC-01, `network_security_config.xml`), so the WebView
/// refuses before the request leaves the device — `ERR_CLEARTEXT_NOT_PERMITTED` — and the
/// signer is told the page could not be opened. The host itself answers that same URL with
/// a 301 to https, so this is the hop it would have made, taken one step earlier; the
/// device just never got far enough to follow it. Browsers did follow it, which is why
/// signing worked on web and failed only on a phone.
///
/// Applied here rather than trusted from the server: the backend upgrades these too, but a
/// client that denies cleartext cannot open a cleartext link whatever the server sends, and
/// upgrading is strictly more secure than the URL as given.
String upgradeInsecureSignLink(String link) {
  final Uri? url = Uri.tryParse(link.trim());
  if (url == null || url.scheme != 'http') return link;
  return url.replace(scheme: 'https').toString();
}

/// The https form of a cleartext navigation, or null when there is nothing to upgrade.
///
/// **Upgrading the link we are handed is not enough.** DocOnChain's short link redirects,
/// and a redirect to `http://` is a fresh navigation the app refuses just as firmly as the
/// first one — the signer sees `ERR_CLEARTEXT_NOT_PERMITTED` for a URL they never asked
/// for. Every hop has to be checked, not just the one we started with.
///
/// Returns null for anything already secure, and for schemes that are not http at all, so
/// a `mailto:` or an app deep link is left for the WebView to handle.
String? cleartextUpgradeTarget(String url) {
  final Uri? parsed = Uri.tryParse(url.trim());
  if (parsed == null || parsed.scheme != 'http') return null;
  return parsed.replace(scheme: 'https').toString();
}

