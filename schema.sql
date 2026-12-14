CREATE TABLE IF NOT EXISTS shelters (
  id          VARCHAR(40)  PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  address     VARCHAR(200) NOT NULL,
  lat         DOUBLE       NOT NULL,
  lng         DOUBLE       NOT NULL,
  distance    DOUBLE       NOT NULL,
  last_update BIGINT       NOT NULL,
  image_key   VARCHAR(255) NULL,
  location_verified TINYINT(1) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS users (
  id            VARCHAR(40)  PRIMARY KEY,
  email         VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  name          VARCHAR(100) NOT NULL,
  type          ENUM('user', 'shelter') NOT NULL,
  shelter_id    VARCHAR(40)  NULL,
  FOREIGN KEY (shelter_id) REFERENCES shelters(id)
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash CHAR(64)    PRIMARY KEY,
  user_id    VARCHAR(40) NOT NULL,
  expires_at BIGINT      NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS foods (
  seq         INT AUTO_INCREMENT UNIQUE,
  shelter_id  VARCHAR(40)  NOT NULL,
  food_key    VARCHAR(40)  NOT NULL,
  current_qty INT          NOT NULL DEFAULT 0,
  capacity    INT          NOT NULL,
  label       VARCHAR(30)  NULL,
  emoji       VARCHAR(16)  NULL,
  unit        VARCHAR(12)  NULL,
  note        VARCHAR(150) NOT NULL DEFAULT '',
  PRIMARY KEY (shelter_id, food_key),
  FOREIGN KEY (shelter_id) REFERENCES shelters(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS donation_requests (
  id           VARCHAR(40) PRIMARY KEY,
  shelter_id   VARCHAR(40) NOT NULL,
  donor_id     VARCHAR(40) NOT NULL,
  food_key     VARCHAR(40) NOT NULL,
  quantity     INT         NOT NULL,
  label        VARCHAR(30) NOT NULL,
  emoji        VARCHAR(16) NOT NULL,
  unit         VARCHAR(12) NOT NULL,
  status       ENUM('pending', 'accepted', 'rejected') NOT NULL DEFAULT 'pending',
  created_at   BIGINT      NOT NULL,
  responded_at BIGINT      NULL,
  FOREIGN KEY (shelter_id) REFERENCES shelters(id),
  FOREIGN KEY (donor_id) REFERENCES users(id)
);
