-- Rise Conversion v2. Count attempts from their start time, with seven days to reach each milestone.
-- Before December 10 this also counts app 1.0.1 (schema 1), which cannot tell TestFlight from the App Store.
-- Only the history page shows those days.
WITH base AS (
 SELECT event, timestamp, properties.onboarding_attempt_id AS attempt,
        properties.step_id AS step, properties.placement AS placement, properties.action AS action,
        properties.outcome AS outcome, properties.context AS context,
        properties.schema_version AS ver
 FROM events
 WHERE properties.environment = 'production'
   AND properties.flow_version = 'rise-introduction-2'
   AND (properties.schema_version = '1' OR (properties.schema_version = '2'
   AND properties.distribution_channel = 'app_store' AND (toIntOrZero(splitByChar('.', toString(properties.app_version))[1]) * 1000000
      + toIntOrZero(splitByChar('.', toString(properties.app_version))[2]) * 1000
      + toIntOrZero(splitByChar('.', toString(properties.app_version))[3])) >= 1000002))
   AND properties.onboarding_attempt_id IS NOT NULL AND timestamp >= '2026-09-28 00:00:00'
   AND event IN ('onboarding_started','onboarding_step_viewed','paywall_viewed','flow_action_started','flow_action_result','app_access_ready')
), starts AS (
 SELECT attempt, min(timestamp) AS started FROM base WHERE event = 'onboarding_started' GROUP BY attempt
 HAVING max(ver) = '2' OR started < '2026-12-10 00:00:00'
), flags AS (
 SELECT s.attempt AS attempt, s.started AS started,
   max(b.event='onboarding_step_viewed' AND b.step='intro_25') AS finished,
   max(b.event='paywall_viewed' AND b.placement='onboarding') AS paywall,
   max(b.event='flow_action_started' AND b.action='purchase') AS tapped,
   max(b.event='flow_action_result' AND b.action='purchase' AND b.outcome='active_entitlement') AS purchased,
   max(b.event='flow_action_result' AND b.action='apple_sign_in' AND b.outcome='success') AS signed_in,
   max(b.event='app_access_ready' AND b.context='onboarding') AS ready
 FROM starts s INNER JOIN base b ON b.attempt=s.attempt
 WHERE b.timestamp >= s.started AND b.timestamp <= s.started + INTERVAL 7 DAY
 GROUP BY s.attempt, s.started
)
SELECT intDiv(toUnixTimestamp(started), 300)*300 AS bucket, count() AS downloads,
       countIf(finished), countIf(paywall), countIf(tapped), countIf(purchased), countIf(signed_in), countIf(ready)
FROM flags GROUP BY bucket ORDER BY bucket LIMIT 50000
