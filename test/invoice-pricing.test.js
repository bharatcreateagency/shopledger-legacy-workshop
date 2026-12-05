const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');

function makeOrder(overrides = {}) {
  return {
    id: 1001,
    date: '05/12/2026',
    customer: 'Test Customer',
    paymentMode: 'cash',
    status: 'completed',
    coupon: '',
    items: [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 1 }],
    ...overrides
  };
}

test('invoice applies the same HSN GST slab and total as pricing', () => {
  const order = makeOrder();
  const billed = pricing.computeTotals(order.items, order.coupon);
  const printed = invoice.computeInvoiceFigures(order);

  assert.equal(billed.subtotal, 100);
  assert.equal(billed.tax, 5);
  assert.equal(billed.total, 105);
  assert.equal(billed.lines[0].gstPercent, 5);

  assert.equal(printed.tax, billed.tax);
  assert.equal(printed.total, billed.total);
  assert.equal(printed.rows[0].gstPercent, billed.lines[0].gstPercent);
});

test('invoice coupon discount and tax match pricing', () => {
  const order = makeOrder({
    coupon: 'SAVE10',
    items: [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 1000, qty: 1 }]
  });
  const billed = pricing.computeTotals(order.items, order.coupon);
  const printed = invoice.computeInvoiceFigures(order);

  assert.equal(billed.discount, 100);
  assert.equal(billed.tax, 45);
  assert.equal(billed.total, 945);

  assert.equal(printed.tax, billed.tax);
  assert.equal(printed.discount, billed.discount);
  assert.equal(printed.total, billed.total);
});

test('explicit gstRate remains consistent between invoice and pricing', () => {
  const order = makeOrder({
    items: [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', gstRate: 5, price: 100, qty: 1 }]
  });
  const billed = pricing.computeTotals(order.items, '');
  const printed = invoice.computeInvoiceFigures(order);

  assert.equal(billed.tax, 5);
  assert.equal(printed.tax, 5);
  assert.equal(billed.total, 105);
  assert.equal(printed.total, 105);
});

test('rendered invoice omits reconciliation warning when it matches stored billed total', () => {
  const order = makeOrder({ total: 105 });
  const html = invoice.render(order);

  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('invoice figures match the totals and GST lines charged by pricing for HSN items and coupons', () => {
  const order = makeOrder({
    coupon: 'SAVE10',
    items: [
      { id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 1000, qty: 1 },
      { id: 2, name: 'Ghee', sku: 'GHEE-1', hsn: '0405', price: 500, qty: 1 }
    ]
  });
  const billed = pricing.computeTotals(order.items, order.coupon);
  const printed = invoice.computeInvoiceFigures(order);

  assert.equal(printed.subtotal, billed.subtotal);
  assert.equal(printed.discount, billed.discount);
  assert.equal(printed.tax, billed.tax);
  assert.equal(printed.cgst, billed.cgst);
  assert.equal(printed.sgst, billed.sgst);
  assert.equal(printed.total, billed.total);
  assert.deepEqual(printed.rows.map(row => row.gstPercent), billed.lines.map(line => line.gstPercent));
  assert.deepEqual(printed.rows.map(row => row.lineTax), billed.lines.map(line => line.tax));
});
