-- Persist approved-member directory state without deleting submitted applications.
ALTER TABLE membership_applications
  ADD COLUMN IF NOT EXISTS directory_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_membership_directory_status
  ON membership_applications(status, directory_status, organization_name);
