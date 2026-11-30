-- Usernames (students sign in with a username, email or student ID) and admin-issued temporary passwords.
alter table users add column if not exists username text;
alter table users add column if not exists must_change_password boolean not null default false;
create unique index if not exists users_username_uq on users (lower(username)) where username is not null;
