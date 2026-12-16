import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/shared/widgets/q_screen_header.dart';
import 'package:mobile/shared/widgets/q_single_tap.dart';

/// Client home redesign: the brand blue of the Book sheet's cover.
const Color kClientHomeBrandBlue = Color(0xFF1E5BD8);

/// Light grey of the round top-bar buttons.
const Color kClientHomeRoundButton = Color(0xFFF1F3F7);

const Color _onlineGreen = Color(0xFF22C55E);

/// The API origin photo paths are resolved against.
String _apiOrigin() {
  final Uri? base = Uri.tryParse(ApiConstants.baseUrl);
  return base == null || !base.hasScheme ? '' : base.origin;
}

/// A round photo with the initials behind it, and a small green dot at the bottom right
/// when the directory says the person is online.
class DirectoryAvatar extends StatelessWidget {
  const DirectoryAvatar({
    super.key,
    required this.person,
    required this.size,
    this.ring = false,
  });

  final NotaryOption person;
  final double size;

  /// A white ring around the photo, for the Book sheet's cover.
  final bool ring;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final String? photo = person.photoUri(_apiOrigin());
    final Widget initials = Center(
      child: Text(
        QScreenHeader.initialsFrom(person.fullName) ?? '?',
        style: theme.textTheme.titleMedium?.copyWith(
          color: AppPalette.royalBlue,
          fontWeight: FontWeight.w700,
          fontSize: size * 0.32,
        ),
      ),
    );
    final double dot = (size * 0.2).clamp(10, 18);
    return SizedBox.square(
      dimension: size,
      child: Stack(
        clipBehavior: Clip.none,
        children: <Widget>[
          Container(
            width: size,
            height: size,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: AppPalette.lightBlue,
              border: ring
                  ? Border.all(color: AppPalette.white, width: 4)
                  : null,
            ),
            child: ClipOval(
              child: photo == null
                  ? initials
                  : Image.network(
                      photo,
                      key: const Key('directory-avatar-photo'),
                      fit: BoxFit.cover,
                      width: size,
                      height: size,
                      errorBuilder: (_, _, _) => initials,
                    ),
            ),
          ),
          if (person.isOnline)
            Positioned(
              right: size * 0.04,
              bottom: size * 0.04,
              child: Semantics(
                label: context.l10n.directoryOnline,
                child: Container(
                  key: const Key('directory-online-dot'),
                  width: dot,
                  height: dot,
                  decoration: BoxDecoration(
                    color: _onlineGreen,
                    shape: BoxShape.circle,
                    border: Border.all(color: AppPalette.white, width: 2),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// A small rounded chip.
class DirectoryChip extends StatelessWidget {
  const DirectoryChip({
    super.key,
    required this.label,
    this.fill = AppPalette.warmGray,
    this.ink = AppPalette.darkGray,
    this.icon,
  });

  final String label;
  final Color fill;
  final Color ink;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: fill,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          if (icon != null) ...<Widget>[
            Icon(icon, size: 12, color: ink),
            const SizedBox(width: 3),
          ],
          Flexible(
            child: Text(
              label,
              style: theme.textTheme.labelSmall?.copyWith(
                color: ink,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// "ENP" in the success green, or "Lawyer" in the warning orange.
class DirectoryRoleChip extends StatelessWidget {
  const DirectoryRoleChip({super.key, required this.person});

  final NotaryOption person;

  @override
  Widget build(BuildContext context) =>
      DirectoryRolePill(isLawyer: person.isLawyer);
}

/// The role pill on its own, for a person who is not a directory entry (an ENP's client
/// invite carries a name and a photo, not a [NotaryOption]).
class DirectoryRolePill extends StatelessWidget {
  const DirectoryRolePill({super.key, required this.isLawyer});

  final bool isLawyer;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return isLawyer
        ? DirectoryChip(
            key: const Key('directory-role-lawyer'),
            label: l10n.directoryRoleLawyer,
            fill: AppSemanticColors.warningContainer,
            ink: AppSemanticColors.warning,
          )
        : DirectoryChip(
            key: const Key('directory-role-enp'),
            label: l10n.directoryRoleEnp,
            fill: AppSemanticColors.successContainer,
            ink: AppSemanticColors.success,
          );
  }
}

/// The city with a pin. Nothing when the directory has no city.
class DirectoryCityChip extends StatelessWidget {
  const DirectoryCityChip({super.key, required this.city});

  final String city;

  @override
  Widget build(BuildContext context) => city.trim().isEmpty
      ? const SizedBox.shrink()
      : DirectoryChip(
          key: const Key('directory-city'),
          label: city.trim(),
          icon: Icons.location_on_outlined,
        );
}

/// The specialization chips, [max] of them and "+N" for the rest.
class DirectorySpecializationChips extends StatelessWidget {
  const DirectorySpecializationChips({
    super.key,
    required this.specializations,
    this.max = 2,
    this.outlined = false,
  });

  final List<String> specializations;
  final int max;

  /// Outline chips (the Book sheet) instead of filled ones (the cards).
  final bool outlined;

  @override
  Widget build(BuildContext context) {
    if (specializations.isEmpty) return const SizedBox.shrink();
    final int rest = specializations.length - max;
    Widget chip(String label, {Key? key}) => outlined
        ? Container(
            key: key,
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(
              color: AppPalette.lightBlue,
              borderRadius: BorderRadius.circular(999),
            ),
            child: Text(
              label,
              style: Theme.of(context).textTheme.labelSmall?.copyWith(
                color: AppPalette.royalBlue,
                fontWeight: FontWeight.w600,
              ),
            ),
          )
        : DirectoryChip(key: key, label: label);
    return Wrap(
      spacing: 6,
      runSpacing: 6,
      children: <Widget>[
        for (final String s in specializations.take(max)) chip(s),
        if (rest > 0)
          chip(
            context.l10n.directoryMoreCount(rest),
            key: const Key('directory-more-specializations'),
          ),
      ],
    );
  }
}

/// The wide pill Book button at the bottom centre of a card.
class DirectoryBookButton extends StatelessWidget {
  const DirectoryBookButton({super.key, required this.onPressed});

  final FutureOr<void> Function()? onPressed;

  @override
  Widget build(BuildContext context) => SizedBox(
    width: double.infinity,
    // Guarded: Book opens a sheet, and a double tap must not open two.
    child: QSingleTap(
      action: onPressed,
      builder: (BuildContext context, VoidCallback? activate) => FilledButton(
        key: const Key('directory-book'),
        onPressed: activate,
        style: FilledButton.styleFrom(
          shape: const StadiumBorder(),
          minimumSize: const Size(0, 40),
          padding: const EdgeInsets.symmetric(horizontal: 16),
        ),
        child: Text(context.l10n.directoryBook),
      ),
    ),
  );
}

/// Home's "Our ENPs" carousel card (Vencent's approved carousel): a landscape photo (or
/// an initials tile) with the role badge overlapping its bottom-left edge and an online
/// dot at its top right, then the name and a plain "Book now" line. No card background
/// or border. The whole card is one tap target that opens the Book sheet.
class HomeEnpCard extends StatefulWidget {
  const HomeEnpCard({
    super.key,
    required this.person,
    required this.onBook,
    this.width = defaultWidth,
  });

  final NotaryOption person;
  final FutureOr<void> Function() onBook;

  /// Used when the card is laid out on its own.
  static const double defaultWidth = 150;

  final double width;

  /// Gap between cards in Home's row.
  static const double gap = 12;

  static const double imageRadius = 16;

  /// Landscape image, 4:3.
  static const double imageAspect = 4 / 3;

  /// Home's row: about 2.5 cards across the space right of the 20px left margin, so the
  /// third card peeks in.
  static double widthForScreen(double screenWidth) =>
      ((screenWidth - 20 - 2 * gap) / 2.5).clamp(120.0, 180.0);

  @override
  State<HomeEnpCard> createState() => _HomeEnpCardState();
}

class _HomeEnpCardState extends State<HomeEnpCard> {
  bool _pressed = false;

  void _setPressed(bool value) {
    if (_pressed != value) setState(() => _pressed = value);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final NotaryOption person = widget.person;
    final double width = widget.width;
    final double imageHeight = width / HomeEnpCard.imageAspect;
    final String role = person.isLawyer
        ? l10n.directoryRoleLawyer
        : l10n.directoryRoleEnp;
    String label = l10n.clientHomeBookPerson(person.fullName, role);
    if (person.isOnline) label = '$label, ${l10n.directoryOnline}';
    return Semantics(
      button: true,
      label: label,
      excludeSemantics: true,
      onTap: () => widget.onBook(),
      child: QSingleTap(
        action: () => widget.onBook(),
        builder: (BuildContext context, VoidCallback? activate) =>
            GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: activate,
              onTapDown: (_) => _setPressed(true),
              onTapUp: (_) => _setPressed(false),
              onTapCancel: () => _setPressed(false),
              child: AnimatedScale(
                scale: _pressed ? 0.97 : 1,
                duration: const Duration(milliseconds: 100),
                curve: Curves.easeOut,
                child: SizedBox(
                  width: width,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      SizedBox(
                        width: width,
                        // Room for the badge half below the image.
                        height: imageHeight + _RoleBadge.overlap,
                        child: Stack(
                          clipBehavior: Clip.none,
                          children: <Widget>[
                            Positioned(
                              left: 0,
                              top: 0,
                              width: width,
                              height: imageHeight,
                              child: _LandscapePhoto(
                                person: person,
                                width: width,
                                height: imageHeight,
                              ),
                            ),
                            if (person.isOnline)
                              Positioned(
                                right: 8,
                                top: 8,
                                child: Container(
                                  key: const Key('directory-online-dot'),
                                  width: 14,
                                  height: 14,
                                  decoration: BoxDecoration(
                                    color: _onlineGreen,
                                    shape: BoxShape.circle,
                                    border: Border.all(
                                      color: AppPalette.white,
                                      width: 2,
                                    ),
                                  ),
                                ),
                              ),
                            Positioned(
                              left: 8,
                              bottom: 0,
                              child: _RoleBadge(person: person),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        person.fullName,
                        key: const Key('directory-name'),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 2),
                      // Scales down instead of truncating at large text.
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: AlignmentDirectional.centerStart,
                        child: Text(
                          l10n.clientHomeBookNow,
                          key: const Key('directory-book-now'),
                          maxLines: 1,
                          style: theme.textTheme.labelMedium?.copyWith(
                            color: kClientHomeBrandBlue,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
      ),
    );
  }
}

/// The landscape photo with a cover crop aligned toward the top, or the blank-profile
/// placeholder when there is no photo (or it fails to load).
class _LandscapePhoto extends StatelessWidget {
  const _LandscapePhoto({
    required this.person,
    required this.width,
    required this.height,
  });

  final NotaryOption person;
  final double width;
  final double height;

  @override
  Widget build(BuildContext context) {
    final String? photo = person.photoUri(_apiOrigin());
    const Widget placeholder = ExcludeSemantics(
      child: CustomPaint(
        key: Key('home-enp-placeholder'),
        painter: BlankProfilePainter(),
      ),
    );
    return ClipRRect(
      key: const Key('home-enp-image'),
      borderRadius: BorderRadius.circular(HomeEnpCard.imageRadius),
      child: SizedBox(
        width: width,
        height: height,
        child: photo == null
            ? placeholder
            : Image.network(
                photo,
                key: const Key('directory-avatar-photo'),
                fit: BoxFit.cover,
                alignment: const Alignment(0, -0.6),
                // Sharp scaling: the default low filter blurs a photo drawn at a
                // different size. Decode at the pixels actually drawn (rendered size
                // times the screen's pixel ratio), never smaller, so the photo is
                // neither upscaled from a small decode nor kept huge in memory.
                filterQuality: FilterQuality.medium,
                cacheWidth: photoDecodeWidth(context, width, height),
                width: width,
                height: height,
                errorBuilder: (_, _, _) => placeholder,
              ),
      ),
    );
  }
}

/// The decode width for a photo drawn [width] x [height] with `BoxFit.cover`: the
/// larger of the two sides in physical pixels, so a portrait photo cropped to a
/// landscape tile still has enough pixels across.
int photoDecodeWidth(BuildContext context, double width, double height) =>
    ((width > height ? width : height) * MediaQuery.devicePixelRatioOf(context))
        .ceil();

/// A person's photo filling its box (cover, sharp scaling), or the blue blank-profile
/// placeholder when there is none or it fails to load. A path is resolved against the
/// API origin; an absolute URL is used as it is.
class DirectoryPhotoFill extends StatelessWidget {
  const DirectoryPhotoFill({super.key, required this.url});

  final String? url;

  static String? resolve(String? raw) {
    final String value = (raw ?? '').trim();
    if (value.isEmpty) return null;
    if (value.startsWith('/')) return _apiOrigin() + value;
    return value;
  }

  @override
  Widget build(BuildContext context) {
    final String? photo = resolve(url);
    const Widget placeholder = ExcludeSemantics(
      child: CustomPaint(
        key: Key('directory-photo-placeholder'),
        painter: BlankProfilePainter(),
        child: SizedBox.expand(),
      ),
    );
    if (photo == null) return placeholder;
    return Image.network(
      photo,
      key: const Key('directory-photo-image'),
      fit: BoxFit.cover,
      alignment: const Alignment(0, -0.6),
      filterQuality: FilterQuality.medium,
      width: double.infinity,
      height: double.infinity,
      errorBuilder: (_, _, _) => placeholder,
    );
  }
}

/// A gender-neutral blank-profile placeholder drawn in-house: a light blue (#DCE6FA) landscape
/// tile, and an off-white circle head with a wide rounded shoulder dome below it, cut
/// off by the tile's bottom edge. No hair, ears or features.
class BlankProfilePainter extends CustomPainter {
  const BlankProfilePainter();

  static const Color background = Color(0xFFDCE6FA);
  static const Color figure = Color(0xFFF7F9FD);

  @override
  void paint(Canvas canvas, Size size) {
    final double w = size.width;
    final double h = size.height;
    final double cx = w / 2;
    canvas.drawRect(Offset.zero & size, Paint()..color = background);
    final Paint f = Paint()..color = figure;

    // Head: diameter about a third of the height, centre about 40% down.
    final double headR = h / 6;
    canvas.drawCircle(Offset(cx, h * 0.40), headR, f);

    // Shoulders: a wide rounded dome starting a small gap below the head, running
    // past the bottom edge so the tile clips it.
    final double top = h * 0.40 + headR + h * 0.06;
    final double half = w * 0.30;
    final Path shoulders = Path()
      ..moveTo(cx - half, h + 2)
      ..lineTo(cx - half, top + half * 0.55)
      ..arcToPoint(
        Offset(cx + half, top + half * 0.55),
        radius: Radius.elliptical(half, half * 0.55),
      )
      ..lineTo(cx + half, h + 2)
      ..close();
    canvas.drawPath(shoulders, f);
  }

  @override
  bool shouldRepaint(BlankProfilePainter oldDelegate) => false;
}

/// The role pill, half over the image's bottom edge, with a white border.
class _RoleBadge extends StatelessWidget {
  const _RoleBadge({required this.person});

  final NotaryOption person;

  /// Half the badge hangs below the image.
  static const double overlap = 11;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final bool lawyer = person.isLawyer;
    return Container(
      key: Key(lawyer ? 'directory-role-lawyer' : 'directory-role-enp'),
      height: overlap * 2,
      padding: const EdgeInsets.symmetric(horizontal: 8),
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: lawyer
            ? AppSemanticColors.warningContainer
            : AppSemanticColors.successContainer,
        borderRadius: BorderRadius.circular(overlap),
        border: Border.all(color: AppPalette.white, width: 2),
      ),
      child: Text(
        lawyer ? l10n.directoryRoleLawyer : l10n.directoryRoleEnp,
        maxLines: 1,
        style: Theme.of(context).textTheme.labelSmall?.copyWith(
          color: lawyer ? AppSemanticColors.warning : AppSemanticColors.success,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

/// View all's full-row card: photo and details in a row, then the wide Book button.
class DirectoryRowCard extends StatelessWidget {
  const DirectoryRowCard({
    super.key,
    required this.person,
    required this.onBook,
  });

  final NotaryOption person;
  final FutureOr<void> Function() onBook;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppPalette.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppSemanticColors.borderSubtle),
        boxShadow: const <BoxShadow>[
          BoxShadow(
            color: Color(0x0F0B2A68),
            blurRadius: 12,
            offset: Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              DirectoryAvatar(person: person, size: 56),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      person.fullName,
                      key: const Key('directory-name'),
                      style: theme.textTheme.titleSmall?.copyWith(
                        color: AppPalette.navy,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: <Widget>[
                        DirectoryRoleChip(person: person),
                        DirectoryCityChip(city: person.city),
                      ],
                    ),
                    if (person.legalSpecializations.isNotEmpty) ...<Widget>[
                      const SizedBox(height: 8),
                      DirectorySpecializationChips(
                        specializations: person.legalSpecializations,
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          DirectoryBookButton(onPressed: onBook),
        ],
      ),
    );
  }
}
