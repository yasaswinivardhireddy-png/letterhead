-- The services must not use a superuser: PostgreSQL does not apply row-level security to those.
CREATE ROLE letterhead LOGIN PASSWORD 'letterhead' NOSUPERUSER NOBYPASSRLS;
CREATE DATABASE letterhead OWNER letterhead;
CREATE DATABASE letterhead_test OWNER letterhead;
