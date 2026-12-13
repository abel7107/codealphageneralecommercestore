-- Security-sensitive user changes must revoke previously issued tokens.
-- This trigger also covers administrative scripts or direct database updates
-- that bypass the API. If application code already increments "tokenVersion"
-- in the same update, the trigger leaves that explicit increment untouched.
CREATE OR REPLACE FUNCTION "invalidate_user_sessions_on_security_change"()
RETURNS TRIGGER AS $$
BEGIN
  IF (
    NEW."role" IS DISTINCT FROM OLD."role"
    OR NEW."isActive" IS DISTINCT FROM OLD."isActive"
    OR NEW."passwordHash" IS DISTINCT FROM OLD."passwordHash"
  ) AND NEW."tokenVersion" IS NOT DISTINCT FROM OLD."tokenVersion" THEN
    NEW."tokenVersion" := OLD."tokenVersion" + 1;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "User_invalidate_sessions_on_security_change"
BEFORE UPDATE ON "User"
FOR EACH ROW
EXECUTE FUNCTION "invalidate_user_sessions_on_security_change"();
