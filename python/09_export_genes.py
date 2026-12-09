import json, os
import numpy as np
import scanpy as sc
from contract import OUT, load_manifest, save_manifest, write_u8, sync_provenance
from provenance import record

adata = sc.read_h5ad("out/03_clustered.h5ad")
manifest = load_manifest()

# اختر بعض الجينات المهمة
genes = ["CD3E", "CD8A", "MS4A1", "LYZ", "NKG7", "S100A8", "PPBP", "IL7R"]
# تأكد أنها موجودة
genes = [g for g in genes if g in adata.raw.var_names]
print("exporting genes:", genes)

os.makedirs(f"{OUT}/genes", exist_ok=True)
index = {}

for gene in genes:
    x = adata.raw[:, gene].X
    x = x.toarray().flatten() if hasattr(x, "toarray") else np.asarray(x).flatten()
    
    # Percentile clip (أفضل من max)
    nz = x[x > 0]
    hi = float(np.percentile(nz, 99)) if nz.size else 1.0
    v = np.clip(x / hi, 0, 1)
    
    # 0 = not detected
    b = np.zeros(v.shape, dtype=np.uint8)
    expressed = x > 0
    b[expressed] = 1 + np.round(v[expressed] * 254).astype(np.uint8)
    
    fname = f"genes/{gene}.u8"
    write_u8(fname, b)
    index[gene] = {"file": fname, "scale": "percentile_99", "hi": hi, "zero_is_not_detected": True}

with open(f"{OUT}/genes.json", "w") as f:
    json.dump({"genes": index}, f, indent=2)

manifest["genes"] = "genes.json"
save_manifest(manifest)
record("export_genes", genes=genes, scaling="percentile_99_with_zero")
sync_provenance()
print("done")