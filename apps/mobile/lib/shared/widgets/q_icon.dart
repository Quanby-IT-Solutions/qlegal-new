import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

/// Supplied NotarioPH SVG masters, preserved under their source filenames.
abstract final class QIcons {
  static const String _root = 'assets/icons/notarioph';

  static const String add = '$_root/add.svg';
  static const String appointment = '$_root/appointment.svg';
  static const String back = '$_root/back.svg';
  static const String battery = '$_root/battery.svg';
  static const String calendar = '$_root/calendar.svg';
  static const String camera = '$_root/camera.svg';
  static const String chat = '$_root/chat.svg';
  static const String clock = '$_root/clock.svg';
  static const String close = '$_root/close.svg';
  static const String consent = '$_root/consent.svg';
  static const String delete = '$_root/delete.svg';
  static const String documents = '$_root/documents.svg';
  static const String documentsFilled = '$_root/documents_filled.svg';
  static const String download = '$_root/download.svg';
  static const String edit = '$_root/edit.svg';
  static const String email = '$_root/email.svg';
  static const String endCall = '$_root/end_call.svg';
  static const String error = '$_root/error.svg';
  static const String faceVerification = '$_root/face_verification.svg';
  static const String file = '$_root/file.svg';
  static const String filter = '$_root/filter.svg';
  static const String help = '$_root/help.svg';
  static const String home = '$_root/home.svg';
  static const String homeFilled = '$_root/home_filled.svg';
  static const String idCard = '$_root/id_card.svg';
  static const String information = '$_root/information.svg';
  static const String inviteSigner = '$_root/invite_signer.svg';
  static const String lawyer = '$_root/lawyer.svg';
  static const String liveness = '$_root/liveness.svg';
  static const String lock = '$_root/lock.svg';
  static const String microphone = '$_root/microphone.svg';
  static const String next = '$_root/next.svg';
  static const String notarizedDocument = '$_root/notarized_document.svg';
  static const String notary = '$_root/notary.svg';
  static const String notifications = '$_root/notifications.svg';
  static const String notificationsFilled = '$_root/notifications_filled.svg';
  static const String payment = '$_root/payment.svg';
  static const String phone = '$_root/phone.svg';
  static const String privacy = '$_root/privacy.svg';
  static const String profile = '$_root/profile.svg';
  static const String profileFilled = '$_root/profile_filled.svg';
  static const String receipt = '$_root/receipt.svg';
  static const String requests = '$_root/requests.svg';
  static const String requestsFilled = '$_root/requests_filled.svg';
  static const String retry = '$_root/retry.svg';
  static const String review = '$_root/review.svg';
  static const String scanDocument = '$_root/scan_document.svg';
  static const String search = '$_root/search.svg';
  static const String secureData = '$_root/secure_data.svg';
  static const String settings = '$_root/settings.svg';
  static const String share = '$_root/share.svg';
  static const String shield = '$_root/shield.svg';
  static const String shieldCheck = '$_root/shield_check.svg';
  static const String signature = '$_root/signature.svg';
  static const String signedDocument = '$_root/signed_document.svg';
  static const String speaker = '$_root/speaker.svg';
  static const String success = '$_root/success.svg';
  static const String support = '$_root/support.svg';
  static const String textSize = '$_root/text_size.svg';
  static const String trackStatus = '$_root/track_status.svg';
  static const String upload = '$_root/upload.svg';
  static const String vibration = '$_root/vibration.svg';
  static const String videoSession = '$_root/video_session.svg';
  static const String warning = '$_root/warning.svg';

  /// Compatibility name used by existing notarial-domain call sites.
  static const String notarialSeal = notary;

