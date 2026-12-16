import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_client.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_strings.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_widgets.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Platform channel for screen brightness while the invite QR is shown.
/// Handled natively in MainActivity / AppDelegate (`raise` / `restore`).
const MethodChannel enpBrightnessChannel = MethodChannel(
  'ph.notario/screen_brightness',
);

/// The notary's client invite QR (spec §4.13): a full-screen QR card for
/// `GET /enp/client-join-link`, Share link, and the screen kept awake with the brightness
/// raised while it is shown (both restored on leaving).
class EnpInviteQrScreen extends ConsumerStatefulWidget {
  const EnpInviteQrScreen({super.key});

  @override
  ConsumerState<EnpInviteQrScreen> createState() => _EnpInviteQrScreenState();
}

class _EnpInviteQrScreenState extends ConsumerState<EnpInviteQrScreen> {
  AppL10n get l10n => context.l10n;

  @override
  void initState() {
    super.initState();
    _raise();
  }

  @override
  void dispose() {
    _restore();
    super.dispose();
  }

  Future<void> _raise() async {
    try {
      await WakelockPlus.enable();
    } catch (_) {}
    try {
      await enpBrightnessChannel.invokeMethod<void>('raise');
    } catch (_) {}
  }

  Future<void> _restore() async {
    try {
      await WakelockPlus.disable();
    } catch (_) {}
    try {
      await enpBrightnessChannel.invokeMethod<void>('restore');
    } catch (_) {}
  }

  Future<void> _share(EnpClientInviteLink link) => SharePlus.instance.share(
    ShareParams(
      text: EnpToolsStrings.inviteShareText(l10n, link.displayName, link.inviteUrl),
    ),
  );

  Future<void> _copy(EnpClientInviteLink link) async {
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    await Clipboard.setData(ClipboardData(text: link.inviteUrl));
    messenger.showSnackBar(
      SnackBar(content: Text(EnpToolsStrings.inviteCopied(l10n))),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final AsyncValue<EnpClientInviteLink> link = ref.watch(
      enpClientInviteLinkProvider,
    );
    return EnpToolsScaffold(
      title: context.l10n.enpInviteQrTitle,
      body: link.when(
        loading: () => const Center(
          child: CircularProgressIndicator(key: Key('enp-invite-loading')),
        ),
        error: (Object e, _) => EnpToolsError(
          error: e,
          onRetry: () async => ref.invalidate(enpClientInviteLinkProvider),
        ),
        data: (EnpClientInviteLink l) => l.inviteUrl.isEmpty
            ? EnpToolsEmpty(
                key: const Key('enp-invite-empty'),
                icon: Icons.qr_code_2,
                title: EnpToolsStrings.inviteLoadFailed(l10n),
                actionLabel: EnpToolsStrings.retry(l10n),
                onAction: () async =>
                    ref.invalidate(enpClientInviteLinkProvider),
              )
            : _content(context, l),
      ),
    );
  }

  Widget _content(BuildContext context, EnpClientInviteLink l) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    return ListView(
      padding: enpToolsPagePadding,
      children: <Widget>[
        QSoftCard(
          key: const Key('enp-invite-card'),
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Column(
            children: <Widget>[
              Text(
                l.displayName,
                textAlign: TextAlign.center,
                style: theme.textTheme.titleLarge?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: AppSpacing.xxs),
              Text(
                EnpToolsStrings.inviteIntro(l10n),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: AppSpacing.md),
              Semantics(
                image: true,
                label: EnpToolsStrings.inviteQrLabel(l10n, l.displayName),
                child: LayoutBuilder(
                  builder: (BuildContext context, BoxConstraints c) =>
                      EnpInviteQrCode(
                        key: const Key('enp-invite-qr'),
                        data: l.inviteUrl,
                        size: c.maxWidth.clamp(200, 360).toDouble(),
                      ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        QButton.primary(
          key: const Key('enp-invite-share'),
          label: EnpToolsStrings.inviteShare(l10n),
          icon: Icons.ios_share,
          onPressed: () => _share(l),
        ),
        const SizedBox(height: AppSpacing.xs),
        QButton.secondary(
          key: const Key('enp-invite-copy'),
          label: EnpToolsStrings.inviteCopy(l10n),
          icon: Icons.copy_outlined,
          onPressed: () => _copy(l),
        ),
      ],
    );
  }
}

/// The QR itself: black on white at full contrast, wrapped so the encoded [data] is a
/// public field a test can compare to the link.
class EnpInviteQrCode extends StatelessWidget {
  const EnpInviteQrCode({super.key, required this.data, required this.size});

  final String data;
  final double size;

  @override
  Widget build(BuildContext context) => QrImageView(
    data: data,
    size: size,
    backgroundColor: AppPalette.white,
    eyeStyle: const QrEyeStyle(
      eyeShape: QrEyeShape.square,
      color: AppSemanticColors.scanInk,
    ),
    dataModuleStyle: const QrDataModuleStyle(
      dataModuleShape: QrDataModuleShape.square,
      color: AppSemanticColors.scanInk,
    ),
    padding: const EdgeInsets.all(AppSpacing.md),
  );
}
