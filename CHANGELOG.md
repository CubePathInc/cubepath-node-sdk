# Changelog

## Unreleased

- `NotificatorType` lists `pagerduty`, `squadcast`, `betterstack`, `signed_webhook`, `teams` and `telegram` and stays open to any other text, so a type the API adds later compiles.
- Config types per channel: `PagerDutyConfig`, `OnCallWebhookConfig`, `SignedWebhookConfig`, `TeamsConfig`, `TelegramConfig`, `WebhookUrlConfig` and the map `NotificatorConfigByType`. `CreateNotificatorRequest.config` and `UpdateNotificatorRequest.config` accept them.
- `cloudAlerts.notificators.types()` (`GET /triggers/notificators/types`) returns the types and the settings of each one.
- `cloudAlerts.notificators.rotateSecret(id)` creates a new signing secret for a signed webhook channel; the previous one works for 24 hours.
- `Notificator` has `signing_secret` (only when a signed webhook is created) and `warnings`. Secret settings come back masked for every type, Slack and Discord included.
