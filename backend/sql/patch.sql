-- Kiegészítés a sportfogadas.sql-hez a dokumentáció (3.3) új mezői és táblái alapján.
USE sportfogado;

ALTER TABLE users
  ADD COLUMN id_card_number VARCHAR(20) NULL AFTER date_of_birth,
  ADD COLUMN note VARCHAR(500) NULL,
  ADD COLUMN deleted_at DATETIME NULL,
  ADD UNIQUE KEY uq_users_id_card (id_card_number),
  MODIFY status ENUM('pending_verification','active','inactive','suspended','closed')
    NOT NULL DEFAULT 'pending_verification';

ALTER TABLE events
  ADD COLUMN betting_closes_at DATETIME NULL AFTER scheduled_start,
  ADD COLUMN venue VARCHAR(200) NULL,
  ADD COLUMN note VARCHAR(500) NULL;

ALTER TABLE competitions
  MODIFY competition_type ENUM('league','cup','tournament','series','friendly','other')
    NOT NULL DEFAULT 'league';

CREATE TABLE payout_accounts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  account_type ENUM('iban','paypal') NOT NULL,
  account_identifier VARCHAR(60) NOT NULL,
  holder_name VARCHAR(160) NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  verified_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_payout_user (user_id),
  CONSTRAINT fk_payout_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  wallet_id BIGINT UNSIGNED NOT NULL,
  payment_type ENUM('deposit','withdrawal') NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  payout_account_id BIGINT UNSIGNED NULL,
  status ENUM('pending','approved','rejected','completed','failed') NOT NULL DEFAULT 'pending',
  provider_reference VARCHAR(100) NULL,
  processed_by BIGINT UNSIGNED NULL,
  processed_at DATETIME NULL,
  rejection_reason VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_payments_wallet (wallet_id, created_at),
  CONSTRAINT fk_payments_wallet FOREIGN KEY (wallet_id) REFERENCES wallets(id),
  CONSTRAINT fk_payments_account FOREIGN KEY (payout_account_id) REFERENCES payout_accounts(id),
  CONSTRAINT fk_payments_admin FOREIGN KEY (processed_by) REFERENCES users(id) ON DELETE SET NULL,
  CHECK (amount > 0)
) ENGINE=InnoDB;

ALTER TABLE wallet_transactions
  MODIFY transaction_type ENUM('demo_credit','bet_stake','bet_payout','bet_refund','manual_adjustment',
    'deposit','withdrawal','withdrawal_reversal') NOT NULL,
  ADD COLUMN payment_id BIGINT UNSIGNED NULL,
  ADD CONSTRAINT fk_tx_payment FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL;

CREATE TABLE system_settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  setting_value VARCHAR(255) NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;
INSERT INTO system_settings (setting_key, setting_value) VALUES
  ('min_stake','100'), ('max_stake','50000'), ('max_withdrawal','200000'), ('inactivity_days','365');

INSERT INTO roles (name, description) VALUES ('owner', 'A szolgáltatás tulajdonosa');
INSERT INTO permissions (name, description) VALUES
  ('users.delete','Felhasználói fiók törlése'), ('events.delete','Esemény törlése'),
  ('payments.approve','Kifizetések jóváhagyása'), ('admins.manage','Adminisztrátorok kezelése'),
  ('settings.manage','Rendszerbeállítások');
INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r JOIN permissions p
  ON p.name IN ('users.delete','events.delete','payments.approve') WHERE r.name = 'administrator';
INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.name = 'owner';