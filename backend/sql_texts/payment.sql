
-- =====================================================
-- SHOPTEMPLE: MIGRATE EXISTING DATABASE TO PAYMENT SYSTEM
-- Run once on each existing database.
-- Assumes existing monetary values are already in IRR.
-- =====================================================

-- 1. Add payment status to existing orders
ALTER TABLE orders
ADD COLUMN payment_status ENUM(
    'unpaid',
    'paid',
    'refunded'
) NOT NULL DEFAULT 'unpaid';


-- 2. Convert existing monetary values to whole Rial
-- Explicit rounding avoids relying on implicit type conversion.

UPDATE products
SET price = ROUND(price);

UPDATE orders
SET total_amount = ROUND(total_amount);

UPDATE order_items
SET price_per_unit = ROUND(price_per_unit);


-- 3. Change monetary columns to integer Rial

ALTER TABLE products
MODIFY price BIGINT UNSIGNED NOT NULL;

ALTER TABLE orders
MODIFY total_amount BIGINT UNSIGNED NOT NULL;

ALTER TABLE order_items
MODIFY price_per_unit BIGINT UNSIGNED NOT NULL;


-- 4. Create payments table

CREATE TABLE payments (
    payment_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    order_id INT NOT NULL,
    user_id INT NOT NULL,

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

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    paid_at TIMESTAMP NULL DEFAULT NULL,
    expires_at TIMESTAMP NULL DEFAULT NULL,

    PRIMARY KEY (payment_id),

    UNIQUE KEY uq_payments_authority (authority),

    INDEX idx_payment_order (order_id),
    INDEX idx_payment_user (user_id),
    INDEX idx_payment_status (status),

    CONSTRAINT fk_payments_orders
        FOREIGN KEY (order_id)
        REFERENCES orders(order_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT fk_payments_users
        FOREIGN KEY (user_id)
        REFERENCES users(user_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
