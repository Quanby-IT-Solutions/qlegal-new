import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/theme_provider.dart';

/// DES-21, DES-23, DES-29, SF-10, SF-11 — the layout tokens.
void main() {
  group('DES-23 — the spacing grid', () {
    const List<double> grid = <double>[
      AppSpacing.xxs,
      AppSpacing.xs,
      AppSpacing.sm,
      AppSpacing.md,
      AppSpacing.lg,
      AppSpacing.xl,
      AppSpacing.xxl,
      AppSpacing.xxxl,
      AppSpacing.huge,
    ];

    test('every step sits on the 4-unit base grid', () {
      for (final double step in grid) {
        expect(step % 4, 0, reason: '$step is off the 4-grid');
      }
    });

    test('exactly one half-step exists above 16, and it is the card inset', () {
      // DES-23's recommended 8 grid governs rhythm between elements. `lg` (20) is the
      // single documented exception and is an inset inside a card, never a gap between
      // two controls — where SF-11's 8 dp minimum applies instead.
      final List<double> halfSteps = grid
          .where((double step) => step >= AppSpacing.md && step % 8 != 0)
          .toList();
      expect(halfSteps, <double>[AppSpacing.lg]);
    });

    test('the grid ascends without duplicates', () {
      for (int i = 1; i < grid.length; i++) {
        expect(grid[i], greaterThan(grid[i - 1]));
      }
    });
  });

  group('SF-10 / SF-11 — the sizing rules', () {
    test('the target floor satisfies both platforms', () {
      // 44 pt on iOS, 48 dp on Android. One number, set to the larger.
      expect(AppSizing.minTouchTarget, greaterThanOrEqualTo(48));
      expect(AppSizing.minTouchTarget, greaterThanOrEqualTo(44));
    });

    test('the standard control is taller than the floor', () {
      expect(
        AppSizing.controlHeight,
        greaterThan(AppSizing.minTouchTarget),
        reason:
            'a control sized exactly at the floor caps its own label at 200%',
      );
    });

    test('destructive spacing is stricter than ordinary spacing', () {
      expect(AppSizing.minNeighbourSpacing, 8);
      expect(AppSizing.destructiveNeighbourSpacing, 16);
      expect(
        AppSizing.destructiveNeighbourSpacing,
        greaterThan(AppSizing.minNeighbourSpacing),
      );
    });
  });

  group('DES-29 — motion is purposeful and brief', () {
    test('every duration sits within the recommended 150–300 ms', () {
      for (final Duration duration in <Duration>[
        AppMotion.fast,
        AppMotion.standard,
        AppMotion.slow,
      ]) {
        expect(duration.inMilliseconds, greaterThanOrEqualTo(150));
        expect(duration.inMilliseconds, lessThanOrEqualTo(300));
      }
    });
  });

  group('DES-21 — shadow and radius', () {
    test('radii ascend from chips through to buttons', () {
      expect(AppRadius.sm, lessThan(AppRadius.md));
      expect(AppRadius.md, lessThan(AppRadius.lg));
      expect(AppRadius.lg, lessThan(AppRadius.xl));
      expect(AppRadius.xl, lessThan(AppRadius.pill));
    });

    test('shadows are soft, tinted by the scheme, and never opaque', () {
      for (final List<BoxShadow> shadow in <List<BoxShadow>>[
        AppShadow.card(AppPalette.deepPurple),
        AppShadow.raised(AppPalette.deepPurple),
      ]) {
        expect(shadow, hasLength(1));
        expect(shadow.single.blurRadius, greaterThan(0));
        expect(shadow.single.color.a, lessThan(0.5));
      }
    });

    test('a raised surface casts more shadow than a resting card', () {
      expect(
        AppShadow.raised(AppPalette.deepPurple).single.blurRadius,
        greaterThan(AppShadow.card(AppPalette.deepPurple).single.blurRadius),
      );
    });
  });

  group('DES-22 — layout is single column', () {
    test('content is capped so a tablet stays one readable column', () {
      expect(AppLayout.maxContentWidth, greaterThan(0));
      expect(AppLayout.pageGutter, AppSpacing.xl);
    });
  });

  group('open item #11 — the appearance switch', () {
    test('the appearance switch is live, because #11 was answered', () {
      // `WN-138`: confirmed by the product owner on 2026-08-31. While this was false,
      // `setThemeMode` asserted rather than no-opping quietly — a control that silently
      // does nothing is worse than no control (SF-26). It now does what it says.
      expect(darkAppearanceEnabled, isTrue);
    });
  });
}
