import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_group.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The client's profile (SET-2) — what the app holds about them, in one place.
///
/// **The app had no such surface.** A name and an email on the Settings card were
/// everything a user could see about themselves; the mobile number and the home address
/// that the notarial record carries were invisible from a phone, and changing any of them
/// meant opening the website. The approved 65-screen pack has no profile screen either,
/// which is how the gap survived review: Settings (#50) is described as showing "the
/// user's profile and verification status", and a card is not a profile.
///
/// **Read only, for now.** Everything here is also a record a notary matches against an
/// ID, so what the screen does is show it. Changing a detail is `PUT /profile/me`, which
/// staging refuses with a 401 the session survives (`SET-2`); until that is understood the
/// app does not offer an action it cannot complete, and the website remains the place to
/// edit.
///
/// Drawn for a client. An ENP's record carries the whole notarial-credential set —
/// commission, PTR, IBP, MCLE, office address — and showing a client's four sections to a
/// notary would read as a profile that had lost most of itself; that is its own ticket.
class ProfileScreen extends StatelessWidget {
  const ProfileScreen({
    super.key,
    required this.profile,
    required this.onVerifyIdentity,
    required this.onBack,
    this.onConfirmEmail,
  });

  final UserProfile profile;

  /// Opens the email code step (PAL-111). Offered under the email row while the address is
  /// not confirmed; null leaves it off.
  final VoidCallback? onConfirmEmail;

  /// Starts the identity check, where the account has not passed one.
  final VoidCallback onVerifyIdentity;

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool isVerified = profile.identityStatus.isVerified;
    final bool isUnderReview = profile.identityStatus.isUnderReview;

