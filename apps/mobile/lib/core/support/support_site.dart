import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/support/support_sheet.dart';

/// The Notario help centre. Written-to support lives there rather than in an in-app
/// ticket form: the website owns the queue, its replies and its references, so the app
/// opens it instead of keeping a second, diverging copy of the form.
final Uri supportSiteUri = Uri.parse('https://support.notario.ph');

/// Opens [supportSiteUri] in the browser.
///
/// The same shape as [SupportDialler] so a test can watch the open without a plugin.
/// External rather than in-app: the help centre has its own sign-in and links, and a
/// browser keeps them out of the app's webviews.
final Provider<SupportDialler> supportSiteOpenerProvider =
    Provider<SupportDialler>(
      (Ref ref) =>
          (Uri uri) => launchUrl(uri, mode: LaunchMode.externalApplication),
    );
