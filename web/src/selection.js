let selection = null;

export function setSelection(indices, mode = 'replace') {
  if (!window.cs || !window.cs.points || !window.cs.uniforms || !window.cs.manifest) return;
  const { points, uniforms, manifest } = window.cs;
  if (!selection) selection = new Uint8Array(manifest.n_cells);
  if (mode === 'replace') selection.fill(0);
  for (const i of indices) selection[i] = mode === 'subtract' ? 0 : 1;
  const marks = points.geometry.attributes.aSelected;
  if (marks) {
    marks.array.set(selection);
    marks.needsUpdate = true;
  }
  if (uniforms.uDimOthers) uniforms.uDimOthers.value = hasSelection() ? 1 : 0;
  document.dispatchEvent(new CustomEvent('selectionchange', { detail: selectedIndices().length }));
}

export const clearSelection = () => setSelection([], 'replace');
export const hasSelection = () => !!selection && selection.some((v) => v === 1);
export function selectedIndices() {
  const out = [];
  if (selection) for (let i = 0; i < selection.length; i++) if (selection[i]) out.push(i);
  return out;
}