    return QAnalyticsStep(
      flow: 'settings',
      step: 'profile',
      index: 1,
      count: 1,
      child: Material(
        key: const Key('profile-screen-viewport'),
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: SingleChildScrollView(
            key: const Key('profile-screen-scroll'),
            // The bottom inset as end padding, as Settings has had since MQA-2 F4: the help
            // pill is drawn over pushed screens, and at 200% it covered the last control
            // with no scroll left to clear it (MQA-9, 10/29).
            // ENP-013 / N-11: ENP uses 16 dp gutters; client keeps pageGutter.
            padding:
                EdgeInsets.fromLTRB(
                  profile.isEnp
                      ? AppLayout.compactPageGutter
                      : AppLayout.pageGutter,
                  AppLayout.pagePadding.top,
                  profile.isEnp
                      ? AppLayout.compactPageGutter
                      : AppLayout.pageGutter,
                  MediaQuery.paddingOf(context).bottom,
                ),
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  // ENP chrome only when profile.isEnp; client keeps 5116cc6ad header.
                  if (profile.isEnp)
                    QPageHeader.pushed(
                      title: l10n.proTitle,
                      onBack: onBack,
                    )
                  else ...<Widget>[
                    QBackControl(label: l10n.commonBack, onPressed: onBack),
                    const SizedBox(height: AppSpacing.xs),
                    Semantics(
                      header: true,
                      child: Text(
                        l10n.proTitle,
                        style: theme.textTheme.headlineMedium,
                      ),
                    ),
                  ],
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    l10n.proLead,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.sm),

                  _Identity(
                    profile: profile,
                    isVerified: isVerified,
                    isUnderReview: isUnderReview,
                    onVerifyIdentity: onVerifyIdentity,
                  ),
                  const SizedBox(height: AppSpacing.md),

                  _Section(
                    heading: l10n.proSectionName,
                    rows: <_Row>[
                      _Row(l10n.proFieldFirstName, profile.firstName),
                      _Row(l10n.proFieldMiddleName, profile.middleName),
                      _Row(l10n.proFieldLastName, profile.lastName),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.sm),

                  _Section(
                    heading: l10n.proSectionContact,
                    rows: <_Row>[
                      _Row(
                        l10n.proFieldEmail,
                        profile.email.isEmpty ? null : profile.email,
                        trailing: profile.isEmailVerified
                            ? l10n.proEmailConfirmed
                            : l10n.proEmailUnconfirmed,
                        isTrailingGood: profile.isEmailVerified,
                      ),
                      _Row(l10n.proFieldPhone, profile.phone),
                    ],
                    // PAL-111: the "Not confirmed yet" state is a step not taken, so the
                    // row offers the step. Under the card's rows rather than inside the
                    // email row, which is read as one node (SF-30).
                    footer: !profile.isEmailVerified && onConfirmEmail != null
                        ? Align(
                            alignment: Alignment.centerLeft,
                            child: QButton.tertiary(
                              key: const Key('profile-confirm-email'),
                              label: l10n.homeConfirmEmailAction,
                              onPressed: onConfirmEmail,
                              analyticsAction: 'profile_confirm_email',
                            ),
                          )
                        : null,
                  ),
                  const SizedBox(height: AppSpacing.sm),

                  _Section(
                    heading: l10n.proSectionAddress,
                    rows: <_Row>[
                      _Row(l10n.proFieldStreet, profile.residentialAddress),
                      _Row(l10n.proFieldBarangay, profile.residentialBarangay),
                      _Row(
                        l10n.proFieldCityProvince,
                        profile.residentialCityProvince,
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.xl),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Who this account is, and where its identity check stands.
///
/// The same three states Settings draws, in the same words — a second vocabulary for
/// "verified" is how two screens come to disagree about the same fact.
class _Identity extends StatelessWidget {
  const _Identity({
    required this.profile,
    required this.isVerified,
    required this.isUnderReview,
    required this.onVerifyIdentity,
  });

  final UserProfile profile;
  final bool isVerified;
  final bool isUnderReview;
  final VoidCallback onVerifyIdentity;

  /// The account's kind, in the role words the rest of the app uses.
  ///
  /// **Only a role we recognise is named.** The badge is a server enum, and printing an
  /// unknown value raw would put an internal token on a user's profile.
  String? _role(AppL10n l10n) => switch (profile.accountRoleBadge) {
    'client' => l10n.msgRoleClient,
    'enp' => l10n.msgRoleNotary,
    'lawyer' => l10n.msgRoleNotary,
    'admin' => l10n.msgRoleAdmin,
    _ => null,
  };

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String state = isVerified
        ? l10n.setProfileVerified
        : isUnderReview
        ? l10n.setProfileUnderReview
        : l10n.setProfileUnverified;
    final String? role = _role(l10n);

    return GuardedSoftCard(
      key: const Key('profile-identity-card'),
      padding: const EdgeInsets.all(AppSpacing.md),
      semanticLabel: QSemantics.spoken(<String?>[profile.name, role, state]),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              ExcludeSemantics(
                child: CircleAvatar(
                  radius: AppSizing.iconLg,
                  backgroundColor: theme.colorScheme.primaryContainer,
                  child: Text(
                    QScreenHeader.initialsFrom(profile.name) ?? '',
                    style: theme.textTheme.titleLarge?.copyWith(
                      color: theme.colorScheme.primary,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      profile.name,
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (role != null) ...<Widget>[
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        '${l10n.proFieldAccountType}: $role',
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                    const SizedBox(height: AppSpacing.xxs),
                    Row(
                      children: <Widget>[
                        QIcon(
                          isVerified
                              ? QIcons.shieldCheck
                              : isUnderReview
                              ? QIcons.clock
                              : QIcons.information,
                          size: AppSizing.iconSm,
                          color: isVerified
                              ? context.semanticColors.success
                              : theme.colorScheme.onSurfaceVariant,
                        ),
                        const SizedBox(width: AppSpacing.xxs),
                        Flexible(
                          child: Text(
                            state,
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: isVerified
                                  ? context.semanticColors.success
                                  : theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
          // Offered only where it can be taken: the server refuses a second attempt while
          // a person is reviewing the first (PAL-92), and a verified account has nothing
          // to start.
          if (!isVerified && !isUnderReview) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            QButton.secondary(
              key: const Key('profile-verify-action'),
              label: l10n.setProfileVerify,
              onPressed: onVerifyIdentity,
              analyticsAction: 'profile_verify_identity',
            ),
          ],
        ],
      ),
    );
  }
}

/// One labelled detail and its value.
class _Row {
  const _Row(this.label, this.value, {this.trailing, this.isTrailingGood});

  final String label;

  /// Null draws "Not set" — see `proNotSet` on why that is words and not a blank.
  final String? value;

  /// A short state beside the value, where the value has one: the email's confirmation.
  final String? trailing;
  final bool? isTrailingGood;
}

/// A headed group of details, drawn on one card surface.
class _Section extends StatelessWidget {
  const _Section({required this.heading, required this.rows, this.footer});

  final String heading;
  final List<_Row> rows;

  /// Drawn under the last row, inside the card.
  final Widget? footer;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    // The threshold the settings rows already stack at, for the same reason.
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) > 1.3;

    // Stretched so every section's card is the full width (MQA-9): with `start` each
    // card was only as wide as its longest value, and Home address sat narrower than
    // Contact details above it.
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Semantics(
          header: true,
          child: Text(heading, style: theme.textTheme.titleSmall),
        ),
        const SizedBox(height: AppSpacing.xs),
        GuardedSoftCard(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              for (final (int index, _Row row) in rows.indexed) ...<Widget>[
                if (index > 0) const SizedBox(height: AppSpacing.sm),
                Semantics(
                  container: true,
                  // Read as one node: a label and a value announced separately leave a
                  // screen-reader user holding "Mobile number" and "Not set" with no way
                  // to know they belong together (SF-30).
                  label: QSemantics.spoken(<String?>[
                    row.label,
                    row.value ?? l10n.proNotSet,
                    row.trailing,
                  ]),
                  excludeSemantics: true,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        row.label,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      // **The state moves under the value as the text grows.** Beside
                      // it, an email address and "Not confirmed yet" are two strings
                      // that cannot shrink sharing one line, which overflows the column
                      // at 310% — the scale the guard rail renders at.
                      if (stacked) ...<Widget>[
                        _Value(row: row),
                        if (row.trailing
                            case final String trailing?) ...<Widget>[
                          const SizedBox(height: AppSpacing.xxs),
                          _Trailing(row: row, text: trailing),
                        ],
                      ] else
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Expanded(child: _Value(row: row)),
                            if (row.trailing
                                case final String trailing?) ...<Widget>[
                              const SizedBox(width: AppSpacing.xs),
                              _Trailing(row: row, text: trailing),
                            ],
                          ],
                        ),
                    ],
                  ),
                ),
              ],
              if (footer != null) ...<Widget>[
                const SizedBox(height: AppSpacing.xxs),
                footer!,
              ],
            ],
          ),
        ),
      ],
    );
  }
}

/// A detail's value, or the words that say it is not there.
class _Value extends StatelessWidget {
  const _Value({required this.row});

  final _Row row;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Text(
      row.value ?? context.l10n.proNotSet,
      style: theme.textTheme.bodyLarge?.copyWith(
        color: row.value == null ? theme.colorScheme.onSurfaceVariant : null,
      ),
    );
  }
}

/// The short state beside a value — whether the email address is confirmed.
class _Trailing extends StatelessWidget {
  const _Trailing({required this.row, required this.text});

  final _Row row;
  final String text;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Text(
      text,
      style: theme.textTheme.bodySmall?.copyWith(
        color: row.isTrailingGood ?? false
            ? context.semanticColors.success
            : theme.colorScheme.onSurfaceVariant,
      ),
    );
  }
}
