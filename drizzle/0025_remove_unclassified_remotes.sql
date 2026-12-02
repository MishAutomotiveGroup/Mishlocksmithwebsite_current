-- Preserve legacy remotes that are already assigned to a key record, then remove
-- leftover unclassified remote products and their stock-only references.
UPDATE stock_items
SET category = 'key_remote_universal'
WHERE category = 'key_remote'
  AND (
    id IN (SELECT universal_stock_item_id FROM key_records WHERE universal_stock_item_id IS NOT NULL)
    OR id IN (SELECT stock_item_id FROM key_record_universal_options)
  )
  AND NOT EXISTS (
    SELECT 1 FROM stock_items existing
    WHERE existing.category = 'key_remote_universal'
      AND existing.name = stock_items.name
      AND existing.id <> stock_items.id
  );
--> statement-breakpoint

UPDATE stock_items
SET category = 'key_remote_aftermarket'
WHERE category = 'key_remote'
  AND id IN (SELECT aftermarket_stock_item_id FROM key_records WHERE aftermarket_stock_item_id IS NOT NULL)
  AND NOT EXISTS (
    SELECT 1 FROM stock_items existing
    WHERE existing.category = 'key_remote_aftermarket'
      AND existing.name = stock_items.name
      AND existing.id <> stock_items.id
  );
--> statement-breakpoint

UPDATE stock_items
SET category = 'key_remote_oem'
WHERE category = 'key_remote'
  AND id IN (SELECT genuine_oem_stock_item_id FROM key_records WHERE genuine_oem_stock_item_id IS NOT NULL)
  AND NOT EXISTS (
    SELECT 1 FROM stock_items existing
    WHERE existing.category = 'key_remote_oem'
      AND existing.name = stock_items.name
      AND existing.id <> stock_items.id
  );
--> statement-breakpoint

UPDATE key_records
SET universal_stock_item_id = CASE WHEN universal_stock_item_id IN (SELECT id FROM stock_items WHERE category = 'key_remote') THEN NULL ELSE universal_stock_item_id END,
    aftermarket_stock_item_id = CASE WHEN aftermarket_stock_item_id IN (SELECT id FROM stock_items WHERE category = 'key_remote') THEN NULL ELSE aftermarket_stock_item_id END,
    genuine_oem_stock_item_id = CASE WHEN genuine_oem_stock_item_id IN (SELECT id FROM stock_items WHERE category = 'key_remote') THEN NULL ELSE genuine_oem_stock_item_id END,
    key_blank_stock_item_id = CASE WHEN key_blank_stock_item_id IN (SELECT id FROM stock_items WHERE category = 'key_remote') THEN NULL ELSE key_blank_stock_item_id END,
    lishi_stock_item_id = CASE WHEN lishi_stock_item_id IN (SELECT id FROM stock_items WHERE category = 'key_remote') THEN NULL ELSE lishi_stock_item_id END;
--> statement-breakpoint

DELETE FROM key_record_stock_requirements
WHERE stock_item_id IN (SELECT id FROM stock_items WHERE category = 'key_remote');
--> statement-breakpoint

DELETE FROM key_record_equipment_requirements
WHERE stock_item_id IN (SELECT id FROM stock_items WHERE category = 'key_remote');
--> statement-breakpoint

UPDATE booking_stock_usage
SET stock_item_id = NULL
WHERE stock_item_id IN (SELECT id FROM stock_items WHERE category = 'key_remote');
--> statement-breakpoint

DELETE FROM stock_movements
WHERE stock_item_id IN (SELECT id FROM stock_items WHERE category = 'key_remote');
--> statement-breakpoint

DELETE FROM stock_items WHERE category = 'key_remote';
