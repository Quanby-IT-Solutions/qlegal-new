import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/delivery/domain/document_code_scan.dart';

/// What the home QR scanner does with a code none of the earlier readers claimed
/// (signing link, commission seal, ENP invite).
sealed class QrScanTarget {
  const QrScanTarget();
}

/// A notario.ph link the app has a route for: open it in the app.
class QrAppLink extends QrScanTarget {
  const QrAppLink(this.location);

  /// The path and query, as GoRouter takes it.
  final String location;
}

/// A document code, or a notario.ph verification link: the document check reads it.
class QrDocumentCode extends QrScanTarget {
  const QrDocumentCode();
}

/// Anything else: shown as it is on an in-app page.
class QrOtherContent extends QrScanTarget {
  const QrOtherContent(this.content);

  final String content;
}

/// The hosts whose links open in the app: notario.ph and its subdomains, and the web and
/// API hosts this build talks to.
Set<String> notarioLinkHosts() => <String>{
  'notario.ph',
  for (final String url in <String>[
    AppConfig.webPortalUrl,
    ApiConstants.baseUrl,
  ])
    if (Uri.tryParse(url)?.host case final String host when host.isNotEmpty)
      host.toLowerCase(),
};

bool _isNotarioHost(String host, Set<String> hosts) {
  final String h = host.toLowerCase();
  return hosts.contains(h) || h.endsWith('.notario.ph');
}

/// A bare document code: short, one word.
final RegExp _bareCode = RegExp(r'^[A-Za-z0-9_-]{4,64}$');

/// Decides what the scanner does with [payload]. Null for an empty scan.
///
/// [isAppRoute] answers whether the app has a route for a path (the route registry).
QrScanTarget? qrScanTarget(
  String? payload, {
  required Set<String> hosts,
  required bool Function(String path) isAppRoute,
}) {
  final String raw = (payload ?? '').trim();
  if (raw.isEmpty) return null;
  final Uri? uri = Uri.tryParse(raw);
  final bool isLink =
      uri != null &&
      (uri.scheme == 'http' || uri.scheme == 'https') &&
      uri.host.isNotEmpty;
  if (!isLink) {
    return _bareCode.hasMatch(raw)
        ? const QrDocumentCode()
        : QrOtherContent(raw);
  }
  if (!_isNotarioHost(uri.host, hosts)) return QrOtherContent(raw);
  final String path = uri.path.isEmpty ? '/' : uri.path;
  if (path != '/' && isAppRoute(path)) {
    return QrAppLink(uri.hasQuery ? '$path?${uri.query}' : path);
  }
  final bool verification =
      path.toLowerCase().contains('verify') ||
      kDocumentCodeQueryKeys.any(uri.queryParameters.containsKey);
  if (verification && documentCodeFromScan(raw) != null) {
    return const QrDocumentCode();
  }
  return QrOtherContent(raw);
}
