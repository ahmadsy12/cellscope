\## D3 — Channel for gene expression in the 3D view

\- Task(s) served: T2 (locate cells expressing a gene)

\- Options considered: sequential colour; luminance on cluster hue; size

\- Choice: sequential colour (dark → yellow)

\- Why: ordered channel, easy to distinguish high vs low expression; legend shows real units and clipping

\- How I checked it: visual inspection of CD3E, CD8A, LYZ, NKG7



\## D4 — Uncertainty encoding

\- Task(s) served: T9 (which cells are we unsure about?)

\- Options considered: opacity; size; brightness

\- Choice: brightness (higher uncertainty = brighter)

\- Why: keeps the point cloud readable while highlighting boundary cells

\- How I checked it: visual inspection after computing distance to cluster center



\## Accessibility measures

1\. Sequential yellow-on-dark is readable for most colour-vision deficiencies.

2\. Tooltip provides text information on hover (not colour-only).

3\. HUD clearly states units and the meaning of zero/clipped values.



\## 2D view (R5)

A simple categorical legend with cluster counts is shown in the HUD. A full linked 2D bar chart can be added later.

