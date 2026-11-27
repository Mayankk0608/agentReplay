\set ON_ERROR_STOP on
\getenv database_name POSTGRES_DB
\getenv migration_password AGENTREPLAY_MIGRATION_DB_PASSWORD
\getenv api_password AGENTREPLAY_API_DB_PASSWORD

BEGIN;

CREATE ROLE agentreplay_migrator LOGIN PASSWORD :'migration_password';
CREATE ROLE agentreplay_api LOGIN PASSWORD :'api_password';

REVOKE ALL ON DATABASE :"database_name" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"database_name" TO agentreplay_migrator, agentreplay_api;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO agentreplay_migrator;
GRANT USAGE ON SCHEMA public TO agentreplay_api;

COMMIT;
