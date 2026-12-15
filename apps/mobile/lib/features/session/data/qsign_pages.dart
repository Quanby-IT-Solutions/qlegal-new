/// The QSIGN signing and plotting pages, opened inside the app.
///
/// **Signing happens on the web's own QSIGN pages**, not through a provider link: the
/// app opens `/appointments/:id/qsign-sign` (a signer applying their signature) and
/// `/appointments/:id/qsign-plot` (the notary placing fields) in a web view, signed in
/// with the app's own session. The page records the act on the server itself, so the app
/// never tells the server that something was signed or plotted. When the page is done it
/// closes its tab and falls back to another address on the same site; the app reads that
/// as "finished" and then asks the server what actually landed.
///
/// Nothing here performs I/O, so every rule can be exercised directly.
library;

import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/config/app_config.dart';

/// The capacity a signer signs in, as the page's `role` parameter names it.
enum QsignSignRole {
  enp('enp'),
  principal('principal'),
  witness('witness');

  const QsignSignRole(this.wire);

  final String wire;

  /// Reads the capacity from a roster role or a link. `notary` and `enp` are the
  /// notary; `witness` is a witness; anything else is the principal, web's default.
  static QsignSignRole from(String? raw) => switch (raw?.trim().toLowerCase()) {
    'enp' || 'notary' => QsignSignRole.enp,
    'witness' => QsignSignRole.witness,
    _ => QsignSignRole.principal,
  };
}

/// Where the plotting page sends the notary when its tab cannot close.
enum QsignPlotReturn {
  appointment('appointment'),
  secretary('secretary');

  const QsignPlotReturn(this.wire);

  final String wire;
}

/// What an address the QSIGN page moved to means.
enum QsignPageState {
  /// Still the QSIGN page (or a blank frame while it loads).
  onPage,

  /// The page finished and fell back to another address on the same site. Not a claim
  /// that anything was signed: the caller asks the server.
  finished,

  /// The site sent the user to sign in. The app's session was not accepted by the page.
  signInRequired,

  /// Somewhere else entirely. Not followed inside the signing view.
  elsewhere,
}

/// Builds and reads QSIGN page addresses for one web portal.
@immutable
class QsignPages {
  const QsignPages(this.portal);

  /// The pages for this build's web portal ([AppConfig.webPortalUrl]).
  factory QsignPages.forBuild() =>
      QsignPages(Uri.parse(AppConfig.webPortalUrl));

  /// The web app's origin. Its path, if any, is ignored: the QSIGN pages live at the
  /// site root.
  final Uri portal;

  Uri _page(String appointmentId, String page, Map<String, String> query) =>
      Uri(
        scheme: portal.scheme,
        host: portal.host,
        port: portal.hasPort ? portal.port : null,
        pathSegments: <String>['appointments', appointmentId, page],
        queryParameters: query,
      );

  /// `/appointments/:id/qsign-sign?documentFileId=&role=`.
  Uri sign({
    required String appointmentId,
    required String documentFileId,
    required QsignSignRole role,
  }) => _page(appointmentId, 'qsign-sign', <String, String>{
    'documentFileId': documentFileId,
    'role': role.wire,
  });

  /// `/appointments/:id/qsign-plot?documentFileId=&documentName=&returnTo=`.
  ///
  /// `returnTo` defaults to the appointment rather than the meeting: the meeting page
  /// joins the web call, which is never where the app wants the view to go.
  Uri plot({
    required String appointmentId,
    required String documentFileId,
    String? documentName,
    QsignPlotReturn returnTo = QsignPlotReturn.appointment,
  }) => _page(appointmentId, 'qsign-plot', <String, String>{
    'documentFileId': documentFileId,
    if ((documentName ?? '').trim().isNotEmpty)
      'documentName': documentName!.trim(),
    'returnTo': returnTo.wire,
  });

  /// `/ien-session`, the web's in-person workspace, resumed on [projectId].
  ///
  /// The only page that places an IEN document's fields before the session is prepared:
  /// `qsign-plot` is keyed on an appointment, which `finalize` creates and refuses to
  /// create until the fields are placed. The query is read by [storageScript], not by
  /// the web.
  Uri ienSession(String projectId) => Uri(
    scheme: portal.scheme,
    host: portal.host,
    port: portal.hasPort ? portal.port : null,
    pathSegments: const <String>['ien-session'],
    queryParameters: <String, String>{_resumeProject: projectId},
  );

  static const String _resumeProject = 'resumeProject';

