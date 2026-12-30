// Inventory costing — perpetual weighted average.
//
// The single source of truth for item cost. The P&L, balance sheet, inventory
// ledger and write-off screens all use it, so they always agree.
//
// Every movement is replayed in date order:
//   stock in   → average = (value held + value received) / quantity held
//   stock out  → leaves at the current average; the average doesn't change
//   cost adj.  → changes the value held, not the quantity
//
// Overselling is allowed. Units sold before they are in stock take their cost
// from the next stock received. If none has arrived yet, their cost is
// estimated from the last average, or else the item's default purchase price.

const EPSILON = 1e-9;

const normalise = (text) => (text || '').toLowerCase().trim();

// Finds the stock item an invoice line refers to: by its saved link, or else by
// name. Returns undefined for services and anything else not kept in stock.
export const createItemFinder = (biz) => {
  const byId   = new Map();
  const byName = new Map();
  (biz.items || []).forEach(item => {
    byId.set(item.id, item);
    const name = normalise(item.name);
    if (name && !byName.has(name)) byName.set(name, item);
  });
  return (line) => byId.get(line.itemId) || byName.get(normalise(line.description));
};

const defaultCost = (item) => item.purchasePrice || item.costPrice || 0;

// ─── Movements ────────────────────────────────────────────────────────────────

// Every stock movement in the business, grouped by item id. sourceId is the
// invoice, write-off or journal entry the movement came from.
const getMovementsByItem = (biz) => {
  const findItem = createItemFinder(biz);
  const byItem   = new Map((biz.items || []).map(item => [item.id, []]));

  // Opening stock — treated as the first purchase
  (biz.items || []).forEach(item => {
    if (!((item.openingStock || 0) > 0)) return;
    const openingRate = item.openingStockRate || item.costPrice || 0;
    byItem.get(item.id).push({
      id:          'opening',
      date:        item.createdAt || biz.meta?.createdAt || new Date().toISOString(),
      type:        'opening',
      description: 'Opening Stock',
      party:       'Opening balance',
      ref:         null,
      qtyIn:       item.openingStock,
      qtyOut:      0,
      unitCost:    openingRate,
      lineValue:   item.openingStock * openingRate,
    });
  });

  // Purchase invoices — stock in
  (biz.purchaseInvoices || []).forEach(inv => {
    (inv.lines || []).forEach((line, lineIdx) => {
      const qty  = parseFloat(line.qty)  || 0;
      const rate = parseFloat(line.rate) || 0;
      const item = findItem(line);
      if (qty <= 0 || !item) return;
      const ref = `BILL-${inv.number || inv.id.slice(-4)}`;
      byItem.get(item.id).push({
        id:          `pi_${inv.id}_${lineIdx}`,
        sourceId:    inv.id,
        date:        inv.date,
        type:        'purchase',
        description: `Purchase — ${ref}`,
        party:       inv.supplierName || 'Supplier',
        ref,
        qtyIn:       qty,
        qtyOut:      0,
        unitCost:    rate,
        lineValue:   qty * rate,
      });
    });
  });

  // Sales invoices — stock out
  (biz.salesInvoices || []).forEach(inv => {
    (inv.lines || []).forEach((line, lineIdx) => {
      const qty = parseFloat(line.qty) || 0;
      const item = findItem(line);
      if (qty <= 0 || !item) return;
      const ref = `INV-${inv.number || inv.id.slice(-4)}`;
      byItem.get(item.id).push({
        id:          `si_${inv.id}_${lineIdx}`,
        sourceId:    inv.id,
        date:        inv.date,
        type:        'sale',
        description: `Sale — ${ref}`,
        party:       inv.customerName || 'Customer',
        ref,
        qtyIn:       0,
        qtyOut:      qty,
        saleRate:    parseFloat(line.rate) || 0,
      });
    });
  });

  // Write-offs — stock out
  (biz.inventoryWriteOffs || [])
    .filter(w => byItem.has(w.itemId))
    .forEach(w => {
      byItem.get(w.itemId).push({
        id:          `wo_${w.id}`,
        sourceId:    w.id,
        date:        w.date,
        type:        'writeoff',
        description: 'Write-off',
        party:       w.reason || 'Write-off',
        ref:         null,
        qtyIn:       0,
        qtyOut:      w.qty || 0,
      });
    });

  // Journal entries — stock in, stock out, or a cost adjustment
  (biz.journalEntries || []).forEach(je => {
    (je.lines || []).forEach((line, lineIdx) => {
      if (line.accountCategory !== 'inventory' || !byItem.has(line.accountId)) return;
      const movements = byItem.get(line.accountId);

      const qty    = parseFloat(line.qty) || 0;
      const debit  = line.debit  || 0;
      const credit = line.credit || 0;
      if (debit <= 0 && credit <= 0) return;

      const base = {
        id:          `je_${je.id}_${lineIdx}`,
        sourceId:    je.id,
        journalAmount: debit > 0 ? debit : -credit,
        date:        je.date,
        description: `Journal — ${je.description}`,
        party:       'Journal entry',
        ref:         null,
        qtyIn:       0,
        qtyOut:      0,
      };
      if (qty > 0 && debit > 0) {
        movements.push({
          ...base, type: 'journal_in', qtyIn: qty,
          unitCost: debit / qty, lineValue: debit,
        });
      } else if (qty > 0) {
        movements.push({ ...base, type: 'journal_out', qtyOut: qty });
      } else {
        movements.push({
          ...base, type: 'cost_adj', party: 'Cost adjustment',
          unitCost: 0, lineValue: debit > 0 ? debit : -credit,
        });
      }
    });
  });

  return byItem;
};

