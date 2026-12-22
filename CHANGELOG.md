# Changelog

## 0.24.0 (2026-12-23)

- `VPSPlan.price_per_hour` and `VPSPlanOption.price_per_hour` are typed `number | null`: the API sends null for a plan sold only by period (1, 3, 6 or 12 months), which has no hourly price. `effective_price_per_hour`, `discount_percent` and `discount_label` are null for those plans too. Check for null before printing or comparing the price.

## 0.23.0 (2026-12-19)

- `NotificatorType` lists `pagerduty`, `squadcast`, `signed_webhook`, `teams` and `telegram` and stays open to any other text, so a type the API adds later compiles.
- Config types per channel: `PagerDutyConfig`, `OnCallWebhookConfig`, `SignedWebhookConfig`, `TeamsConfig`, `TelegramConfig`, `WebhookUrlConfig` and the map `NotificatorConfigByType`. `CreateNotificatorRequest.config` and `UpdateNotificatorRequest.config` accept them.
- `cloudAlerts.notificators.types()` (`GET /triggers/notificators/types`) returns the types and the settings of each one.
- `cloudAlerts.notificators.rotateSecret(id)` creates a new signing secret for a signed webhook channel; the previous one works for 24 hours.
- `Notificator` has `signing_secret` (only when a signed webhook is created) and `warnings`. Secret settings come back masked for every type, Slack and Discord included.
