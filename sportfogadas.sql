-- ============================================================
-- SPORTFOGADO - SPORTSBOOK DATABASE
-- MySQL 8.0+
-- Production-style relational structure for a demo sportsbook.
-- Wallet balances are virtual credits; no real-money payment flow.
-- ============================================================

CREATE DATABASE IF NOT EXISTS sportfogado
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE sportfogado;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- Drop tables in dependency-safe order (allows re-running the script).
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS provider_sync_logs;
DROP TABLE IF EXISTS provider_event_mappings;
DROP TABLE IF EXISTS provider_mappings;
DROP TABLE IF EXISTS data_providers;
DROP TABLE IF EXISTS responsible_gaming_limits;
DROP TABLE IF EXISTS self_exclusions;
DROP TABLE IF EXISTS account_documents;
DROP TABLE IF EXISTS password_reset_tokens;
DROP TABLE IF EXISTS email_verification_tokens;
DROP TABLE IF EXISTS user_sessions;
DROP TABLE IF EXISTS bet_settlements;
DROP TABLE IF EXISTS bet_legs;
DROP TABLE IF EXISTS bets;
DROP TABLE IF EXISTS wallet_transactions;
DROP TABLE IF EXISTS wallets;
DROP TABLE IF EXISTS odds_history;
DROP TABLE IF EXISTS market_outcomes;
DROP TABLE IF EXISTS markets;
DROP TABLE IF EXISTS event_statistics;
DROP TABLE IF EXISTS event_incidents;
DROP TABLE IF EXISTS event_participants;
DROP TABLE IF EXISTS events;
DROP TABLE IF EXISTS seasons;
DROP TABLE IF EXISTS competitions;
DROP TABLE IF EXISTS participants;
DROP TABLE IF EXISTS sports;
DROP TABLE IF EXISTS countries;
DROP TABLE IF EXISTS user_roles;
DROP TABLE IF EXISTS role_permissions;
DROP TABLE IF EXISTS permissions;
DROP TABLE IF EXISTS roles;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- 1. USERS, AUTHENTICATION AND ACCESS CONTROL
-- ============================================================

CREATE TABLE users (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(40) NOT NULL,
    email VARCHAR(254) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    date_of_birth DATE NOT NULL,
    phone VARCHAR(30) NULL,
    country_code CHAR(2) NULL,
    preferred_language VARCHAR(10) NOT NULL DEFAULT 'hu',
    timezone VARCHAR(64) NOT NULL DEFAULT 'Europe/Budapest',
    status ENUM('pending_verification','active','suspended','closed')
        NOT NULL DEFAULT 'pending_verification',
    email_verified_at DATETIME NULL,
    phone_verified_at DATETIME NULL,
    last_login_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_users_username (username),
    UNIQUE KEY uq_users_email (email),
    KEY idx_users_status (status),
    KEY idx_users_created_at (created_at)
) ENGINE=InnoDB;

CREATE TABLE roles (
    id SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description VARCHAR(255) NULL
) ENGINE=InnoDB;

CREATE TABLE permissions (
    id SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description VARCHAR(255) NULL
) ENGINE=InnoDB;

