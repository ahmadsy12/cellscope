# Part 6 - WebXR Notes & Decisions

## Why I picked these settings

### Placement and scale
I went with a tabletop setup at `(0, 1.35, -0.9)` with scale `0.55` when entering VR, and reset it back to `(0, 0, 0)` with scale `1` on `sessionend`. Full room scale felt too spread out for checking clusters at once, and a smaller tabletop view lets me see the whole cloud in front of me and grab it when I want a closer look.

### Info panel
I put the panel as `hand-locked` on the second controller. World-locked can stay behind you when you turn or move the cloud, and object-locked moves around with the points, whereas on the controller it stays easy to read without sitting right in the middle of the cells.

### Moving around and comfort
I didn't add smooth locomotion because that easily makes people dizzy in VR. Instead, holding `Grip` (`squeeze`) attaches `dataGroup` to the controller so you can pull or turn the cloud directly, and releasing `Grip` puts it back in the scene at that spot.

### Picking cells
Using a ray from the controller with the trigger (`selectstart`) felt the most straightforward in VR. When it hits a point, it updates the panel and calls `onCell` so the explanation request still runs. In testing with the emulator, pointing the ray right onto a point takes a bit of care with controller angle/position, which is good to keep in mind.

## Layer analysis & comfort

| Layer | What happens in my XR setup | Why it makes sense / comfort |
| --- | --- | --- |
| Spatial | Cloud starts at `(0, 1.35, -0.9)` with scale `0.55`, can be grabbed with `Grip`, and resets on `sessionend`. | Keeps the cloud reachable in front of you and avoids disorienting camera movement. |
| Perceptual | Stereo view plus the hand-locked panel showing cell and cluster info. | Depth makes 3D shape easier to read than a flat view, and the panel stays legible on the hand. |
| Interaction | Ray + `Trig` selects a cell and updates info; `Grip` moves the cloud. | Keeps cell selection separate from moving the dataset so they don't get mixed up. |

## Desktop vs XR

On desktop, it is much easier to pick exact cells with the mouse, use lasso selection, and read the full gene table without wearing or emulating a headset. XR is better for getting a 3D feel of the cloud and moving it around directly, even though hitting single points with a ray can be a bit finicky.

## Questions

1. **How does moving from 2D desktop viewing to XR change spatial understanding of the single-cell data?**
   You get real depth and can move your head or grab the cloud to inspect how clusters sit in 3D space instead of relying only on a 2D projection, though dense areas can still overlap and need moving or desktop checking.

2. **How do your reference frame and navigation choices support usability and comfort?**
   Keeping the panel on the controller means I can read cell info easily without blocking the cloud, and moving the cloud with `Grip` instead of smooth locomotion avoids artificial motion sickness.

3. **What trade-offs did you observe between XR and Desktop workflows?**
   XR gives a stronger sense of 3D space and direct grabbing, while desktop is faster and cleaner for fine selection, multi-cell work, and reading tables.
