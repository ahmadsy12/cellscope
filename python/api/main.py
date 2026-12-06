from __future__ import annotations

import asyncio
import json
import time
import numpy as np
import pandas as pd
import scanpy as sc
from fastapi import FastAPI, HTTPException, Response, WebSocket, WebSocketDisconnect

from python.api.explain import CellModel, explain_cell

adata = sc.read_h5ad("python/out/03_clustered.h5ad")
raw = adata.raw.to_adata()

_X_dense = raw.X.toarray() if hasattr(raw.X, "toarray") else np.asarray(raw.X)
_GENE_NAMES = list(raw.var_names)
_CLUSTER_RAW = adata.obs["cluster"].to_numpy() if "cluster" in adata.obs else np.zeros(raw.n_obs, dtype=int)
_CLUSTER_CODES = pd.Categorical(_CLUSTER_RAW).codes.astype(int)

app = FastAPI()


@app.get("/api/gene/{symbol}")
def gene(symbol: str):
    if symbol not in raw.var_names:
        raise HTTPException(status_code=404, detail=f"unknown gene {symbol}")
    x = raw[:, symbol].X
    x = x.toarray().ravel() if hasattr(x, "toarray") else np.ravel(x)
    hi = float(x.max()) or 1.0
    q = np.round(x / hi * 255).astype(np.uint8)
    return Response(
        q.tobytes(),
        media_type="application/octet-stream",
        headers={"X-Max": str(hi)},
    )


HANDLERS = {}


def handler(name):
    def register(f):
        HANDLERS[name] = f
        return f
    return register


log = open("out/analysis_log.jsonl", "a", encoding="utf-8")


@app.websocket("/ws")
async def analysis_socket(ws: WebSocket):
    await ws.accept()
    await ws.send_json({"type": "hello"})
    running = {}
    try:
        while True:
            msg = await ws.receive_json()
            log.write(json.dumps({"time": time.time(), **msg}) + "\n")
            log.flush()
            if msg.get("type") == "cancel":
                task = running.pop(msg.get("target"), None)
                if task:
                    task.cancel()
                continue
            running[msg["id"]] = asyncio.create_task(run(ws, msg, running))
    except WebSocketDisconnect:
        for task in running.values():
            task.cancel()


async def run(ws, msg, running):
    rid = msg["id"]

    async def send(kind, **data):
        try:
            await ws.send_json({"id": rid, "type": kind, **data})
        except Exception:
            pass

    try:
        f = HANDLERS.get(msg["type"])
        if f is None:
            raise ValueError(f"unknown request type {msg['type']!r}")
        await send("result", data=await f(msg, send))
    except asyncio.CancelledError:
        pass
    except Exception as e:
        try:
            await send("error", message=str(e))
        except Exception:
            pass
    finally:
        running.pop(rid, None)


def de_table(a, b=None, top=20):
    n_other = (raw.n_obs - len(set(a))) if b is None else len(b)
    if len(a) < 3 or n_other < 3:
        raise ValueError("both groups need at least 3 cells")

    labels = np.full(raw.n_obs, "rest", dtype=object)
    if b is not None:
        labels[b] = "B"
    labels[a] = "A"

    keep = np.ones(raw.n_obs, bool) if b is None else np.isin(labels, ["A", "B"])
    sub = raw[keep].copy()
    sub.obs["_grp"] = pd.Categorical(labels[keep])

    sc.tl.rank_genes_groups(
        sub,
        "_grp",
        groups=["A"],
        reference="rest" if b is None else "B",
        method="wilcoxon",
    )
    df = (
        sc.get.rank_genes_groups_df(sub, group="A")
        .replace([np.inf, -np.inf], np.nan)
        .dropna()
        .head(top)
    )
    return df[["names", "scores", "logfoldchanges", "pvals_adj"]].to_dict(orient="records")


def _explain_sync(cell_idx: int, target_cluster: int | None, top_k: int, budget: int) -> dict:
    idx = int(cell_idx)
    if idx < 0 or idx >= raw.n_obs:
        raise IndexError(f"cell_idx {idx} out of range [0, {raw.n_obs - 1}]")
    tgt = int(_CLUSTER_CODES[idx]) if target_cluster is None else int(target_cluster)
    model = CellModel(_X_dense, _CLUSTER_CODES, target_cluster=tgt, gene_names=_GENE_NAMES)
    return explain_cell(model, cell_idx=idx, top_k=top_k, budget=budget)


@handler("compare")
async def compare(msg, send):
    return await asyncio.to_thread(de_table, msg["a"], msg.get("b"))


@handler("explain")
async def explain(msg, send):
    return await asyncio.to_thread(
        _explain_sync,
        msg["cell_idx"],
        msg.get("target_cluster"),
        int(msg.get("top_k", 8)),
        int(msg.get("budget", 256)),
    )

