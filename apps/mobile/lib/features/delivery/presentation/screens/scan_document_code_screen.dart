import 'dart:async';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/domain/document_code_scan.dart';
import 'package:mobile/features/delivery/domain/enp_commission_status.dart';
import 'package:mobile/features/delivery/domain/qr_scan_target.dart';
import 'package:mobile/features/session/domain/signing_scan.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:permission_handler/permission_handler.dart' as ph;

/// Reading the QR on a sealed notarized document (`WN-254`).
///
/// **The QR is how a notarized document is meant to be checked.** It is printed on the
/// instrument precisely so nobody has to transcribe a vault code, and this product's user
/// is the one least able to transcribe one accurately — a verification that fails because
/// a character was misread says something alarming about a document that is perfectly
/// good.
///
/// It answers with the **code**, not a verdict: `documentCodeFromScan` unpacks whatever
/// the QR holds, and the caller runs the same `POST /verify/document` a typed reference
/// runs. One route, one verdict, one place that decides what "verified" means.
///
/// **The typed field is an equal path, not a lesser one** (SF-14, SF-30). Aiming a phone
/// at a square is a visual, two-handed act; the control that leaves here for the keyboard
/// is on screen from the start rather than offered after a failure.
/// Picks a photo from the gallery and answers its file path, or null when none was picked.
typedef GalleryImagePicker = Future<String?> Function();

/// Reads the QR codes in the photo at a path. Null or no barcodes: none was found.
typedef GalleryQrDecoder = Future<BarcodeCapture?> Function(String path);

class ScanDocumentCodeScreen extends StatefulWidget {
  const ScanDocumentCodeScreen({
    super.key,
    required this.onCode,
    this.onTypeInstead,
    required this.onBack,
    this.onCommission,
    this.onEnpClientInvite,
    this.onSigningScan,
    this.signingApiBase,
    this.previewBuilder,
    this.captures,
    this.onOpenSettings,
    this.onAppLink,
    this.onOtherContent,
    this.isAppRoute,
    this.appLinkHosts,
    this.pickGalleryImage,
    this.decodeGalleryImage,
  });

  /// Picks the photo for "Upload from gallery". Null uses image_picker's gallery.
  final GalleryImagePicker? pickGalleryImage;

  /// Reads the QR in that photo. Null uses mobile_scanner's `analyzeImage`; tests pass
  /// their own, because the platform decoder has no channel in a widget test.
  final GalleryQrDecoder? decodeGalleryImage;

  /// Called once, with the in-app location of a notario.ph link the app has a route for
  /// (client home redesign). Null keeps the scanner a document reader, as before.
  final ValueChanged<String>? onAppLink;

  /// Called once, with a QR that is neither a QLegal code nor a link the app opens: shown
  /// as it is on an in-app page. Null keeps such a QR "unreadable", as before.
  final ValueChanged<String>? onOtherContent;

  /// Whether the app has a route for a path. Required with [onAppLink].
  final bool Function(String path)? isAppRoute;

  /// The hosts whose links open in the app. Null reads [notarioLinkHosts].
  final Set<String>? appLinkHosts;

  /// Called once, with the code read out of the QR.
  final ValueChanged<String> onCode;

  /// Called once, when the QR was the seal's commission link rather than a document.
  ///
  /// **A sealed instrument carries both.** `build-doconchain-document-stamp.ts` stamps
  /// `…/verify/enp-commission?commission=…&roll=…` into the seal, so a user aiming at the
  /// page may well hit that square — and it is not a mis-scan, it is the other half of the
  /// same verification. Null leaves such a QR unreadable, which is what callers that have
  /// no commission destination should say.
  final ValueChanged<EnpCommissionRef>? onCommission;

  /// Called once, when the QR was an independent notary's client invite.
  ///
  /// Web's `/join/enp/<token>`, which an ENP generates from their dashboard so clients can
  /// send documents straight to them. Null where the caller has no invite destination —
  /// the document check, for instance, which cannot act on one.
  final ValueChanged<String>? onEnpClientInvite;

  /// Called once, when the QR was a notary's signing link (IEN-5, PAL-137).
  ///
  /// `…/appointments/{id}/ien-sign` or `…/enb-sign` on this app's own host. A link of that
  /// shape from any other host is refused here and never reaches the document reader, which
  /// would take its last path segment for a vault code. Null leaves such links unread, as
  /// for the document check, which cannot act on one.
  final ValueChanged<SigningScan>? onSigningScan;