  /// A same-origin address that needs no sign-in, loaded first so [storageScript] can
  /// run before the page's own code reads what it writes.
  static Uri storagePrimer(Uri page) => Uri(
    scheme: page.scheme,
    host: page.host,
    port: page.hasPort ? page.port : null,
    pathSegments: const <String>['favicon.ico'],
  );

  /// What [page] needs in `sessionStorage` before it loads, or null when nothing: the
  /// web's own "Resume" on an in-person session (`primeQuicksignProjectResume`).
  static String? storageScript(Uri page) {
    final String? id = page.queryParameters[_resumeProject];
    if (_trimmed(page.path) != '/ien-session' || id == null || id.isEmpty) {
      return null;
    }
    final String value = jsonEncode(<String, Object>{
      'projectId': id,
      'ienFromReview': true,
      'sessionMode': 'in_person',
    });
    return "sessionStorage.setItem('qlegal-quicksign-wizard-session:v2',"
        '${jsonEncode(value)});';
  }

  /// What [url] means for a view that opened [page].
  ///
  /// The page's own path (any query) is still the page. Any other path on the same
  /// origin is the page's fallback after it finished — `/appointments/:id/meeting`,
  /// `/appointments/:id`, the secretary signing page — except the sign-in pages, which
  /// mean the session was not accepted. `about:blank` and `data:`/`blob:` frames are the
  /// page loading. Everything else is somewhere else.
  static QsignPageState classify(String url, {required Uri page}) {
    final Uri? at = Uri.tryParse(url.trim());
    if (at == null) return QsignPageState.elsewhere;
    if (at.scheme == 'about' || at.scheme == 'data' || at.scheme == 'blob') {
      return QsignPageState.onPage;
    }
    if (!_sameOrigin(at, page)) return QsignPageState.elsewhere;
    final String path = _trimmed(at.path);
    if (path == _trimmed(page.path)) return QsignPageState.onPage;
    if (_signInPaths.any((String p) => path == p || path.startsWith('$p/'))) {
      return QsignPageState.signInRequired;
    }
    return QsignPageState.finished;
  }

  static const List<String> _signInPaths = <String>[
    '/login',
    '/register',
    '/sign-in',
    '/sign-up',
  ];

  static String _trimmed(String path) => path.length > 1 && path.endsWith('/')
      ? path.substring(0, path.length - 1)
      : path;

  static bool _sameOrigin(Uri a, Uri b) =>
      a.scheme.toLowerCase() == b.scheme.toLowerCase() &&
      a.host.toLowerCase() == b.host.toLowerCase() &&
      a.port == b.port;
}

/// The session cookie the QSIGN page needs to know who is signing.
@immutable
class QsignSessionCookie {
  const QsignSessionCookie({
    required this.name,
    required this.value,
    required this.domain,
  });

  final String name;
  final String value;
  final String domain;

  /// The unprefixed name Better Auth gives its session cookie.
  static const String baseName = 'better-auth.session_token';

  /// The cookie for [page], from [session], or null when there is nothing to present.
  ///
  /// The session's own `set-cookie` pair is used where the server sent one. Otherwise
  /// the bearer token stands in, which is the same signed value the cookie carries when
  /// it came from `set-auth-token`; an unsigned token is not a cookie the site accepts,
  /// so none is offered and the page asks the user to sign in instead.
  ///
  /// Over https the name gains Better Auth's `__Secure-` prefix, as the site sets it.
  static QsignSessionCookie? forPage(Session? session, Uri page) {
    if (session == null || page.host.isEmpty) return null;
    final String pair = session.sessionCookie.trim();
    final int equals = pair.indexOf('=');
    if (equals > 0 && equals < pair.length - 1) {
      return QsignSessionCookie(
        name: pair.substring(0, equals),
        value: pair.substring(equals + 1),
        domain: page.host,
      );
    }
    final String token = session.accessToken.trim();
    if (!token.contains('.')) return null;
    return QsignSessionCookie(
      name: page.scheme == 'https' ? '__Secure-$baseName' : baseName,
      value: token,
      domain: page.host,
    );
  }
}

/// The QSIGN page addresses for this build. A provider so a test can point it anywhere.
final Provider<QsignPages> qsignPagesProvider = Provider<QsignPages>(
  (Ref ref) => QsignPages.forBuild(),
);

/// The cookie that signs the QSIGN page in as the app's user, for [Uri] page.
final Provider<QsignSessionCookie? Function(Uri page)>
qsignSessionCookieProvider = Provider<QsignSessionCookie? Function(Uri page)>(
  (Ref ref) =>
      (Uri page) => QsignSessionCookie.forPage(
        ref.read(sessionControllerProvider).session,
        page,
      ),
);
