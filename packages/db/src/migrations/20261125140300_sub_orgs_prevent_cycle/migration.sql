-- T-014 (F5): defense in depth for the enterprise tree. Rejects a parent change that would
-- create a cycle or make the tree deeper than 3 levels (root = level 1). The service checks
-- the same rules under row locks; this trigger catches anything that slips past.
CREATE OR REPLACE FUNCTION sub_orgs_prevent_cycle() RETURNS trigger AS $$
DECLARE
	parent_path text;
	node_path text;
	subtree_extra integer;
	parent_levels integer;
BEGIN
	IF NEW.parent_id IS NULL THEN
		RETURN NEW;
	END IF;
	IF TG_OP = 'UPDATE' AND NEW.parent_id IS NOT DISTINCT FROM OLD.parent_id THEN
		RETURN NEW;
	END IF;
	IF NEW.parent_id = NEW.id THEN
		RAISE EXCEPTION 'sub_orgs_prevent_cycle: an enterprise cannot be its own parent'
			USING ERRCODE = 'check_violation';
	END IF;

	SELECT COALESCE(NULLIF(btrim(p.path), ''), '/' || p.id) INTO parent_path
	FROM sub_orgs p WHERE p.id = NEW.parent_id;
	IF parent_path IS NULL THEN
		RETURN NEW; -- the FK reports a missing parent
	END IF;

	node_path := '/' || NEW.id;
	subtree_extra := 0;
	IF TG_OP = 'UPDATE' THEN
		node_path := COALESCE(NULLIF(btrim(OLD.path), ''), '/' || OLD.id);
		IF parent_path = node_path OR parent_path LIKE node_path || '/%' THEN
			RAISE EXCEPTION 'sub_orgs_prevent_cycle: cannot move an enterprise under its own subtree'
				USING ERRCODE = 'check_violation';
		END IF;
		SELECT COALESCE(MAX(
			(length(d.path) - length(replace(d.path, '/', '')))
			- (length(node_path) - length(replace(node_path, '/', '')))
		), 0) INTO subtree_extra
		FROM sub_orgs d
		WHERE d.path LIKE node_path || '/%' AND d.deleted_at IS NULL;
	END IF;

	parent_levels := length(parent_path) - length(replace(parent_path, '/', ''));
	IF parent_levels + 1 + subtree_extra > 3 THEN
		RAISE EXCEPTION 'sub_orgs_prevent_cycle: enterprise tree would exceed 3 levels'
			USING ERRCODE = 'check_violation';
	END IF;
	RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS sub_orgs_prevent_cycle ON "sub_orgs";
--> statement-breakpoint
CREATE TRIGGER sub_orgs_prevent_cycle
	BEFORE INSERT OR UPDATE OF "parent_id" ON "sub_orgs"
	FOR EACH ROW
	EXECUTE FUNCTION sub_orgs_prevent_cycle();