  /// The host a signing link must belong to. Null reads the configured API host.
  final Uri? signingApiBase;

  /// Stands in for the camera's detections, so a test can aim the screen at a payload.
  /// Used with [previewBuilder]; nothing in the app passes it.
  @visibleForTesting
  final Stream<BarcodeCapture>? captures;

  /// Builds the live camera, or stands in for it.
  ///
  /// **The screen owns everything around the camera**, which is how `IdCaptureScreen`
  /// already treats its provider's SDK. `MobileScanner` needs platform channels, and the
  /// design pack renders every published route in a widget test where there are none — so
  /// a route with a camera in it could not be drawn at all. Null builds the real scanner;
  /// nothing else in the app passes this.
  final WidgetBuilder? previewBuilder;

  /// Opens this app's page in the phone's Settings after a camera denial. Null uses the
  /// system call; tests pass their own.
  final Future<bool> Function()? onOpenSettings;

  /// Leaves for the keyboard. The SF-14 equivalent, offered from the start.
  ///
  /// Null offers "Upload from gallery" instead (client home redesign, the general Scan
  /// QR entry): the photo is read exactly as the camera's frames are.
  final VoidCallback? onTypeInstead;

  final VoidCallback onBack;

  @override
  State<ScanDocumentCodeScreen> createState() => _ScanDocumentCodeScreenState();
}

class _ScanDocumentCodeScreenState extends State<ScanDocumentCodeScreen> {
  /// The scanner reported it cannot run. Set from its error builder after the frame,
  /// because a builder must not change state while building.
  bool _cameraFailed = false;