  /// Every icon in the set, for the test that asserts each is bundled and parses.
  static const List<String> all = <String>[
    add,
    appointment,
    back,
    battery,
    calendar,
    camera,
    chat,
    clock,
    close,
    consent,
    delete,
    documents,
    documentsFilled,
    download,
    edit,
    email,
    endCall,
    error,
    faceVerification,
    file,
    filter,
    help,
    home,
    homeFilled,
    idCard,
    information,
    inviteSigner,
    lawyer,
    liveness,
    lock,
    microphone,
    next,
    notarizedDocument,
    notary,
    notifications,
    notificationsFilled,
    payment,
    phone,
    privacy,
    profile,
    profileFilled,
    receipt,
    requests,
    requestsFilled,
    retry,
    review,
    scanDocument,
    search,
    secureData,
    settings,
    share,
    shield,
    shieldCheck,
    signature,
    signedDocument,
    speaker,
    success,
    support,
    textSize,
    trackStatus,
    upload,
    vibration,
    videoSession,
    warning,
  ];

  /// Masters whose multiple source paints carry intentional meaning.
  static const Set<String> multicolor = <String>{
    add,
    documentsFilled,
    endCall,
    error,
    homeFilled,
    information,
    liveness,
    notificationsFilled,
    profileFilled,
    requestsFilled,
    success,
    trackStatus,
    warning,
  };

  static const Map<String, QNavigationIconPair> navigation =
      <String, QNavigationIconPair>{
        'home': QNavigationIconPair(outline: home, filled: homeFilled),
        'documents': QNavigationIconPair(
          outline: documents,
          filled: documentsFilled,
        ),
        'notifications': QNavigationIconPair(
          outline: notifications,
          filled: notificationsFilled,
        ),
        'help': QNavigationIconPair(outline: help, filled: help),
      };

  /// Universal fallbacks keep controls visible if an asset bundle is incomplete.
  static const Map<String, IconData> platformFallbacks = <String, IconData>{
    home: Icons.home_outlined,
    homeFilled: Icons.home,
    documents: Icons.description_outlined,
    documentsFilled: Icons.description,
    notifications: Icons.notifications_outlined,
    notificationsFilled: Icons.notifications,
    help: Icons.help_outline,
    notary: Icons.verified_outlined,
    signedDocument: Icons.description_outlined,
  };
}

@immutable
class QNavigationIconPair {
  const QNavigationIconPair({required this.outline, required this.filled});

  final String outline;
  final String filled;
}

/// Draws a [QIcons] asset with the same rules a Material `Icon` follows.
///
/// **Inherits from `IconTheme`, deliberately.** Size and colour come from the ambient theme
/// exactly as they do for `Icon`, which is what lets one of these sit inside `QCard`'s hero
/// surface — that card sets an `IconTheme` of white because its gradient is fixed while the
/// scheme is not, and an icon that took its colour from `colorScheme` instead would repeat
/// `WN-135` in a new place.
class QIcon extends StatelessWidget {
  const QIcon(
    this.asset, {
    super.key,
    this.size,
    this.color,
    this.semanticLabel,
  });

  final String asset;
  final double? size;
  final Color? color;

  /// **Null means decorative** (DES-11, SF-30), which is the common case: these sit beside
  /// a label that already says what the row is, and announcing both says it twice.
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final IconThemeData ambient = IconTheme.of(context);
    final double resolved = size ?? ambient.size ?? 24;
    final Color resolvedColor =
        color ?? ambient.color ?? Theme.of(context).colorScheme.onSurface;

    return SvgPicture.asset(
      asset,
      width: resolved,
      height: resolved,
      colorFilter: QIcons.multicolor.contains(asset)
          ? null
          : ColorFilter.mode(resolvedColor, BlendMode.srcIn),
      errorBuilder:
          (BuildContext context, Object error, StackTrace stackTrace) {
            final IconData? fallback = QIcons.platformFallbacks[asset];
            return fallback == null
                ? SizedBox.square(dimension: resolved)
                : Icon(fallback, size: resolved, color: resolvedColor);
          },
      semanticsLabel: semanticLabel,
      excludeFromSemantics: semanticLabel == null,
    );
  }
}
