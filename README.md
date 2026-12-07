# CellScope

Interactive 3D visualization and comparison tool for single-cell gene expression embeddings.

## Prerequisites

- Python with a virtual environment (`.venv`) and `uvicorn`
- Node.js and `npm`

## Run Locally

    cd C:\Users\ahmad\cellscope
    $env:PYTHONPATH = "C:\Users\ahmad\cellscope\python"
    .\.venv\Scripts\uvicorn.exe python.api.main:app --reload --port 8010
    cd C:\Users\ahmad\cellscope
    cd web
    npm install
    npm run dev

## Controls & Features

- **Orbit / Zoom:** Drag with mouse to orbit and scroll to zoom.
- **Circular Brush Selection & Dimming:** Hold `Shift` and drag to select cells with a circular brush; scroll wheel or `[` / `]` (`+` / `-`) adjusts brush radius while dimming unselected cells.
- **Clear Selection:** Press `Esc` or click **Clear selection**.
- **Split Compare:** Toggle **Compare with** to view embeddings side by side with synchronized colors.
