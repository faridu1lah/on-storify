CREATE OR REPLACE VIEW storefront_routes AS
SELECT d.hostname, t.id AS tenant_id, t.status, p.hostname AS primary_hostname,
       db.id AS database_id, db.encrypted_connection_url
FROM tenants t JOIN tenant_domains d ON d.tenant_id=t.id AND d.status='active'
JOIN tenant_domains p ON p.tenant_id=t.id AND p.is_primary
JOIN tenant_databases db ON db.tenant_id=t.id AND db.status='active'
WHERE t.status IN ('active','setup','suspended');