CREATE TABLE role_permissions (
    role_id SMALLINT UNSIGNED NOT NULL,
    permission_id SMALLINT UNSIGNED NOT NULL,
    PRIMARY KEY (role_id, permission_id),
    CONSTRAINT fk_role_permissions_role
        FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    CONSTRAINT fk_role_permissions_permission
        FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE user_roles (
    user_id BIGINT UNSIGNED NOT NULL,
    role_id SMALLINT UNSIGNED NOT NULL,
    assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, role_id),
    CONSTRAINT fk_user_roles_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_user_roles_role
        FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE user_sessions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) NOT NULL,
    ip_address VARBINARY(16) NULL,
    user_agent VARCHAR(500) NULL,
    expires_at DATETIME NOT NULL,
    revoked_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_sessions_token_hash (token_hash),
    KEY idx_sessions_user_expiry (user_id, expires_at),
    CONSTRAINT fk_sessions_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE email_verification_tokens (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_email_token_hash (token_hash),
    KEY idx_email_tokens_user (user_id),
    CONSTRAINT fk_email_tokens_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE password_reset_tokens (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_password_token_hash (token_hash),
    KEY idx_password_tokens_user (user_id),
    CONSTRAINT fk_password_tokens_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Optional document/verification metadata. Do not store raw identity
-- document images in this table; store secure object-storage references.
CREATE TABLE account_documents (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    document_type ENUM('identity','address','other') NOT NULL,
    storage_reference VARCHAR(500) NOT NULL,
    review_status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
    reviewed_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_documents_user_status (user_id, review_status),
    CONSTRAINT fk_documents_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 2. RESPONSIBLE-USE CONTROLS
-- ============================================================

CREATE TABLE responsible_gaming_limits (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    limit_period ENUM('daily','weekly','monthly') NOT NULL,
    limit_type ENUM('deposit','stake','loss') NOT NULL,
    limit_amount DECIMAL(14,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'VCR',
    effective_from DATETIME NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_user_limit (user_id, limit_period, limit_type),
    CONSTRAINT fk_rg_limits_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CHECK (limit_amount >= 0)
) ENGINE=InnoDB;

CREATE TABLE self_exclusions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    starts_at DATETIME NOT NULL,
    ends_at DATETIME NULL,
    reason VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_exclusions_user_dates (user_id, starts_at, ends_at),
    CONSTRAINT fk_exclusions_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 3. SPORTS, COUNTRIES, COMPETITIONS AND PARTICIPANTS
-- ============================================================

CREATE TABLE countries (
    code CHAR(2) PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE sports (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(80) NOT NULL UNIQUE,
    slug VARCHAR(100) NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE participants (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    sport_id INT UNSIGNED NOT NULL,
    country_code CHAR(2) NULL,
    name VARCHAR(160) NOT NULL,
    short_name VARCHAR(60) NULL,
    participant_type ENUM('team','player','competitor') NOT NULL DEFAULT 'team',
    logo_url VARCHAR(500) NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_participant_sport_name (sport_id, name),
    KEY idx_participants_country (country_code),
    CONSTRAINT fk_participants_sport
        FOREIGN KEY (sport_id) REFERENCES sports(id),
    CONSTRAINT fk_participants_country
        FOREIGN KEY (country_code) REFERENCES countries(code)
) ENGINE=InnoDB;

CREATE TABLE competitions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    sport_id INT UNSIGNED NOT NULL,
    country_code CHAR(2) NULL,
    name VARCHAR(160) NOT NULL,
    slug VARCHAR(180) NOT NULL UNIQUE,
    competition_type ENUM('league','cup','tournament','friendly','other')
        NOT NULL DEFAULT 'league',
    logo_url VARCHAR(500) NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_competitions_sport (sport_id),
    CONSTRAINT fk_competitions_sport
        FOREIGN KEY (sport_id) REFERENCES sports(id),
    CONSTRAINT fk_competitions_country
        FOREIGN KEY (country_code) REFERENCES countries(code)
) ENGINE=InnoDB;

CREATE TABLE seasons (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    competition_id BIGINT UNSIGNED NOT NULL,
    name VARCHAR(100) NOT NULL,
    start_date DATE NULL,
    end_date DATE NULL,
    is_current BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE KEY uq_competition_season (competition_id, name),
    CONSTRAINT fk_seasons_competition
        FOREIGN KEY (competition_id) REFERENCES competitions(id) ON DELETE CASCADE,
    CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
) ENGINE=InnoDB;

-- ============================================================
-- 4. EVENTS / FIXTURES / LIVE MATCHES
-- ============================================================

CREATE TABLE events (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    season_id BIGINT UNSIGNED NULL,
    sport_id INT UNSIGNED NOT NULL,
    competition_id BIGINT UNSIGNED NOT NULL,
    name VARCHAR(200) NOT NULL,
    scheduled_start DATETIME NOT NULL,
    actual_start DATETIME NULL,
    ended_at DATETIME NULL,
    status ENUM(
        'scheduled','delayed','live','half_time','interrupted',
        'finished','postponed','cancelled','abandoned'
    ) NOT NULL DEFAULT 'scheduled',
    home_score SMALLINT NULL,
    away_score SMALLINT NULL,
    period VARCHAR(40) NULL,
    clock VARCHAR(30) NULL,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    is_betting_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    data_updated_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_events_schedule (scheduled_start),
    KEY idx_events_status_start (status, scheduled_start),
    KEY idx_events_competition (competition_id, scheduled_start),
    KEY idx_events_sport (sport_id, scheduled_start),
    CONSTRAINT fk_events_season
        FOREIGN KEY (season_id) REFERENCES seasons(id) ON DELETE SET NULL,
    CONSTRAINT fk_events_sport
        FOREIGN KEY (sport_id) REFERENCES sports(id),
    CONSTRAINT fk_events_competition
        FOREIGN KEY (competition_id) REFERENCES competitions(id)
) ENGINE=InnoDB;

CREATE TABLE event_participants (
    event_id BIGINT UNSIGNED NOT NULL,
    participant_id BIGINT UNSIGNED NOT NULL,
    side ENUM('home','away','participant') NOT NULL,
    PRIMARY KEY (event_id, participant_id),
    UNIQUE KEY uq_event_side (event_id, side),
    CONSTRAINT fk_event_participants_event
        FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    CONSTRAINT fk_event_participants_participant
        FOREIGN KEY (participant_id) REFERENCES participants(id)
) ENGINE=InnoDB;

CREATE TABLE event_incidents (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    event_id BIGINT UNSIGNED NOT NULL,
    participant_id BIGINT UNSIGNED NULL,
    incident_type VARCHAR(50) NOT NULL,
    minute SMALLINT NULL,
    extra_time_minute SMALLINT NULL,
    description VARCHAR(500) NULL,
    provider_reference VARCHAR(150) NULL,
    occurred_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_incidents_event_time (event_id, occurred_at),
    CONSTRAINT fk_incidents_event
        FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    CONSTRAINT fk_incidents_participant
        FOREIGN KEY (participant_id) REFERENCES participants(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE event_statistics (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    event_id BIGINT UNSIGNED NOT NULL,
    participant_id BIGINT UNSIGNED NOT NULL,
    statistic_name VARCHAR(80) NOT NULL,
    statistic_value DECIMAL(12,3) NOT NULL,
    period VARCHAR(40) NOT NULL DEFAULT 'match',
    updated_at DATETIME NOT NULL,
    UNIQUE KEY uq_event_stat (event_id, participant_id, statistic_name, period),
    CONSTRAINT fk_statistics_event
        FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    CONSTRAINT fk_statistics_participant
        FOREIGN KEY (participant_id) REFERENCES participants(id)
) ENGINE=InnoDB;

-- ============================================================
-- 5. BETTING MARKETS, OUTCOMES AND ODDS HISTORY
-- ============================================================

CREATE TABLE markets (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    event_id BIGINT UNSIGNED NOT NULL,
    market_key VARCHAR(100) NOT NULL,
    name VARCHAR(160) NOT NULL,
    market_group VARCHAR(80) NULL,
    period VARCHAR(40) NOT NULL DEFAULT 'full_time',
    line_value DECIMAL(10,3) NULL,
    status ENUM('open','suspended','closed','settled')
        NOT NULL DEFAULT 'open',
    is_main_market BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_event_market (event_id, market_key),
    KEY idx_markets_event_status (event_id, status),
    CONSTRAINT fk_markets_event
        FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE market_outcomes (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    market_id BIGINT UNSIGNED NOT NULL,
    outcome_key VARCHAR(100) NOT NULL,
    name VARCHAR(160) NOT NULL,
    current_odds DECIMAL(10,4) NOT NULL,
    status ENUM('open','suspended','won','lost','void')
        NOT NULL DEFAULT 'open',
    result_confirmed_at DATETIME NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_market_outcome (market_id, outcome_key),
    KEY idx_outcomes_market_status (market_id, status),
    CONSTRAINT fk_outcomes_market
        FOREIGN KEY (market_id) REFERENCES markets(id) ON DELETE CASCADE,
    CHECK (current_odds > 1.0000)
) ENGINE=InnoDB;

CREATE TABLE odds_history (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    outcome_id BIGINT UNSIGNED NOT NULL,
    odds DECIMAL(10,4) NOT NULL,
    recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    source VARCHAR(80) NULL,
    KEY idx_odds_history_outcome_time (outcome_id, recorded_at),
    CONSTRAINT fk_odds_history_outcome
        FOREIGN KEY (outcome_id) REFERENCES market_outcomes(id) ON DELETE CASCADE,
    CHECK (odds > 1.0000)
) ENGINE=InnoDB;

-- ============================================================
-- 6. BET SLIPS, BETS, LEGS AND SETTLEMENTS
-- ============================================================

CREATE TABLE bets (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    public_reference CHAR(36) NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    bet_type ENUM('single','multiple','system') NOT NULL,
    status ENUM(
        'pending','accepted','won','lost','void','partially_void',
        'cashout','cancelled','rejected'
    ) NOT NULL DEFAULT 'pending',
    stake DECIMAL(14,2) NOT NULL,
    total_odds DECIMAL(14,4) NOT NULL,
    potential_return DECIMAL(14,2) NOT NULL,
    actual_return DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    currency CHAR(3) NOT NULL DEFAULT 'VCR',
    accepted_at DATETIME NULL,
    settled_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_bets_public_reference (public_reference),
    KEY idx_bets_user_created (user_id, created_at),
    KEY idx_bets_status_created (status, created_at),
    CONSTRAINT fk_bets_user
        FOREIGN KEY (user_id) REFERENCES users(id),
    CHECK (stake > 0),
    CHECK (total_odds > 1.0000),
    CHECK (potential_return >= 0),
    CHECK (actual_return >= 0)
) ENGINE=InnoDB;

CREATE TABLE bet_legs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    bet_id BIGINT UNSIGNED NOT NULL,
    event_id BIGINT UNSIGNED NOT NULL,
    market_id BIGINT UNSIGNED NOT NULL,
    outcome_id BIGINT UNSIGNED NOT NULL,
    odds_at_placement DECIMAL(10,4) NOT NULL,
    selection_name_snapshot VARCHAR(160) NOT NULL,
    event_name_snapshot VARCHAR(200) NOT NULL,
    market_name_snapshot VARCHAR(160) NOT NULL,
    status ENUM('pending','won','lost','void') NOT NULL DEFAULT 'pending',
    settled_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_bet_legs_bet (bet_id),
    KEY idx_bet_legs_event (event_id),
    KEY idx_bet_legs_outcome (outcome_id),
    CONSTRAINT fk_bet_legs_bet
        FOREIGN KEY (bet_id) REFERENCES bets(id) ON DELETE CASCADE,
    CONSTRAINT fk_bet_legs_event
        FOREIGN KEY (event_id) REFERENCES events(id),
    CONSTRAINT fk_bet_legs_market
        FOREIGN KEY (market_id) REFERENCES markets(id),
    CONSTRAINT fk_bet_legs_outcome
        FOREIGN KEY (outcome_id) REFERENCES market_outcomes(id),
    CHECK (odds_at_placement > 1.0000)
) ENGINE=InnoDB;

CREATE TABLE bet_settlements (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    bet_id BIGINT UNSIGNED NOT NULL,
    bet_leg_id BIGINT UNSIGNED NULL,
    settlement_type ENUM('win','loss','void','partial_void','correction')
        NOT NULL,
    amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    reason VARCHAR(500) NULL,
    settled_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_settlements_bet (bet_id, created_at),
    CONSTRAINT fk_settlements_bet
        FOREIGN KEY (bet_id) REFERENCES bets(id),
    CONSTRAINT fk_settlements_leg
        FOREIGN KEY (bet_leg_id) REFERENCES bet_legs(id) ON DELETE SET NULL,
    CONSTRAINT fk_settlements_admin
        FOREIGN KEY (settled_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ============================================================
-- 7. VIRTUAL WALLET AND IMMUTABLE TRANSACTION LEDGER
-- ============================================================

CREATE TABLE wallets (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'VCR',
    balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    status ENUM('active','frozen','closed') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_wallet_user_currency (user_id, currency),
    CONSTRAINT fk_wallets_user
        FOREIGN KEY (user_id) REFERENCES users(id),
    CHECK (balance >= 0)
) ENGINE=InnoDB;

CREATE TABLE wallet_transactions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    wallet_id BIGINT UNSIGNED NOT NULL,
    bet_id BIGINT UNSIGNED NULL,
    transaction_type ENUM(
        'demo_credit','bet_stake','bet_payout','bet_refund',
        'manual_adjustment'
    ) NOT NULL,
    amount DECIMAL(14,2) NOT NULL,
    balance_before DECIMAL(14,2) NOT NULL,
    balance_after DECIMAL(14,2) NOT NULL,
    idempotency_key VARCHAR(100) NULL,
    description VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_wallet_idempotency (idempotency_key),
    KEY idx_wallet_transactions_wallet_date (wallet_id, created_at),
    KEY idx_wallet_transactions_bet (bet_id),
    CONSTRAINT fk_transactions_wallet
        FOREIGN KEY (wallet_id) REFERENCES wallets(id),
    CONSTRAINT fk_transactions_bet
        FOREIGN KEY (bet_id) REFERENCES bets(id) ON DELETE SET NULL,
    CHECK (amount <> 0),
    CHECK (balance_before >= 0),
    CHECK (balance_after >= 0)
) ENGINE=InnoDB;

-- ============================================================
-- 8. EXTERNAL DATA PROVIDERS AND AUTOMATED SYNC ROBOT
-- ============================================================

CREATE TABLE data_providers (
    id SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    base_url VARCHAR(500) NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Maps local entities to IDs used by the external provider.
CREATE TABLE provider_mappings (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    provider_id SMALLINT UNSIGNED NOT NULL,
    entity_type ENUM(
        'sport','participant','competition','season','event','market','outcome'
    ) NOT NULL,
    local_entity_id BIGINT UNSIGNED NOT NULL,
    external_id VARCHAR(180) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_provider_external_entity (provider_id, entity_type, external_id),
    UNIQUE KEY uq_provider_local_entity (provider_id, entity_type, local_entity_id),
    CONSTRAINT fk_provider_mappings_provider
        FOREIGN KEY (provider_id) REFERENCES data_providers(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE provider_event_mappings (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    provider_id SMALLINT UNSIGNED NOT NULL,
    event_id BIGINT UNSIGNED NOT NULL,
    external_event_id VARCHAR(180) NOT NULL,
    last_seen_at DATETIME NULL,
    UNIQUE KEY uq_provider_event (provider_id, external_event_id),
    UNIQUE KEY uq_provider_local_event (provider_id, event_id),
    CONSTRAINT fk_provider_event_provider
        FOREIGN KEY (provider_id) REFERENCES data_providers(id) ON DELETE CASCADE,
    CONSTRAINT fk_provider_event_event
        FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE provider_sync_logs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    provider_id SMALLINT UNSIGNED NOT NULL,
    job_name VARCHAR(100) NOT NULL,
    status ENUM('running','success','partial','failed') NOT NULL,
    records_received INT UNSIGNED NOT NULL DEFAULT 0,
    records_inserted INT UNSIGNED NOT NULL DEFAULT 0,
    records_updated INT UNSIGNED NOT NULL DEFAULT 0,
    error_message TEXT NULL,
    started_at DATETIME NOT NULL,
    finished_at DATETIME NULL,
    KEY idx_sync_provider_started (provider_id, started_at),
    KEY idx_sync_status_started (status, started_at),
    CONSTRAINT fk_sync_logs_provider
        FOREIGN KEY (provider_id) REFERENCES data_providers(id)
) ENGINE=InnoDB;

-- ============================================================
-- 9. ADMIN / SECURITY AUDIT LOG
-- ============================================================

CREATE TABLE audit_logs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NULL,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(80) NULL,
    entity_id VARCHAR(100) NULL,
    ip_address VARBINARY(16) NULL,
    details JSON NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_audit_user_date (user_id, created_at),
    KEY idx_audit_entity (entity_type, entity_id),
    CONSTRAINT fk_audit_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ============================================================
-- 10. BASIC REFERENCE DATA
-- ============================================================

INSERT INTO roles (name, description) VALUES
('customer', 'Standard demo account'),
('administrator', 'Website administration');

INSERT INTO permissions (name, description) VALUES
('users.read', 'View user accounts'),
('users.manage', 'Manage user accounts'),
('events.manage', 'Manage sporting events'),
('markets.manage', 'Manage markets and outcomes'),
('bets.read_all', 'View all demo bets'),
('bets.settle', 'Settle demo bets'),
('providers.manage', 'Manage data provider configuration'),
('audit.read', 'Read audit logs');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.name = 'administrator';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.name IN ('bets.read_all')
WHERE r.name = 'customer';

INSERT INTO sports (name, slug) VALUES
('Football', 'football'),
('Basketball', 'basketball'),
('Tennis', 'tennis'),
('Ice hockey', 'ice-hockey'),
('Handball', 'handball'),
('Volleyball', 'volleyball'),
('Motorsport', 'motorsport'),
('American football', 'american-football');

INSERT INTO countries (code, name) VALUES
('HU', 'Hungary'),
('GB', 'United Kingdom'),
('DE', 'Germany'),
('ES', 'Spain'),
('IT', 'Italy'),
('FR', 'France'),
('US', 'United States');

-- ============================================================
-- END
-- ============================================================
-- Important implementation notes:
-- 1. Create users, their customer role, wallet and default limits
--    in one backend database transaction.
-- 2. Store password hashes (Argon2id or bcrypt), never plaintext.
-- 3. Store only hashes of session/verification/reset tokens.
-- 4. Place bets and update wallet ledger/balance atomically.
-- 5. Snapshot event/market/selection names and odds at placement.
-- 6. The provider robot should upsert data using provider mappings.
-- 7. Record every odds change in odds_history.
-- 8. Do not trust provider results blindly; validate and reconcile them.
-- 9. This schema is a foundation, not a complete certified real-money
--    gambling platform. Real-money operation requires licensing,
--    jurisdiction-specific compliance, KYC/AML and audited controls.
