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
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return person.isLawyer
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

/// Home's "Our ENPs" card: photo centred, name, role and city chips, then Book.
class HomeEnpCard extends StatelessWidget {
  const HomeEnpCard({
    super.key,
    required this.person,
    required this.onBook,
    this.width = defaultWidth,
  });

  final NotaryOption person;
  final FutureOr<void> Function() onBook;

  /// Used when the card is laid out on its own.
  static const double defaultWidth = 176;

  final double width;

  /// Gap between cards in Home's row.
  static const double gap = 8;

  /// Home's row: the card width that always leaves part of the next card showing past
  /// the screen's right edge. The row starts 20 in from the left; about 1.7 cards fit
  /// across the rest, clamped so cards stay card-sized on small and large screens.
  static double widthForScreen(double screenWidth) =>
      ((screenWidth - 20 - gap) / 1.65).clamp(150.0, 240.0);

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Container(
      width: width,
      padding: const EdgeInsets.fromLTRB(10, 10, 10, 8),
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
      // Laid out in Home's IntrinsicHeight row, so every card in the row is as tall as the
      // tallest and the Book buttons line up at the bottom.
      child: Column(
        children: <Widget>[
          DirectoryAvatar(person: person, size: 60),
          const SizedBox(height: 6),
          Text(
            person.fullName,
            key: const Key('directory-name'),
            textAlign: TextAlign.center,
            style: theme.textTheme.titleSmall?.copyWith(
              color: AppPalette.navy,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 6),
          Wrap(
            alignment: WrapAlignment.center,
            spacing: 6,
            runSpacing: 6,
            children: <Widget>[DirectoryRoleChip(person: person)],
          ),
          const Spacer(),
          const SizedBox(height: 8),
          DirectoryBookButton(onPressed: onBook),
        ],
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
