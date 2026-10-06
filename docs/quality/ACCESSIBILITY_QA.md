# PUBG Insight Accessibility QA

**Status:** Phase 0 baseline

Required floor for applicable UI work:
- semantic HTML
- keyboard navigation
- visible focus
- accessible labels for icon-only controls
- status is not encoded by color alone
- contrast review
- 200% zoom
- adequate touch targets
- reduced-motion support
- no hover-only functionality
- screen-reader-relevant dynamic state
- auth form labels and autocomplete metadata
- password manager/autofill support

Automated axe checks are a floor, not a substitute for keyboard and critical-flow review.

Accessibility behavior must remain intact across Primary Experience and Dense Statistics layers, Dark/Light themes, and canonical responsive viewports.
