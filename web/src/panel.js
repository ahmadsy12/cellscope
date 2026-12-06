import { request, cancel } from './socket.js';
import { fetchGene } from './api.js';
import { selectedIndices, clearSelection } from './selection.js';

let current = null, timer = null, explainFn = null;

export function initPanel(onGene) {
  const status = document.getElementById('de-status');
  const table = document.getElementById('de-table');
  document.getElementById('de-clear').addEventListener('click', clearSelection);

  document.addEventListener('selectionchange', () => {
    clearTimeout(timer);
    timer = setTimeout(update, 300);
  });

  async function update() {
    cancel(current);
    const a = selectedIndices();
    if (!a.length) {
      status.textContent = 'Shift + drag to select cells';
      table.replaceChildren();
      return;
    }
    status.textContent = `${a.length} cells selected: computing...`;
    current = request('compare', { a, b: null });
    try {
      renderTable(table, await current, onGene);
      status.textContent = `${a.length} cells vs. all other cells`;
    } catch (err) {
      if (err.message !== 'cancelled') status.textContent = String(err);
    }
  }

  explainFn = async function explainCell(cellIdx, targetCluster = null) {
    cancel(current);
    status.textContent = `Explaining cell #${cellIdx}...`;
    current = request('explain', {
      cell_idx: cellIdx,
      target_cluster: targetCluster,
      top_k: 8,
      budget: 256,
    });
    try {
      const res = await current;
      const rows = (res.features || []).map((f) => ({
        gene: f.gene,
        shapley: f.shapley,
        value: f.value,
      }));
      renderTable(table, rows, onGene);
      const pred = typeof res.prediction === 'number' ? res.prediction.toFixed(2) : res.prediction;
      status.textContent = `Cell #${res.cell_idx} (cluster ${res.cluster} -> target ${res.target_cluster}, score ${pred})`;
    } catch (err) {
      if (err.message !== 'cancelled') status.textContent = String(err);
    }
  };
}

export function requestCellExplanation(cellIdx, targetCluster = null) {
  if (explainFn) explainFn(cellIdx, targetCluster);
}

function renderTable(table, rows, onGene) {
  table.replaceChildren();
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const head = table.createTHead().insertRow();
  for (const k of keys) {
    const th = document.createElement('th');
    th.textContent = k;
    head.appendChild(th);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const k of keys) {
      const v = row[k];
      tr.insertCell().textContent = typeof v === 'number'
        ? (Math.abs(v) < 0.01 ? v.toExponential(1) : v.toFixed(2))
        : v;
    }
    const symbol = row.names ?? row.gene;
    tr.tabIndex = 0;
    tr.addEventListener('click', async () => {
      const data = await fetchGene(symbol);
      if (data) onGene(symbol, data);
    });
  }
}
