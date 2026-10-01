import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:url_launcher/url_launcher.dart';

part 'hosted_check_opener.g.dart';

/// Opens the identity provider's hosted page in the device browser.
///
/// **A seam, for the same reason and in the same shape as `supportDialler`.** The hosted
/// flow is the one part of the identity check this app does not run, and every defect in it
/// so far has been in the handover rather than in either side of it — so the handover is
/// the part a test can substitute.
///
/// Lives here rather than with the session lobby, which declared it first (`WN-191`): the
/// daily check needs the same seam, and leaving it on the lobby route would have made the
/// lobby and the controller import each other.
typedef HostedCheckOpener = Future<bool> Function(Uri uri, {LaunchMode mode});

@Riverpod(keepAlive: true)
HostedCheckOpener hostedCheckOpener(Ref ref) => launchUrl;
