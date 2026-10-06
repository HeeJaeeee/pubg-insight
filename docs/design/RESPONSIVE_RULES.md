# PUBG Insight Responsive Rules Baseline

Canonical viewports:
- 390px mobile
- 1024px tablet
- 1440px desktop

Dark and Light are independently reviewed at each canonical viewport.

## Composition rule
Desktop is not mechanically scaled down for mobile. Responsive composition changes object order and interaction placement while preserving priority.

Desktop example:
`weapon visual | primary metrics`

Mobile example:
`weapon visual -> primary metric -> interaction rail -> detail`

## Required checks
- no clipping or horizontal overflow
- long nickname/item labels
- sparse and dense data
- touch targets
- keyboard focus visibility
- 200% zoom
- no hover-only functionality
- reduced motion without information loss
