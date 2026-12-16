
-- =====================================================
-- SHOPTEMPLE: MIGRATE EXISTING DATABASE TO PAYMENT SYSTEM
-- Run once on each existing database.
-- Assumes existing monetary values are already in IRR.
-- MySQL 8.0.16+
-- =====================================================


-- =====================================================
-- 1. UPDATE ORDERS
-- =====================================================

ALTER TABLE orders
ADD COLUMN payment_status ENUM(
    'unpaid',
    'paid',
    'refunded'
) NOT NULL DEFAULT 'unpaid';

ALTER TABLE orders
ADD COLUMN updated_at TIMESTAMP NOT NULL
DEFAULT CURRENT_TIMESTAMP
ON UPDATE CURRENT_TIMESTAMP;


-- =====================================================
-- 2. CONVERT MONETARY VALUES TO WHOLE RIAL
-- =====================================================

UPDATE products
SET price = ROUND(price);

UPDATE orders
SET total_amount = ROUND(total_amount);

UPDATE order_items
SET price_per_unit = ROUND(price_per_unit);


ALTER TABLE products
MODIFY price BIGINT UNSIGNED NOT NULL;

ALTER TABLE orders
MODIFY total_amount BIGINT UNSIGNED NOT NULL;

ALTER TABLE order_items
MODIFY price_per_unit BIGINT UNSIGNED NOT NULL;


-- =====================================================
-- 3. UPDATE ORDER ITEMS
-- Preserve existing product names as purchase snapshots.
-- =====================================================

ALTER TABLE order_items
ADD COLUMN product_name VARCHAR(255) NULL;

UPDATE order_items oi
JOIN products p
    ON oi.product_id = p.product_id
SET oi.product_name = p.name;

ALTER TABLE order_items
MODIFY product_name VARCHAR(255) NOT NULL;

ALTER TABLE order_items
ADD CONSTRAINT chk_order_items_quantity
CHECK (quantity > 0);


-- =====================================================
-- 4. CREATE PAYMENTS TABLE
-- Each order can have multiple payment attempts.
-- =====================================================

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

    UNIQUE KEY uq_payments_authority (gateway, authority),
    UNIQUE KEY uq_payments_ref_id (gateway, ref_id),

    INDEX idx_payments_order (order_id),
    INDEX idx_payments_status (status),

    CONSTRAINT chk_payments_amount CHECK (amount > 0),

    CONSTRAINT fk_payments_orders
        FOREIGN KEY (order_id)
        REFERENCES orders(order_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
