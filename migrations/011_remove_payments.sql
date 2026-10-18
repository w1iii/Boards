DROP TABLE IF EXISTS subscriptions;

DELETE FROM mastery_events duplicate
USING mastery_events original
WHERE duplicate.source = 'study'
  AND duplicate.ref_id IS NOT NULL
  AND original.source = 'study'
  AND original.ref_id = duplicate.ref_id
  AND original.user_id = duplicate.user_id
  AND original.id < duplicate.id;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mastery_events_study_ref
  ON mastery_events (user_id, ref_id)
  WHERE source = 'study' AND ref_id IS NOT NULL;
