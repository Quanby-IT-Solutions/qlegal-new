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
    test('reference-board mobile tokens stay authoritative', () {
      expect(AppLayout.pageGutter, 24);
      expect(AppLayout.compactPageGutter, 16);
      expect(AppLayout.maxContentWidth, 560);
      expect(AppSizing.actionHeight, 56);
      expect(AppRadius.control, 10);
      // ENP spec §1.1: cards are 22.
      expect(AppRadius.card, 22);
    });

    test('the target floor satisfies both platforms', () {
      // 44 pt on iOS, 48 dp on Android. One number, set to the larger.
      expect(AppSizing.minTouchTarget, greaterThanOrEqualTo(48));
      expect(AppSizing.minTouchTarget, greaterThanOrEqualTo(44));
    });

    test('the standard control is taller than the floor', () {
      expect(
        AppSizing.actionHeight,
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

  group('NotarioPH depth and radius', () {
    test('intent radii match the DESIGN.md contract exactly', () {
      expect(AppRadius.control, 10);
      // ENP spec §1.1: cards are 22.
      expect(AppRadius.card, 22);
      expect(AppRadius.dialog, 24);
      expect(AppRadius.pill, 999);
      expect(AppRadius.controlAll, BorderRadius.circular(10));
      expect(AppRadius.cardAll, BorderRadius.circular(22));
      expect(AppRadius.dialogAll, BorderRadius.circular(24));
      expect(AppRadius.pillAll, BorderRadius.circular(999));
    });

    test('legacy radius names remain presentation-only intent aliases', () {
      expect(AppRadius.sm, AppRadius.control);
      expect(AppRadius.md, AppRadius.control);
      expect(AppRadius.lg, AppRadius.card);
      expect(AppRadius.xl, AppRadius.dialog);
    });

    test('card depth is navy-tinted 0 1 2 at 4 percent', () {
      final BoxShadow shadow = AppShadow.card(AppPalette.navy).single;
      expect(shadow.offset, const Offset(0, 1));
      expect(shadow.blurRadius, 2);
      expect(shadow.color, AppPalette.navy.withValues(alpha: 0.04));
    });

    test('raised depth is navy-tinted 0 4 24 at 12 percent', () {
      final BoxShadow shadow = AppShadow.raised(AppPalette.navy).single;
      expect(shadow.offset, const Offset(0, 4));
      expect(shadow.blurRadius, 24);
      expect(shadow.color, AppPalette.navy.withValues(alpha: 0.12));
      expect(AppElevation.card, 1);
      expect(AppElevation.raised, 3);
    });
  });

  group('DES-22 — layout is single column', () {
    test('content is capped so a tablet stays one readable column', () {
      expect(AppLayout.maxContentWidth, 560);
      expect(AppLayout.pageGutter, 24);
    });
  });

  group('NotarioPH shipped appearance', () {
    test('dark appearance remains unreachable', () {
      expect(darkAppearanceEnabled, isFalse);
    });
  });
}
