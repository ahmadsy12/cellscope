import time
import numpy as np
import scanpy as sc
import umap
from scipy.linalg import orthogonal_procrustes
from sklearn.manifold import TSNE, trustworthiness
from sklearn.neighbors import NearestNeighbors

from contract import OUT, load_manifest, save_manifest, sync_provenance, write_f32, write_u8
from provenance import record


def knn(X, k):
    return NearestNeighbors(n_neighbors=k + 1).fit(X).kneighbors(X, return_distance=False)[:, 1:]


def knn_preservation(X_high, X_low, k=15):
    A, B = knn(X_high, k), knn(X_low, k)
    return np.array([len(set(a) & set(b)) / k for a, b in zip(A, B)], dtype=np.float64)


def to_unit_cube(E):
    c = E.mean(axis=0)
    E = E - c
    s = float(np.abs(E).max())
    return E / s, c, s


def align_procrustes(E, ref):
    R, _ = orthogonal_procrustes(E - E.mean(axis=0), ref - ref.mean(axis=0))
    return (E - E.mean(axis=0)) @ R


def main():
    adata = sc.read_h5ad("out/03_clustered.h5ad")
    manifest = load_manifest()
    assert adata.n_obs == manifest["n_cells"], "n_cells mismatch"

    Xp = np.asarray(adata.obsm["X_pca"][:, :30], dtype=np.float64)
    k = 15

    knn(Xp, k).astype("<u4").tofile(f"{OUT}/knn_pca_15.u32")
    manifest["knn"] = {"file": "knn_pca_15.u32", "k": k, "space": "PCA, 30 PCs"}

    raw = {}
    meta = {}

    t0 = time.perf_counter()
    raw["pca"] = np.asarray(adata.obsm["X_pca"][:, :3], dtype=np.float64)
    meta["pca"] = {"method": "pca", "params": {"n_components": 3, "n_pcs": 30}, "runtime_sec": round(time.perf_counter() - t0, 4)}

    t0 = time.perf_counter()
    raw["tsne_p30"] = np.asarray(
        TSNE(n_components=3, perplexity=30, init="pca", random_state=0).fit_transform(Xp),
        dtype=np.float64,
    )
    meta["tsne_p30"] = {"method": "tsne", "params": {"n_components": 3, "perplexity": 30, "init": "pca", "random_state": 0}, "runtime_sec": round(time.perf_counter() - t0, 4)}

    configs = {
        "umap_nn5": {"n_neighbors": 5, "min_dist": 0.3, "random_state": 0},
        "umap_nn15": {"n_neighbors": 15, "min_dist": 0.3, "random_state": 0},
        "umap_nn50": {"n_neighbors": 50, "min_dist": 0.3, "random_state": 0},
        "umap_nn15_seed1": {"n_neighbors": 15, "min_dist": 0.3, "random_state": 1},
    }
    for name, kw in configs.items():
        t0 = time.perf_counter()
        raw[name] = np.asarray(
            umap.UMAP(n_components=3, **kw).fit_transform(Xp),
            dtype=np.float64,
        )
        meta[name] = {"method": "umap", "params": {"n_components": 3, **kw}, "runtime_sec": round(time.perf_counter() - t0, 4)}

    ref = raw["pca"]

    for name, E in raw.items():
        E_aligned = E if name == "pca" else align_procrustes(E, ref)
        E_unit, c, s = to_unit_cube(E_aligned)

        emb_file = f"emb_{name}.f32"
        write_f32(emb_file, E_unit, n_cols=3)

        t_val = float(trustworthiness(Xp, E_aligned, n_neighbors=k))
        pres = knn_preservation(Xp, E_aligned, k=k)
        pres_u8 = np.clip(np.round(pres * 255.0), 0, 255).astype(np.uint8)
        pres_file = f"knnpres_{name}.u8"
        write_u8(pres_file, pres_u8)

        manifest["embeddings"][name] = {
            "file": emb_file,
            "method": meta[name]["method"],
            "params": meta[name]["params"],
            "runtime_sec": meta[name]["runtime_sec"],
            "trustworthiness": round(t_val, 4),
            "normalisation": {"center": c.tolist(), "scale": s},
        }
        manifest["obs"][f"knnpres_{name}"] = {
            "file": pres_file,
            "type": "quantitative",
            "range": [0, 1],
        }
        record("embeddings_part4", name=name, trustworthiness=round(t_val, 4), **meta[name]["params"])

    save_manifest(manifest)
    sync_provenance()
    print("Done.")


if __name__ == "__main__":
    main()