// Dates have no time, so on the same day stock is received, then adjusted,
// then sold. Opening stock always comes first.
const SAME_DAY_ORDER = {
  opening: 0, purchase: 1, journal_in: 1, cost_adj: 2,
  sale: 3, writeoff: 3, journal_out: 3,
};

const compareMovements = (a, b) => {
  if (a.type === 'opening') return -1;
  if (b.type === 'opening') return 1;
  return new Date(a.date) - new Date(b.date) ||
    SAME_DAY_ORDER[a.type] - SAME_DAY_ORDER[b.type];
};

// ─── Item ledger ──────────────────────────────────────────────────────────────

// Replays one item's movements. Each entry carries its cost (unitCost,
// lineValue) and the position after it (runningQty, runningValue, avgCost).
const replayMovements = (item, itemMovements, upToDate) => {
  const movements = itemMovements
    .filter(m => !upToDate || m.type === 'opening' || m.date <= upToDate)
    .sort(compareMovements);

  let qty     = 0;  // units held; never negative
  let value   = 0;  // cost of the units held
  let lastAvg = 0;  // last known average, kept when stock runs out
  let backlog = []; // oversold units still waiting for a cost

  const entries = movements.map(m => {
    const entry = { ...m };

    if (m.qtyIn > 0) {
      let received = m.qtyIn;
      const unitCost = m.lineValue / m.qtyIn;

      // Give oversold units their cost first
      for (const owed of backlog) {
        const settled = Math.min(owed.qty, received);
        owed.qty             -= settled;
        owed.entry.lineValue += settled * unitCost;
        received             -= settled;
      }
      backlog = backlog.filter(owed => owed.qty > EPSILON);

      qty   += received;
      value += received * unitCost;
      lastAvg = qty > EPSILON ? value / qty : unitCost;
    } else if (m.qtyOut > 0) {
      const covered = Math.min(qty, m.qtyOut);
      const cost    = qty > EPSILON ? covered * (value / qty) : 0;
      entry.lineValue = cost;
      qty   -= covered;
      value -= cost;
      if (covered > 0 && qty <= EPSILON) { qty = 0; value = 0; }

      const short = m.qtyOut - covered;
      if (short > EPSILON) backlog.push({ entry, qty: short });
    } else if (m.type === 'cost_adj') {
      const newValue = Math.max(0, value + m.lineValue);
      entry.lineValue = newValue - value;
      value = newValue;
      if (qty > EPSILON) lastAvg = value / qty;
    }

    entry.runningQty   = qty - backlog.reduce((sum, owed) => sum + owed.qty, 0);
    entry.runningValue = value;
    entry.avgCost      = qty > EPSILON ? value / qty : 0;
    return entry;
  });

  const avgCost = lastAvg || defaultCost(item);

  // Still oversold: estimate the cost until stock arrives
  backlog.forEach(owed => { owed.entry.lineValue += owed.qty * avgCost; });

  entries.forEach(entry => {
    if (entry.qtyOut > 0) entry.unitCost = entry.lineValue / entry.qtyOut;
  });

  return { entries, avgCost };
};

// Ledgers for every item, keyed by item id. Pass upToDate (YYYY-MM-DD) to
// ignore anything dated later.
export const getAllItemLedgers = (biz, upToDate = null) => {
  const byItem = getMovementsByItem(biz);
  return new Map((biz.items || []).map(item =>
    [item.id, replayMovements(item, byItem.get(item.id), upToDate)]
  ));
};

export const getItemLedger = (biz, item, upToDate = null) =>
  getAllItemLedgers(biz, upToDate).get(item.id);

// ─── Report totals ────────────────────────────────────────────────────────────

// Cost of goods sold between two dates (YYYY-MM-DD, inclusive)
export const getCostOfGoodsSold = (biz, startDate, endDate) => {
  const breakdown = [];
  const ledgers   = getAllItemLedgers(biz);

  (biz.items || []).forEach(item => {
    const sales = ledgers.get(item.id).entries.filter(e =>
      e.type === 'sale' && e.date >= startDate && e.date <= endDate
    );
    const qtySold = sales.reduce((sum, e) => sum + e.qtyOut, 0);
    const cogs    = sales.reduce((sum, e) => sum + e.lineValue, 0);
    if (cogs > 0) {
      breakdown.push({ name: item.name, qtySold, avgCost: cogs / qtySold, cogs });
    }
  });

  return {
    total: breakdown.reduce((sum, row) => sum + row.cogs, 0),
    breakdown,
  };
};
