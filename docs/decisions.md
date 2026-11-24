\## D5 — Embeddings and parameter study (R1, R2)

\- Task(s) served: compare global vs local structure across embeddings and parameter choices on the same cells

\- Options considered: PCA (first 3 PCs), t-SNE (`perplexity=30`, `init="pca"`), UMAP (`n\_neighbors` in `{5, 15, 50}`, `min\_dist=0.3`), and an extra random seed (`random\_state=1` at `n\_neighbors=15`), all from the first 30 PCs

\- Choice: PCA, t-SNE (`perplexity=30`, `init="pca"`, `random\_state=0`), and UMAP across `n\_neighbors` `{5, 15, 50}` plus `umap\_nn15\_seed1`

\- Why: starting from the same 30 PCs keeps comparisons consistent, `init="pca"` stabilizes t-SNE layout, and varying `n\_neighbors` and seed shows sensitivity to neighbourhood scale and initialization

\- How I checked it: ran the configurations, inspected cluster shapes and spacing, and checked `manifest.json` and provenance entries



\## D6 — Global and per-cell quality measures (R3)

\- Task(s) served: judge which neighbourhoods and structures in an embedding can be trusted

\- Options considered: `trustworthiness`, `knn\_preservation` (`k=15`), and Spearman distance correlation

\- Choice: `trustworthiness` (`n\_neighbors=15`) shown in the embedding menu, and `knn\_preservation` (`k=15`, exported as `uint8`) shown in the view with legend text stating the fraction of the 15 nearest neighbours kept

\- Why: pairs a single summary score per embedding with a per-cell score showing where neighbourhoods are kept or broken

\- How I checked it: switched embeddings in the menu and inspected per-cell preservation values across clusters and borders



\## D7 — Alignment and smooth morphing (J2)

\- Task(s) served: follow cells smoothly when switching embeddings without disorienting jumps

\- Options considered: instant switching, unaligned morphing, or Procrustes rotation to PCA followed by unit-cube scaling and smoothstep interpolation

\- Choice: Procrustes alignment to PCA, unit-cube scaling, and 1500 ms smoothstep morphing

\- Why: keeps internal geometry of each embedding while making transitions smooth and readable

\- How I checked it: morphed between PCA, t-SNE, and UMAP, including switching mid-transition and hovering cells during motion



\## D8 — Side-by-side comparison and linked neighbourhoods (R4)

\- Task(s) served: compare two embeddings at once and see whether a cell's 15 nearest neighbours in the 30-PC space stay together

\- Options considered: single-view switching only, separate cameras per view, or a split view sharing one camera with `aSelected` and `uDimOthers` highlighting

\- Choice: split view sharing one camera, highlighting the hovered cell and its 15 input-space nearest neighbours while dimming other cells

\- Why: keeps camera rotation and zoom synchronized across both views and shares attributes and uniforms cleanly

\- How I checked it: enabled `Compare with`, rotated and zoomed both views together, and hovered over cells in compact and border regions

