# =========================================================
# SHOPTEMPLE DATABASE
# =========================================================

CREATE DATABASE IF NOT EXISTS shoptemple;
USE shoptemple;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS wishlist;
DROP TABLE IF EXISTS cart_items;
DROP TABLE IF EXISTS carts;
DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS brands;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

# =========================================================
# USERS
# =========================================================

CREATE TABLE users (
  user_id INT NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(45) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  address TEXT NULL,
  password VARCHAR(255) NOT NULL,
  role ENUM('admin','customer') NOT NULL DEFAULT 'customer',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

# =========================================================
# BRANDS
# =========================================================

CREATE TABLE brands (
  brand_id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(45) NOT NULL,
  `text` TEXT NULL,
  image_url VARCHAR(500) NULL,
  image_public_id VARCHAR(255) NULL,
  PRIMARY KEY (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

# =========================================================
# CATEGORIES
# =========================================================

CREATE TABLE categories (
  category_id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(45) NOT NULL,
  image_url VARCHAR(500) NULL,
  image_public_id VARCHAR(255) NULL,
  PRIMARY KEY (category_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

# =========================================================
# PRODUCTS
# All product prices are stored as whole Rial (IRR).
# =========================================================

CREATE TABLE products (
  product_id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(255) NOT NULL,
  description TEXT NULL,
  price BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  brand_id INT NOT NULL,
  category_id INT NOT NULL,
  image_url VARCHAR(500) NULL,
  image_public_id VARCHAR(255) NULL,

  PRIMARY KEY (product_id),

  INDEX fk_products_brands_idx (brand_id),
  INDEX fk_products_categories_idx (category_id),

  CONSTRAINT fk_products_brands
    FOREIGN KEY (brand_id)
    REFERENCES brands (brand_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,

  CONSTRAINT fk_products_categories
    FOREIGN KEY (category_id)
    REFERENCES categories (category_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

# =========================================================
# REVIEWS
# =========================================================

CREATE TABLE reviews (
  review_id INT NOT NULL AUTO_INCREMENT,
  rating TINYINT NOT NULL,
  comment TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  product_id INT NOT NULL,
  user_id INT NULL,

  PRIMARY KEY (review_id),

  UNIQUE KEY unique_user_product_review (user_id, product_id),

  INDEX fk_reviews_products_idx (product_id),
  INDEX fk_reviews_users_idx (user_id),

  CONSTRAINT fk_reviews_products
    FOREIGN KEY (product_id)
    REFERENCES products (product_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT fk_reviews_users
    FOREIGN KEY (user_id)
    REFERENCES users (user_id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

# =========================================================
# CARTS
# =========================================================

CREATE TABLE carts (
  cart_id INT NOT NULL AUTO_INCREMENT,
  user_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (cart_id),
  UNIQUE KEY unique_user_cart (user_id),

  CONSTRAINT fk_carts_users
    FOREIGN KEY (user_id)
    REFERENCES users (user_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

# =========================================================
# CART ITEMS
# =========================================================

CREATE TABLE cart_items (
  cart_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 1,

  PRIMARY KEY (cart_id, product_id),

  INDEX fk_cart_items_products_idx (product_id),

  CONSTRAINT chk_cart_items_quantity
    CHECK (quantity > 0),

  CONSTRAINT fk_cart_items_carts
    FOREIGN KEY (cart_id)
    REFERENCES carts (cart_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT fk_cart_items_products
    FOREIGN KEY (product_id)
    REFERENCES products (product_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

# =========================================================
# WISHLIST
# =========================================================

CREATE TABLE wishlist (
  user_id INT NOT NULL,
  product_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (user_id, product_id),

  INDEX fk_wishlist_products_idx (product_id),

  CONSTRAINT fk_wishlist_users
    FOREIGN KEY (user_id)
    REFERENCES users (user_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT fk_wishlist_products
    FOREIGN KEY (product_id)
    REFERENCES products (product_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =========================================================
-- ORDERS
-- All monetary amounts are stored as whole Rial (IRR).
-- payment_status is separate from order fulfillment status.
-- =========================================================

CREATE TABLE orders (
  order_id INT NOT NULL AUTO_INCREMENT,
  user_id INT NOT NULL,
  total_amount BIGINT UNSIGNED NOT NULL,
  shipping_address TEXT NOT NULL,

  status ENUM(
    'pending',
    'processing',
    'shipped',
    'delivered',
    'cancelled'
  ) NOT NULL DEFAULT 'pending',

  payment_status ENUM(
    'unpaid',
    'paid',
    'refunded'
  ) NOT NULL DEFAULT 'unpaid',

  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (order_id),

  INDEX idx_orders_user (user_id),

  CONSTRAINT fk_orders_users
    FOREIGN KEY (user_id)
    REFERENCES users (user_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =========================================================
-- ORDER ITEMS
-- Product name and price are snapshots from purchase time.
-- Price per unit is stored as whole Rial (IRR).
-- =========================================================

CREATE TABLE order_items (
  order_id INT NOT NULL,
  product_id INT NOT NULL,
  product_name VARCHAR(255) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  price_per_unit BIGINT UNSIGNED NOT NULL,

  PRIMARY KEY (order_id, product_id),

  INDEX idx_order_items_product (product_id),

  CONSTRAINT chk_order_items_quantity
    CHECK (quantity > 0),

  CONSTRAINT fk_order_items_orders
    FOREIGN KEY (order_id)
    REFERENCES orders (order_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT fk_order_items_products
    FOREIGN KEY (product_id)
    REFERENCES products (product_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =========================================================
-- PAYMENTS
-- Each order can have multiple payment attempts.
-- All payment amounts are stored as whole Rial (IRR).
-- =========================================================

CREATE TABLE payments (
  payment_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

  order_id INT NOT NULL,

  amount BIGINT UNSIGNED NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'IRR',

  gateway VARCHAR(30) NOT NULL,

  authority VARCHAR(100) NULL,
  ref_id VARCHAR(100) NULL,

  status ENUM(
    'pending',
    'paid',
    'failed',
    'cancelled',
    'expired',
    'refunded'
  ) NOT NULL DEFAULT 'pending',

  failure_reason VARCHAR(255) NULL,
  raw_response JSON NULL,

  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at TIMESTAMP NULL DEFAULT NULL,
  expires_at TIMESTAMP NULL DEFAULT NULL,

  PRIMARY KEY (payment_id),

  UNIQUE KEY unique_gateway_authority (gateway, authority),
  UNIQUE KEY unique_gateway_ref_id (gateway, ref_id),

  INDEX idx_payments_order (order_id),
  INDEX idx_payments_status (status),

  CONSTRAINT fk_payments_orders
    FOREIGN KEY (order_id)
    REFERENCES orders (order_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


# =========================================================
# SHOPTEMPLE_TEST DATABASE
# =========================================================

CREATE DATABASE IF NOT EXISTS shoptemple_test;
USE shoptemple_test;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS wishlist;
DROP TABLE IF EXISTS cart_items;
DROP TABLE IF EXISTS carts;
DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS brands;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

# =========================================================
# USERS
# =========================================================

CREATE TABLE users (
  user_id INT NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(45) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  address TEXT NULL,
  password VARCHAR(255) NOT NULL,
  role ENUM('admin','customer') NOT NULL DEFAULT 'customer',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

# =========================================================
# BRANDS
# =========================================================

CREATE TABLE brands (
  brand_id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(45) NOT NULL,
  `text` TEXT NULL,
  image_url VARCHAR(500) NULL,
  image_public_id VARCHAR(255) NULL,
  PRIMARY KEY (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

# =========================================================
# CATEGORIES
# =========================================================

CREATE TABLE categories (
  category_id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(45) NOT NULL,
  image_url VARCHAR(500) NULL,
  PRIMARY KEY (category_id),
  image_public_id VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

# =========================================================
# PRODUCTS
# All product prices are stored as whole Rial (IRR).
# =========================================================

CREATE TABLE products (
  product_id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(255) NOT NULL,
  description TEXT NULL,
  price BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  brand_id INT NOT NULL,
  category_id INT NOT NULL,
  image_url VARCHAR(500) NULL,
  image_public_id VARCHAR(255) NULL,

  PRIMARY KEY (product_id),

  INDEX fk_products_brands_idx (brand_id),
  INDEX fk_products_categories_idx (category_id),

  CONSTRAINT fk_products_brands
    FOREIGN KEY (brand_id)
    REFERENCES brands (brand_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,

  CONSTRAINT fk_products_categories
    FOREIGN KEY (category_id)
    REFERENCES categories (category_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

# =========================================================
# REVIEWS
# =========================================================

CREATE TABLE reviews (
  review_id INT NOT NULL AUTO_INCREMENT,
  rating TINYINT NOT NULL,
  comment TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  product_id INT NOT NULL,
  user_id INT NULL,

  PRIMARY KEY (review_id),

  UNIQUE KEY unique_user_product_review (user_id, product_id),

  INDEX fk_reviews_products_idx (product_id),
  INDEX fk_reviews_users_idx (user_id),

  CONSTRAINT fk_reviews_products
    FOREIGN KEY (product_id)
    REFERENCES products (product_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT fk_reviews_users
    FOREIGN KEY (user_id)
    REFERENCES users (user_id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

# =========================================================
# CARTS
# =========================================================

CREATE TABLE carts (
  cart_id INT NOT NULL AUTO_INCREMENT,
  user_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (cart_id),
  UNIQUE KEY unique_user_cart (user_id),

  CONSTRAINT fk_carts_users
    FOREIGN KEY (user_id)
    REFERENCES users (user_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

# =========================================================
# CART ITEMS
# =========================================================

CREATE TABLE cart_items (
  cart_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 1,

  PRIMARY KEY (cart_id, product_id),

  INDEX fk_cart_items_products_idx (product_id),

  CONSTRAINT chk_cart_items_quantity
    CHECK (quantity > 0),

  CONSTRAINT fk_cart_items_carts
    FOREIGN KEY (cart_id)
    REFERENCES carts (cart_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT fk_cart_items_products
    FOREIGN KEY (product_id)
    REFERENCES products (product_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

# =========================================================
# WISHLIST
# =========================================================

CREATE TABLE wishlist (
  user_id INT NOT NULL,
  product_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (user_id, product_id),

  INDEX fk_wishlist_products_idx (product_id),

  CONSTRAINT fk_wishlist_users
    FOREIGN KEY (user_id)
    REFERENCES users (user_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT fk_wishlist_products
    FOREIGN KEY (product_id)
    REFERENCES products (product_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =========================================================
-- ORDERS
-- =========================================================

CREATE TABLE orders (
  order_id INT NOT NULL AUTO_INCREMENT,
  user_id INT NOT NULL,
  total_amount BIGINT UNSIGNED NOT NULL,
  shipping_address TEXT NOT NULL,

  status ENUM(
    'pending',
    'processing',
    'shipped',
    'delivered',
    'cancelled'
  ) NOT NULL DEFAULT 'pending',

  payment_status ENUM(
    'unpaid',
    'paid',
    'refunded'
  ) NOT NULL DEFAULT 'unpaid',

  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (order_id),

  INDEX idx_orders_user (user_id),

  CONSTRAINT fk_orders_users
    FOREIGN KEY (user_id)
    REFERENCES users (user_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =========================================================
-- ORDER ITEMS
-- =========================================================

CREATE TABLE order_items (
  order_id INT NOT NULL,
  product_id INT NOT NULL,
  product_name VARCHAR(255) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  price_per_unit BIGINT UNSIGNED NOT NULL,

  PRIMARY KEY (order_id, product_id),

  INDEX idx_order_items_product (product_id),

  CONSTRAINT chk_order_items_quantity
    CHECK (quantity > 0),

  CONSTRAINT fk_order_items_orders
    FOREIGN KEY (order_id)
    REFERENCES orders (order_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT fk_order_items_products
    FOREIGN KEY (product_id)
    REFERENCES products (product_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =========================================================
-- PAYMENTS
-- =========================================================

CREATE TABLE payments (
  payment_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

  order_id INT NOT NULL,

  amount BIGINT UNSIGNED NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'IRR',

  gateway VARCHAR(30) NOT NULL,

  authority VARCHAR(100) NULL,
  ref_id VARCHAR(100) NULL,

  status ENUM(
    'pending',
    'paid',
    'failed',
    'cancelled',
    'expired',
    'refunded'
  ) NOT NULL DEFAULT 'pending',

  failure_reason VARCHAR(255) NULL,
  raw_response JSON NULL,

  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at TIMESTAMP NULL DEFAULT NULL,
  expires_at TIMESTAMP NULL DEFAULT NULL,

  PRIMARY KEY (payment_id),

  UNIQUE KEY unique_gateway_authority (gateway, authority),
  UNIQUE KEY unique_gateway_ref_id (gateway, ref_id),

  INDEX idx_payments_order (order_id),
  INDEX idx_payments_status (status),

  CONSTRAINT chk_payments_amount CHECK (amount > 0),

  CONSTRAINT fk_payments_orders
    FOREIGN KEY (order_id)
    REFERENCES orders (order_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
