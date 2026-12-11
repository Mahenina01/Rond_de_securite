-- Hibernate's update mode does not remove an existing NOT NULL constraint.
ALTER TABLE IF EXISTS devices ALTER COLUMN agent_id DROP NOT NULL;

-- Existing checkpoint-agent links are intentionally removed; legacy checkpoints
-- remain unassigned until an operator chooses their device.
ALTER TABLE IF EXISTS location ADD COLUMN IF NOT EXISTS device_id BIGINT;
ALTER TABLE IF EXISTS location DROP COLUMN IF EXISTS agent_id;

CREATE UNIQUE INDEX IF NOT EXISTS uk_location_department_name_ci
    ON location (departement_id, lower(btrim(name)));

CREATE UNIQUE INDEX IF NOT EXISTS uk_location_device
    ON location (device_id);
