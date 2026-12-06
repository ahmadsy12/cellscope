from __future__ import annotations

import numpy as np
import shapiq


class CellModel:
    """Predicts score of belonging to a target cluster from gene expression."""

    def __init__(self, X, clusters, target_cluster: int, gene_names: list[str]):
        self.X = np.asarray(X)
        self.clusters = np.asarray(clusters)
        self.target_cluster = int(target_cluster)
        self.gene_names = list(gene_names)
        self.n_cells, self.n_genes = self.X.shape
        y = (self.clusters == self.target_cluster).astype(np.float64)
        p_pos = float(np.mean(y))
        self.base_score = float(np.log((p_pos + 1e-6) / (1.0 - p_pos + 1e-6)))
        pos_mask = y > 0.5
        neg_mask = ~pos_mask
        pos_mean = np.asarray(self.X[pos_mask].mean(axis=0)).ravel() if np.any(pos_mask) else np.zeros(self.n_genes)
        neg_mean = np.asarray(self.X[neg_mask].mean(axis=0)).ravel() if np.any(neg_mask) else np.zeros(self.n_genes)
        diff = pos_mean - neg_mean
        norm = float(np.linalg.norm(diff))
        self.weights = (diff / norm) if norm > 0 else np.zeros(self.n_genes)

    def predict(self, S: np.ndarray) -> np.ndarray:
        S = np.asarray(S, dtype=np.float64)
        if S.ndim == 1:
            S = S.reshape(1, -1)
        return self.base_score + S @ self.weights


def explain_cell(model: CellModel, cell_idx: int, top_k: int = 8, budget: int = 512) -> dict:
    idx = int(cell_idx)
    if idx < 0 or idx >= model.n_cells:
        raise IndexError(f"cell_idx {idx} out of range [0, {model.n_cells - 1}]")
    x_row = np.asarray(model.X[idx]).ravel().astype(np.float64)

    # Focus on top candidate genes (by |weight * x| and top |weight|) so Shapley estimation is well-conditioned
    contrib_est = np.abs(model.weights * x_row)
    weight_est = np.abs(model.weights)
    k_sub = min(model.n_genes, max(top_k * 3, 32))
    cand_idx = np.argsort(-(contrib_est + 0.25 * weight_est))[:k_sub]
    cand_idx = np.sort(cand_idx)

    sub_x = x_row[cand_idx]
    sub_w = model.weights[cand_idx]

    def sub_predict(masks: np.ndarray) -> np.ndarray:
        masks = np.asarray(masks, dtype=np.float64)
        if masks.ndim == 1:
            masks = masks.reshape(1, -1)
        # masks: 1 means gene included with its expression value, 0 means baseline (0)
        return model.base_score + (masks * sub_x) @ sub_w

    explainer = shapiq.TabularExplainer(
        model=sub_predict,
        data=np.zeros((1, len(cand_idx)), dtype=np.float64),
        index="SV",
        max_order=1,
    )
    eff_budget = max(int(budget), len(cand_idx) * 4)
    interaction = explainer.explain(x=np.ones(len(cand_idx), dtype=np.float64), budget=eff_budget)
    sub_vals = np.asarray(interaction.get_n_order_values(1), dtype=np.float64).ravel()

    full_vals = np.zeros(model.n_genes, dtype=np.float64)
    full_vals[cand_idx] = sub_vals

    order = np.argsort(-np.abs(full_vals))[:top_k]
    features = [
        {
            "gene": model.gene_names[int(g)],
            "shapley": float(full_vals[int(g)]),
            "value": float(x_row[int(g)]),
        }
        for g in order
    ]
    return {
        "cell_idx": idx,
        "cluster": int(model.clusters[idx]),
        "target_cluster": model.target_cluster,
        "base_value": float(interaction.baseline_value),
        "prediction": float(model.base_score + float(np.dot(x_row, model.weights))),
        "features": features,
    }
