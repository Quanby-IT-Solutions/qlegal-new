import 'package:flutter/services.dart';

import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/features/session/data/qsign_pages.dart';

/// The Android half of presenting the app's session to the QSIGN web view.
///
/// `webview_flutter_android` 4.14.1 hands `CookieManager.setCookie` the cookie's bare
/// domain as its URL, which is not a URL, and writes only `name=value; path=/`. Android
/// therefore rejected the session cookie without saying so, and over https it would have
/// rejected a `__Secure-` cookie with no `Secure` attribute anyway. The native side
/// (`MainActivity`) sets the cookie with a real URL and the attributes it needs.
const MethodChannel androidSigningCookieChannel = MethodChannel(
  'ph.qlegal.mobile/webview_cookies',
);

/// The URL the cookie is set for: the page's origin, with a trailing slash.
String androidSigningCookieUrl(Uri page) => '${page.scheme}://${page.host}/';

/// The `Set-Cookie`-style string for [cookie] on [page], with the value as stored.
///
/// `Secure` is added over https, which a `__Secure-` prefixed name requires.
String androidSigningCookieString(QsignSessionCookie cookie, Uri page) {
  final String base = '${cookie.name}=${cookie.value}; Path=/; SameSite=Lax';
  return page.scheme == 'https' ? '$base; Secure' : base;
}

/// Sets [cookie] for [page] through the native cookie manager.
///
/// Returns whether Android accepted it. A refusal or a failure is logged through
/// [QDiagnostics] without the cookie's value, and leaves the page to ask for sign-in.
Future<bool> setAndroidSigningCookie(
  QsignSessionCookie cookie,
  Uri page, {
  MethodChannel channel = androidSigningCookieChannel,
}) async {
  try {
    final bool? ok = await channel
        .invokeMethod<bool>('setSessionCookie', <String, String>{
          'url': androidSigningCookieUrl(page),
          'cookie': androidSigningCookieString(cookie, page),
        });
    if (ok != true) {
      QDiagnostics.debugPrint(
        '[signing] Android did not accept the session cookie',
      );
      return false;
    }
    return true;
  } on Object catch (error) {
    // The type only: a platform error's message could quote what was sent.
    QDiagnostics.debugPrint(
      '[signing] could not present the session (${error.runtimeType})',
    );
    return false;
  }
}
