import { Types } from 'mongoose';
import { categories, suppliers, products, archivedProducts } from './sampleInventory.js';

const day = 86400000;
const id = () => new Types.ObjectId();
const receipts = ['Supplier delivery', 'Warehouse restocking', 'Customer return'];
const issues = ['Customer order', 'Office equipment allocation', 'Supplier return', 'Damaged product'];

// Build the ledger backwards from each advertised balance, then replay it forwards.
function movements(product, i, ago, users) {
  const restockedTwice = i % 4 !== 0;
  const firstSale = 2 + (i * 7) % 6;
  const lastSale = 2 + (i * 5) % 7;
  const receipt = 1 + i % 4;
  const topUp = restockedTwice ? 1 + i % 2 : 0;
  const opening = product.quantity + firstSale + lastSale - receipt - topUp;
  const recent = (i * 17) % 40;
  const events = [
    [product.createdAt, opening, 'Opening Stock', users.manager],
    [ago(24 - i / 10), receipt, receipts[i % 3], users.admin],
    [ago(19 - (i * 11 % 40) / 6), -firstSale, issues[i % 4], users.staff],
  ];
  if (topUp) {
    events.push([recent === 1 ? ago(1000 / day) : ago(12 - recent / 4),
      topUp, receipts[(i + 1) % 3], users.manager]);
  }
  events.push([recent <= 1 ? ago(recent * 500 / day) : ago(recent / 20),
    -lastSale, issues[(i + 1) % 4], users.staff]);

  let balance = 0;
  return events.map(([at, delta, reason, actor]) => {
    const previousQuantity = balance;
    balance += delta;
    if (balance < 0 || !delta) throw new Error('Invalid demo movement for ' + product.sku);
    return {
      product: product._id, user: actor._id, actorName: actor.name, actorRole: actor.role,
      type: delta > 0 ? 'add' : 'remove', reason, quantity: Math.abs(delta),
      previousQuantity, newQuantity: balance, createdAt: at, updatedAt: at,
    };
  });
}

export function buildDemo(users, now) {
  const ago = days => new Date(now.getTime() - Math.round(days * day));
  const activeCategories = new Set(products.map(p => p.sku.split('-')[0]));
  const activeSuppliers = new Set(products.map(p => p.supplier));
  const archived = days => ({ isArchived: true, archivedAt: ago(days), archivedBy: users.admin._id });
  const categoryMap = new Map(Object.entries(categories).map(([key, [name, description]], i) =>
    [key, { _id: id(), name, description, createdAt: ago(36 - i / 10), updatedAt: ago(34),
      ...(!activeCategories.has(key) && archived(2)) }]));
  const supplierMap = new Map(Object.entries(suppliers).map(([key, [name, contact, city]], i) =>
    [key, { _id: id(), name, contact, email: key + '@example.com',
      phone: '+91 00000 ' + (10001 + i), address: (21 + i) + ' Demo Park, ' + city + ', India',
      createdAt: ago(34 - i / 10), updatedAt: ago(32), ...(!activeSuppliers.has(key) && archived(2)) }]));

  const logs = [];
  const activity = [];
  function record(item, action, actor, at) {
    activity.push({ at, actorId: actor._id, actor: actor.name, role: actor.role,
      action, target: item.name, detail: String(item._id) });
  }
  const catalog = [...products, ...archivedProducts].map((row, i) => {
    const active = i < products.length;
    const createdAt = ago(active ? 29.9 - i / 8 : 31);
    const product = {
      ...row, _id: id(), createdAt, category: categoryMap.get(row.sku.split('-')[0])._id,
      supplier: supplierMap.get(row.supplier)._id,
    };
    record(product, 'Added product', users.manager, createdAt);
    if (active) {
      const history = movements(product, i, ago, users);
      logs.push(...history);
      product.updatedAt = history.at(-1).createdAt;
    } else {
      Object.assign(product, archived(4 + (i - products.length) / 2));
    }
    return product;
  });

  for (const [items, type] of [[catalog, 'product'], [categoryMap.values(), 'category'], [supplierMap.values(), 'supplier']]) {
    for (const item of items) {
      if (!item.isArchived) continue;
      item.updatedAt = item.archivedAt;
      record(item, 'Archived ' + type, users.admin, item.archivedAt);
    }
  }
  return { categories: [...categoryMap.values()], suppliers: [...supplierMap.values()],
    products: catalog, inventorylogs: logs, activities: activity };
}
