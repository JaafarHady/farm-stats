WITH starts AS (
 SELECT properties.onboarding_attempt_id AS attempt, min(timestamp) AS started
 FROM events
 WHERE event = 'onboarding_started' AND properties.environment = 'production' AND properties.distribution_channel = 'app_store' AND properties.schema_version = '2' AND properties.flow_version = 'rise-introduction-2' AND (toIntOrZero(splitByChar('.', toString(properties.app_version))[1]) * 1000000 + toIntOrZero(splitByChar('.', toString(properties.app_version))[2]) * 1000 + toIntOrZero(splitByChar('.', toString(properties.app_version))[3])) >= 1000002 AND properties.onboarding_attempt_id IS NOT NULL AND timestamp >= '2026-12-10 00:00:00'
 GROUP BY attempt
)
SELECT intDiv(toUnixTimestamp(started), 300) * 300 AS bucket, count() AS downloads
FROM starts GROUP BY bucket ORDER BY bucket LIMIT 5000
