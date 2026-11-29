ALTER TABLE products
  ADD COLUMN IF NOT EXISTS reorder_point INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_stock INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS lead_time_days INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS product_batches (
  id BIGSERIAL PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  batch_number VARCHAR(100) NOT NULL,
  expiry_date DATE,
  received_date DATE NOT NULL DEFAULT CURRENT_DATE,
  supplier VARCHAR(150),
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  initial_quantity INTEGER NOT NULL DEFAULT 0 CHECK (initial_quantity >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (product_id, batch_number)
);

CREATE TABLE IF NOT EXISTS product_serials (
  id BIGSERIAL PRIMARY KEY,
  batch_id BIGINT NOT NULL REFERENCES product_batches(id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  serial_number VARCHAR(150) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'IN_STOCK' CHECK (status IN ('IN_STOCK', 'SOLD', 'RETURNED', 'DAMAGED')),
  sold_sale_id BIGINT REFERENCES sales(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sale_item_batches (
  id BIGSERIAL PRIMARY KEY,
  sale_item_id BIGINT NOT NULL REFERENCES sale_items(id) ON DELETE CASCADE,
  batch_id BIGINT NOT NULL REFERENCES product_batches(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  serial_numbers TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_batches_product_expiry ON product_batches (product_id, expiry_date);
CREATE INDEX IF NOT EXISTS idx_serials_product_status ON product_serials (product_id, status);
CREATE INDEX IF NOT EXISTS idx_sale_item_batches_sale ON sale_item_batches (sale_item_id);
