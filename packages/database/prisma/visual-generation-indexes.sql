CREATE INDEX IF NOT EXISTS "AnalyticsEvent_type_createdAt_idx" ON "AnalyticsEvent" ("type", "createdAt");
CREATE INDEX IF NOT EXISTS "AnalyticsEvent_experienceId_type_createdAt_idx" ON "AnalyticsEvent" ("experienceId", "type", "createdAt");
