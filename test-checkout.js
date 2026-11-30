/**
 * Automated Test Suite for StockPilot Checkout and Inventory Management
 *
 * Tests:
 * 1. Multiple Product Checkout:
 *    - Adds 2 different products to a single cart.
 *    - Completes the sale transaction.
 *    - Confirms both stock quantities decrease accurately.
 *    - Confirms sales, sale_items, and inventory_movements records are created.
 *
 * 2. Error Handling & Atomicity:
 *    - Insufficient stock: Attempts to checkout more stock than available.
 *    - Invalid quantities: Tests 0, negative values, non-integers, and duplicates.
 *    - Deleted products: Tests checkout with soft-deleted (is_active = false) products.
 *    - Ensures failed checkouts trigger ROLLBACK and do NOT change any inventory.
 */

const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'inventory_management',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'admin',
});

class CheckoutError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

/**
 * Executes a checkout transaction matching app/api/sales/route.ts
 */
async function processCheckout({ paymentMethod, items }) {
  if (
    paymentMethod !== 'CASH' &&
    paymentMethod !== 'UPI' &&
    paymentMethod !== 'CARD'
  ) {
    throw new CheckoutError('Choose Cash, UPI or Card as the payment method', 400);
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new CheckoutError('Add at least one product to the sale', 400);
  }

  const seenProductIds = new Set();
  const validatedItems = [];

  for (const item of items) {
    const productId = Number(item.productId);
    const quantity = Number(item.quantity);

    if (
      !Number.isInteger(productId) ||
      productId <= 0 ||
      !Number.isInteger(quantity) ||
      quantity <= 0 ||
      seenProductIds.has(productId)
    ) {
      throw new CheckoutError(
        'Each product must have a unique ID and a valid quantity',
        400
      );
    }

    seenProductIds.add(productId);
    validatedItems.push({ productId, quantity });
  }

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query('BEGIN');
    transactionStarted = true;

    const productIds = validatedItems.map((i) => i.productId).sort((a, b) => a - b);
    const productResult = await client.query(
      `SELECT id, name, price::text AS price, quantity
       FROM products
       WHERE id = ANY($1::int[])
       AND is_active = TRUE
       ORDER BY id
       FOR UPDATE`,
      [productIds]
    );

    if (productResult.rows.length !== validatedItems.length) {
      throw new CheckoutError('One or more products could not be found', 404);
    }

    const productsById = new Map(
      productResult.rows.map((p) => [p.id, p])
    );

    for (const item of validatedItems) {
      const product = productsById.get(item.productId);
      if (!product) {
        throw new CheckoutError('One or more products could not be found', 404);
      }
      if (product.quantity < item.quantity) {
        throw new CheckoutError(
          `Insufficient stock for ${product.name}. Only ${product.quantity} available.`,
          409
        );
      }
    }

    const saleResult = await client.query(
      `INSERT INTO sales (total_amount, payment_method)
       VALUES (0, $1)
       RETURNING id, created_at AS "createdAt"`,
      [paymentMethod]
    );
    const saleId = saleResult.rows[0].id;
    const saleItems = [];

    for (const item of validatedItems) {
      const product = productsById.get(item.productId);

      const saleItemResult = await client.query(
        `INSERT INTO sale_items
          (sale_id, product_id, product_name, quantity, price_at_sale, subtotal)
         VALUES ($1, $2, $3, $4::integer, $5::numeric, ($5::numeric * $4::integer))
         RETURNING product_name AS "productName", quantity, price_at_sale AS "priceAtSale", subtotal`,
        [saleId, product.id, product.name, item.quantity, product.price]
      );
      saleItems.push(saleItemResult.rows[0]);

      await client.query(
        `UPDATE products
         SET quantity = quantity - $1
         WHERE id = $2`,
        [item.quantity, product.id]
      );

      await client.query(
        `INSERT INTO inventory_movements
          (product_id, movement_type, quantity, sale_id)
         VALUES ($1, 'REMOVE', $2, $3)`,
        [product.id, item.quantity, saleId]
      );
    }

    const totalResult = await client.query(
      `SELECT COALESCE(SUM(subtotal), 0)::text AS "totalAmount"
       FROM sale_items
       WHERE sale_id = $1`,
      [saleId]
    );
    const totalAmount = totalResult.rows[0].totalAmount;

    await client.query(
      `UPDATE sales
       SET total_amount = $1::numeric
       WHERE id = $2`,
      [totalAmount, saleId]
    );

    await client.query('COMMIT');
    transactionStarted = false;

    return {
      success: true,
      saleId,
      totalAmount: Number(totalAmount),
      items: saleItems,
    };
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackErr) {
        console.error('Rollback error:', rollbackErr);
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

async function getProductStock(productId) {
  const res = await pool.query('SELECT quantity, is_active FROM products WHERE id = $1', [productId]);
  return res.rows[0];
}

async function runTests() {
  console.log('='.repeat(70));
  console.log('🧪 RUNNING INVENTORY CHECKOUT & ERROR HANDLING TEST SUITE');
  console.log('='.repeat(70));

  let passedTests = 0;
  let totalTests = 0;

  function assert(condition, testName, details = '') {
    totalTests++;
    if (condition) {
      console.log(`  ✅ PASS: ${testName} ${details ? '(' + details + ')' : ''}`);
      passedTests++;
    } else {
      console.error(`  ❌ FAIL: ${testName} ${details ? '(' + details + ')' : ''}`);
    }
  }

  try {
    // 0. Clean & Seed Test Products
    console.log('\n[SETUP] Seeding clean test products into database...');
    await pool.query(`
      DELETE FROM sales
      WHERE id IN (
        SELECT DISTINCT sale_id
        FROM sale_items
        WHERE product_id IN (
          SELECT id FROM products WHERE barcode LIKE 'TEST-CHECKOUT-%'
        )
      )
    `);
    await pool.query("DELETE FROM products WHERE barcode LIKE 'TEST-CHECKOUT-%'");

    const p1Res = await pool.query(
      `INSERT INTO products (name, category, price, quantity, minimum_stock, barcode, is_active)
       VALUES ('Mechanical Keyboard', 'Electronics', 3500.00, 20, 5, 'TEST-CHECKOUT-001', TRUE)
       RETURNING id, name, quantity, price`
    );
    const prod1 = p1Res.rows[0];

    const p2Res = await pool.query(
      `INSERT INTO products (name, category, price, quantity, minimum_stock, barcode, is_active)
       VALUES ('Wireless Mouse', 'Electronics', 1200.00, 15, 3, 'TEST-CHECKOUT-002', TRUE)
       RETURNING id, name, quantity, price`
    );
    const prod2 = p2Res.rows[0];

    const p3Res = await pool.query(
      `INSERT INTO products (name, category, price, quantity, minimum_stock, barcode, is_active)
       VALUES ('USB-C Cable', 'Accessories', 450.00, 10, 2, 'TEST-CHECKOUT-003', TRUE)
       RETURNING id, name, quantity, price`
    );
    const prod3 = p3Res.rows[0];

    console.log(`  Product 1: "${prod1.name}" (ID: ${prod1.id}), Initial Stock: ${prod1.quantity}, Price: ₹${prod1.price}`);
    console.log(`  Product 2: "${prod2.name}" (ID: ${prod2.id}), Initial Stock: ${prod2.quantity}, Price: ₹${prod2.price}`);
    console.log(`  Product 3: "${prod3.name}" (ID: ${prod3.id}), Initial Stock: ${prod3.quantity}, Price: ₹${prod3.price}`);

    // TEST 1: Multiple Product Checkout
    console.log('\n' + '-'.repeat(70));
    console.log('TEST 1: Multiple Product Checkout (Add 2 products to cart & checkout)');
    console.log('-'.repeat(70));

    const cart = [
      { productId: prod1.id, quantity: 4 }, // buy 4 keyboards (20 -> 16)
      { productId: prod2.id, quantity: 3 }, // buy 3 mice (15 -> 12)
    ];

    console.log(`  Attempting checkout with:`);
    console.log(`    - 4x "${prod1.name}"`);
    console.log(`    - 3x "${prod2.name}"`);

    const saleResult = await processCheckout({
      paymentMethod: 'UPI',
      items: cart,
    });

    assert(saleResult.success === true, 'Sale transaction succeeded', `Sale ID #${saleResult.saleId}`);
    assert(saleResult.totalAmount === 4 * 3500 + 3 * 1200, 'Sale total calculated correctly', `Total: ₹${saleResult.totalAmount} (expected ₹17600)`);

    const p1After = await getProductStock(prod1.id);
    const p2After = await getProductStock(prod2.id);

    assert(p1After.quantity === 16, `Product 1 stock decreased correctly (20 - 4 = 16)`, `Actual: ${p1After.quantity}`);
    assert(p2After.quantity === 12, `Product 2 stock decreased correctly (15 - 3 = 12)`, `Actual: ${p2After.quantity}`);

    // Verify inventory movements
    const movementsRes = await pool.query(
      `SELECT product_id, movement_type, quantity
       FROM inventory_movements
       WHERE sale_id = $1
       ORDER BY product_id`,
      [saleResult.saleId]
    );

    assert(movementsRes.rows.length === 2, 'Two REMOVE inventory movements logged for the sale');
    assert(
      movementsRes.rows[0].quantity === 4 && movementsRes.rows[0].movement_type === 'REMOVE',
      'Inventory movement for Product 1 recorded accurately',
      `Type: ${movementsRes.rows[0].movement_type}, Qty: ${movementsRes.rows[0].quantity}`
    );
    assert(
      movementsRes.rows[1].quantity === 3 && movementsRes.rows[1].movement_type === 'REMOVE',
      'Inventory movement for Product 2 recorded accurately',
      `Type: ${movementsRes.rows[1].movement_type}, Qty: ${movementsRes.rows[1].quantity}`
    );

    // TEST 2: Error Handling - Insufficient Stock
    console.log('\n' + '-'.repeat(70));
    console.log('TEST 2: Error Handling - Insufficient Stock (Quantity exceeds stock)');
    console.log('-'.repeat(70));

    const p1CurrentStock = p1After.quantity; // 16
    const p2CurrentStock = p2After.quantity; // 12

    let insufficientStockError = null;
    try {
      await processCheckout({
        paymentMethod: 'CASH',
        items: [
          { productId: prod1.id, quantity: 2 }, // valid (has 16)
          { productId: prod2.id, quantity: 99 }, // INSUFFICIENT (only 12 available)
        ],
      });
    } catch (err) {
      insufficientStockError = err;
    }

    assert(
      insufficientStockError !== null && insufficientStockError.status === 409,
      'Checkout rejected with HTTP 409 Conflict on insufficient stock',
      insufficientStockError?.message
    );

    // Confirm inventory did NOT change
    const p1AfterFailed = await getProductStock(prod1.id);
    const p2AfterFailed = await getProductStock(prod2.id);

    assert(
      p1AfterFailed.quantity === p1CurrentStock,
      'Product 1 stock unchanged after failed checkout (Rollback verified)',
      `Stock remains: ${p1AfterFailed.quantity}`
    );
    assert(
      p2AfterFailed.quantity === p2CurrentStock,
      'Product 2 stock unchanged after failed checkout (Rollback verified)',
      `Stock remains: ${p2AfterFailed.quantity}`
    );

    // TEST 3: Error Handling - Invalid Quantities
    console.log('\n' + '-'.repeat(70));
    console.log('TEST 3: Error Handling - Invalid Quantities (Zero, Negative, Decimal, Duplicates)');
    console.log('-'.repeat(70));

    const invalidCases = [
      { name: 'Zero quantity', items: [{ productId: prod1.id, quantity: 0 }] },
      { name: 'Negative quantity', items: [{ productId: prod1.id, quantity: -5 }] },
      { name: 'Decimal/Float quantity', items: [{ productId: prod1.id, quantity: 2.5 }] },
      { name: 'Duplicate product in cart', items: [{ productId: prod1.id, quantity: 1 }, { productId: prod1.id, quantity: 2 }] },
    ];

    for (const testCase of invalidCases) {
      let errCaught = null;
      try {
        await processCheckout({
          paymentMethod: 'CARD',
          items: testCase.items,
        });
      } catch (err) {
        errCaught = err;
      }

      assert(
        errCaught !== null && errCaught.status === 400,
        `Rejected ${testCase.name} with HTTP 400`,
        errCaught?.message
      );
    }

    // Verify stock still intact
    const p1AfterInvalid = await getProductStock(prod1.id);
    assert(
      p1AfterInvalid.quantity === p1CurrentStock,
      'Inventory remained untouched across all invalid quantity attempts',
      `Stock remains: ${p1AfterInvalid.quantity}`
    );

    // TEST 4: Error Handling - Deleted Products
    console.log('\n' + '-'.repeat(70));
    console.log('TEST 4: Error Handling - Deleted Products (Soft-deleted is_active = FALSE)');
    console.log('-'.repeat(70));

    // Soft-delete Product 3
    await pool.query('UPDATE products SET is_active = FALSE WHERE id = $1', [prod3.id]);
    console.log(`  Soft-deleted Product 3 (ID: ${prod3.id}) by setting is_active = FALSE.`);

    let deletedProductError = null;
    try {
      await processCheckout({
        paymentMethod: 'CASH',
        items: [
          { productId: prod1.id, quantity: 1 }, // valid active product
          { productId: prod3.id, quantity: 1 }, // DELETED product
        ],
      });
    } catch (err) {
      deletedProductError = err;
    }

    assert(
      deletedProductError !== null && deletedProductError.status === 404,
      'Checkout with deleted product rejected with HTTP 404 Not Found',
      deletedProductError?.message
    );

    const p1AfterDeletedAttempt = await getProductStock(prod1.id);
    assert(
      p1AfterDeletedAttempt.quantity === p1CurrentStock,
      'Active product stock untouched when cart contains deleted product (Atomic Rollback)',
      `Stock remains: ${p1AfterDeletedAttempt.quantity}`
    );

    // Cleanup test products
    console.log('\n[CLEANUP] Cleaning up test data from database...');
    await pool.query(`
      DELETE FROM sales
      WHERE id IN (
        SELECT DISTINCT sale_id
        FROM sale_items
        WHERE product_id IN (
          SELECT id FROM products WHERE barcode LIKE 'TEST-CHECKOUT-%'
        )
      )
    `);
    await pool.query("DELETE FROM products WHERE barcode LIKE 'TEST-CHECKOUT-%'");
    console.log('  Cleaned up test products and test sales successfully.');

    console.log('\n' + '='.repeat(70));
    console.log(`📊 TEST SUMMARY: ${passedTests}/${totalTests} Tests Passed`);
    console.log('='.repeat(70));

  } catch (err) {
    console.error('\n💥 Unexpected test runner error:', err);
  } finally {
    await pool.end();
  }
}

runTests();