  void _noteCameraFailed() {
    if (_cameraFailed) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && !_cameraFailed) setState(() => _cameraFailed = true);
    });
  }

  /// Null when a [ScanDocumentCodeScreen.previewBuilder] stands in for the camera:
  /// constructing a controller there would reach for the same absent platform channels
  /// the stand-in exists to avoid.
  late final MobileScannerController? _controller =
      widget.previewBuilder != null
      ? null
      : MobileScannerController(
          // One format, because one is what is on the document. Narrowing it keeps the
          // detector off barcodes the user did not mean to scan.
          formats: const <BarcodeFormat>[BarcodeFormat.qrCode],
          detectionSpeed: DetectionSpeed.noDuplicates,
        );

  /// Set once a code has been handed over.
  ///
  /// **The camera keeps firing after the first read.** `onDetect` is a stream, not a
  /// question, and without this the same QR reports several times — pushing the verdict
  /// screen once per frame and running the check against a rate-limited route.
  bool _handled = false;

  /// A QR that carried no document code, or a camera that would not open.
  String? _problem;

  StreamSubscription<BarcodeCapture>? _test;

  @override
  void initState() {
    super.initState();
    _test = widget.captures?.listen(_onDetect);
  }

  @override
  void dispose() {
    unawaited(_test?.cancel());
    final MobileScannerController? controller = _controller;
    if (controller != null) unawaited(controller.dispose());
    super.dispose();
  }

  void _onDetect(BarcodeCapture capture) {
    if (_handled) return;
    for (final Barcode barcode in capture.barcodes) {
      // **A notary's signing code first.** It is an appointment link whose last path
      // segment the document reader would otherwise hand to `POST /verify/document`.
      final ValueChanged<SigningScan>? onSigning = widget.onSigningScan;
      if (onSigning != null) {
        final SigningScanResult signing = signingScanFrom(
          barcode.rawValue,
          apiBase: widget.signingApiBase ?? Uri.parse(ApiConstants.baseUrl),
        );
        if (signing is SigningScanAccepted) {
          _handled = true;
          onSigning(signing.scan);
          return;
        }
        if (signing is SigningScanRefused) {
          _refuse(context.l10n.scanSigningRefused);
          return;
        }
      }

      // **The commission link first.** It is a verification URL, so the document reader
      // would otherwise take its last path segment for a vault code — which is how
      // scanning the seal on a genuine document used to produce "not verified".
      final EnpCommissionRef? commission = enpCommissionFromScan(
        barcode.rawValue,
      );
      final ValueChanged<EnpCommissionRef>? onCommission = widget.onCommission;
      if (commission != null && onCommission != null) {
        _handled = true;
        onCommission(commission);
        return;
      }

      // Same reason the commission link goes first: this is a verification-shaped URL
      // whose last path segment is a *token*, and the document reader would hand that
      // token to `POST /verify/document` as a vault code.
      final String? invite = enpClientInviteTokenFromScan(barcode.rawValue);
      final ValueChanged<String>? onInvite = widget.onEnpClientInvite;
      if (invite != null && onInvite != null) {
        _handled = true;
        onInvite(invite);
        return;
      }

      // Client home redesign: notario.ph links open in the app, and anything that is not
      // a QLegal code is shown as it is, instead of being read as a vault code.
      final ValueChanged<String>? onAppLink = widget.onAppLink;
      final ValueChanged<String>? onOther = widget.onOtherContent;
      if (onAppLink != null || onOther != null) {
        final QrScanTarget? target = qrScanTarget(
          barcode.rawValue,
          hosts: widget.appLinkHosts ?? notarioLinkHosts(),
          isAppRoute: widget.isAppRoute ?? (_) => false,
        );
        if (target is QrAppLink && onAppLink != null) {
          _handled = true;
          onAppLink(target.location);
          return;
        }
        if (target is QrOtherContent && onOther != null) {
          _handled = true;
          onOther(target.content);
          return;
        }
      }

      final String? code = documentCodeFromScan(barcode.rawValue);
      if (code == null) continue;
      _handled = true;
      widget.onCode(code);
      return;
    }
    // Something was read and it was not a document. Said out loud rather than left to look
    // like a camera that is not working — and **not** phrased as a failed verification,
    // because the document may be perfectly good and the wrong square was scanned.
    final AppL10n l10n = context.l10n;
    if (_problem == null && capture.barcodes.isNotEmpty) {
      setState(() => _problem = l10n.verifyScanUnreadable);
      QSemantics.announce(context, l10n.verifyScanUnreadable);
    }
  }

  bool _picking = false;

  static Future<String?> _pickFromGallery() async {
    try {
      final XFile? file = await ImagePicker().pickImage(
        source: ImageSource.gallery,
      );
      return file?.path;
    } on Exception {
      return null;
    }
  }

  Future<BarcodeCapture?> _decode(String path) async {
    final MobileScannerController? live = _controller;
    final MobileScannerController reader =
        live ??
        MobileScannerController(
          autoStart: false,
          formats: const <BarcodeFormat>[BarcodeFormat.qrCode],
        );
    try {
      return await reader.analyzeImage(
        path,
        formats: const <BarcodeFormat>[BarcodeFormat.qrCode],
      );
    } finally {
      if (live == null) unawaited(reader.dispose());
    }
  }

  /// "Upload from gallery": a photo of a QR goes through the same handling as a scan.
  Future<void> _uploadFromGallery() async {
    if (_handled || _picking) return;
    _picking = true;
    try {
      final String? path =
          await (widget.pickGalleryImage ?? _pickFromGallery)();
      if (path == null || !mounted) return;
      BarcodeCapture? capture;
      try {
        capture = await (widget.decodeGalleryImage ?? _decode)(path);
      } on Object {
        capture = null;
      }
      if (!mounted) return;
      final bool found =
          capture != null &&
          capture.barcodes.any(
            (Barcode b) => (b.rawValue ?? '').trim().isNotEmpty,
          );
      if (!found) {
        _refuse(context.l10n.scanGalleryNoQr);
        return;
      }
      setState(() => _problem = null);
      _onDetect(capture);
    } finally {
      _picking = false;
    }
  }

  void _refuse(String message) {
    if (_problem == message) return;
    setState(() => _problem = message);
    QSemantics.announce(context, message);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Material(
      type: MaterialType.transparency,
      child: SafeArea(
        child: Padding(
          padding: AppLayout.pagePadding,
          child: QReadableWidth(
            child: LayoutBuilder(
              builder: (BuildContext context, BoxConstraints page) => Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  QBackControl(
                    label: l10n.commonBack,
                    onPressed: widget.onBack,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  // Capped and scrolling, so large text cannot take the camera's height: at
                  // 200% on a small phone the viewfinder below had none left.
                  ConstrainedBox(
                    constraints: BoxConstraints(
                      maxHeight: page.maxHeight * 0.3,
                    ),
                    child: SingleChildScrollView(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: <Widget>[
                          Semantics(
                            header: true,
                            child: Text(
                              widget.onEnpClientInvite == null
                                  ? l10n.verifyScanTitle
                                  : l10n.scanTitle,
                              style: theme.textTheme.headlineMedium,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xs),
                          Text(
                            // The general entry reads any QLegal QR, so it says so; opened
                            // from the document check it is still about a document.
                            widget.onEnpClientInvite == null
                                ? l10n.verifyScanInstruction
                                : l10n.scanInstruction,
                            style: theme.textTheme.bodyMedium,
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),

                  Expanded(
                    key: const Key('scan-viewfinder'),
                    child: ClipRRect(
                      borderRadius: AppRadius.mdAll,
                      child: Semantics(
                        // A live camera feed, announced as an image with a purpose rather
                        // than left as an unlabelled surface. The usable path for a
                        // screen-reader user is the control below it. **Not once the
                        // camera has failed** (MQA-13): "Point your camera" was read over
                        // the message saying it cannot open.
                        image: !_cameraFailed,
                        label: _cameraFailed
                            ? null
                            : l10n.verifyScanInstruction,
                        child:
                            widget.previewBuilder?.call(context) ??
                            MobileScanner(
                              controller: _controller!,
                              onDetect: _onDetect,
                              // The plugin's own failure surface would be an untranslated
                              // sentence over a black rectangle (FR-GEN-05).
                              errorBuilder:
                                  (
                                    BuildContext context,
                                    MobileScannerException error,
                                  ) {
                                    _noteCameraFailed();
                                    return ScanCameraUnavailable(
                                      permissionDenied:
                                          error.errorCode ==
                                          MobileScannerErrorCode
                                              .permissionDenied,
                                      onOpenSettings:
                                          widget.onOpenSettings ??
                                          ph.openAppSettings,
                                    );
                                  },
                            ),
                      ),
                    ),
                  ),

                  if (_problem case final String problem?) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    Semantics(
                      liveRegion: true,
                      child: Text(
                        problem,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: theme.colorScheme.error,
                        ),
                        textAlign: TextAlign.center,
                      ),
                    ),
                  ],

                  const SizedBox(height: AppSpacing.md),
                  if (widget.onTypeInstead case final VoidCallback typeInstead?)
                    QButton.secondary(
                      label: l10n.verifyScanTypeInstead,
                      icon: Icons.keyboard_outlined,
                      onPressed: typeInstead,
                      analyticsAction: 'verify_scan_type_instead',
                    )
                  else
                    Center(
                      child: _GalleryPill(
                        label: l10n.scanUploadFromGallery,
                        onPressed: () => unawaited(_uploadFromGallery()),
                      ),
                    ),
                  const SizedBox(height: AppSpacing.md),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// "Upload from gallery": a white pill with an image icon.
class _GalleryPill extends StatelessWidget {
  const _GalleryPill({required this.label, required this.onPressed});

  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Material(
      color: theme.colorScheme.surface,
      shape: StadiumBorder(
        side: BorderSide(color: theme.colorScheme.outlineVariant),
      ),
      elevation: 1,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: const Key('scan-upload-from-gallery'),
        onTap: onPressed,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 48),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Icon(
                  Icons.image_outlined,
                  size: 20,
                  color: theme.colorScheme.onSurface,
                ),
                const SizedBox(width: 8),
                Flexible(
                  child: Text(
                    label,
                    style: theme.textTheme.titleSmall?.copyWith(
                      color: theme.colorScheme.onSurface,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// What the viewfinder shows when the camera cannot run.
///
/// **A denial gets a way back** (MQA-13, iOS `1106-55`). iOS asks once; after "Don't
/// Allow" the only route to the camera is the app's page in Settings, so that page is
/// offered. A missing or broken camera has nothing to switch on and keeps the plain line.
class ScanCameraUnavailable extends StatelessWidget {
  const ScanCameraUnavailable({
    super.key,
    required this.permissionDenied,
    required this.onOpenSettings,
  });

  final bool permissionDenied;
  final Future<bool> Function() onOpenSettings;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    return Center(
      child: SingleChildScrollView(
        padding: AppLayout.pagePadding,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(
              permissionDenied
                  ? l10n.verifyScanCameraOff
                  : l10n.verifyScanNoCamera,
              textAlign: TextAlign.center,
              style: theme.textTheme.bodyLarge,
            ),
            if (permissionDenied) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              QButton.secondary(
                label: l10n.verifyScanOpenSettings,
                onPressed: onOpenSettings,
                analyticsAction: 'verify_scan_open_settings',
              ),
            ],
          ],
        ),
      ),
    );
  }
}
