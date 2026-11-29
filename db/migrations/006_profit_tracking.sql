-- Product cost price is nullable: blank means "not recorded yet".
ALTER TABLE products ADD COLUMN IF NOT EXISTS cost_price NUMERIC(12,2);

-- Cost is snapshotted at sale time so later cost edits do not rewrite history.
ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS cost_at_sale NUMERIC(12,2);

CREATE INDEX IF NOT EXISTS idx_sale_items_product_id ON sale_items (product_id);
