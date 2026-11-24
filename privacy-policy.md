# MIX Browser — Privacy Policy

**Version:** 2.0.0
**Effective:** 2026-02
**Maintained by:** MIX Team

---

## 1. Information We Collect

MIX Browser is built around a single principle: **collect as little as possible, and keep it local**.

- **Search queries** — the text you search for (never stored on a remote server;
  the built-in analytics keeps an anonymized, local tally only).
- **Result counts / regions / safe-search settings** — anonymous usage signals
  needed to improve compatibility and performance.
- **Privacy switch states** — e.g. *"Never send my IP"*, *No cookies*,
  *Do Not Track*.
- **No IP address** — real IP addresses are never logged (see
  `search-engine/config.js` `ANONYMIZE_IP` / `NO_LOG_IP`).
- **No cookies, no fingerprinting** — tracking and fingerprinting APIs are
  disabled by default.

## 2. How We Use Data

- Product improvement and trend analysis (which queries are frequent, which
  sites break).
- Feature prioritization and compatibility fixes.
- Analytics are stored **locally on your machine** for up to 90 days and are
  never shipped to a third party.

## 3. Data Retention

- Analytics / usage data: **90 days** (configurable), stored locally.
- No remote servers host your data.

## 4. User Rights

- **Opt-out / privacy dashboard** — open *🔒 Privacy* (toolbar button) to
  control safe-search, anonymity, cookies, and "Never send my IP".
- **Data deletion** — delete local analytics and cache via settings;
  disable analytics entirely (set in the privacy dashboard).

## 5. Third-Party Services

- **None.** MIX Browser has no third-party analytics, advertising, or
  data-sharing; all data stays on your device.

## 6. "Never Send My IP" Toggle

When enabled, the browser routes search traffic through the configured proxy
(Tor by default) so the search engine does not receive your real IP address.
This setting is persisted locally and is honored on the next search session.

## 7. Contact

For privacy questions:
**security@mix-browser.local**

---

*This policy is a living document. Last updated: 2026-02.*
