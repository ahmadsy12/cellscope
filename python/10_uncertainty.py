print('=== uncertainty ===')
import numpy as np
import scanpy as sc
from contract import OUT, load_manifest, save_manifest, write_u8, sync_provenance
from provenance import record

adata = sc.read_h5ad('out/03_clustered.h5ad')
manifest = load_manifest()

# Uncertainty بسيط: 1 - max posterior من Leiden (نستخدم entropy تقريبية)
# أو نستخدم المسافة إلى أقرب cluster center
from sklearn.neighbors import NearestNeighbors

X = adata.obsm['X_pca'][:, :30]
codes = adata.obs['cluster'].cat.codes.to_numpy()

# احسب مركز كل cluster
centers = np.array([X[codes == k].mean(axis=0) for k in range(codes.max()+1)])
nn = NearestNeighbors(n_neighbors=1).fit(centers)
dist, _ = nn.kneighbors(X)
dist = dist.flatten()

# حول إلى 0..1 (أعلى = أكثر عدم يقين)
hi = np.percentile(dist, 95)
u = np.clip(dist / hi, 0, 1)
b = np.round(u * 255).astype(np.uint8)

write_u8('obs_uncertainty.u8', b)
manifest['obs']['uncertainty'] = {
    'file': 'obs_uncertainty.u8',
    'type': 'quantitative',
    'description': 'distance to nearest cluster center (higher = more uncertain)'
}
save_manifest(manifest)
record('uncertainty', method='distance_to_cluster_center')
sync_provenance()
print('wrote uncertainty for', len(b), 'cells')
