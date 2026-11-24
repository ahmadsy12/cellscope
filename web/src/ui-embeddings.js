import { listEmbeddings, loadPreservation } from './embeddings.js';
import { morphTo } from './morph.js';
import { showCompare, hideCompare } from './compare.js';

export function initEmbeddingUI() {
  const { manifest } = window.cs;
  const main = document.getElementById('embedding');
  for (const name of listEmbeddings(manifest)) {
    const e = manifest.embeddings[name];
    main.add(new Option(e.trustworthiness !== undefined ? `${name} (T = ${e.trustworthiness})` : name, name));
  }
  main.value = window.cs.embedding;
  main.addEventListener('change', async () => {
    await morphTo(main.value);
    if (window.cs.onEmbeddingChanged) {
      await window.cs.onEmbeddingChanged(main.value);
    }
  });

  const other = document.getElementById('compare-with');
  const toggle = document.getElementById('compare');
  for (const name of listEmbeddings(manifest)) other.add(new Option(name, name));
  other.value = listEmbeddings(manifest).find((n) => n !== main.value);
  const updateCompare = () => (toggle.checked ? showCompare(other.value) : hideCompare());
  toggle.addEventListener('change', updateCompare);
  other.addEventListener('change', updateCompare);
}