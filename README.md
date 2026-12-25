# AR: a car standing on the counter

عربية ثلاثية الأبعاد بتظهر واقفة على السطح اللي قدامك، وبتفضل ثابتة في مكانها وانت بتحرك الكاميرا.

A marker-based augmented reality demo that runs in a phone browser. Point the camera at a printed marker, and a 3D car appears standing on the real surface, anchored in place while the camera moves around it.

**Live:** https://hazemsaleh98.github.io/ar-car/

No app, no install, no store. Open the link, allow the camera.

## Why marker tracking

iOS Safari does not support WebXR AR, so a browser AR experience on an iPhone has to be marker based. This uses [AR.js](https://github.com/AR-js-org/AR.js) pattern tracking (the Hiro marker) with three.js for the scene: the camera frame is fed to the tracker, the tracker returns the marker's pose, and the car is drawn on top of it in a WebGL canvas.

## Pages

| Page | What it does |
| --- | --- |
| `index.html` | The AR view. Requests the rear camera, tracks the marker, draws the car. |
| `marker.html` | The marker, printable, with handling tips. |
| `model.html` | The same car in a plain 3D viewer, no camera. Useful for checking the model. |
| `selftest.html` | Development check: runs the same pipeline against a still photo of the marker instead of a live camera. |

## Files

```
index.html            AR page
app.js                AR scene, tracking, model fit
model.html            plain 3D viewer
marker.html           printable marker
selftest.html         still-image self test
assets/patt.hiro      compiled marker pattern
assets/camera_para.dat camera intrinsics for AR.js
assets/img/hiro.png   marker image for printing
assets/img/test-scene.jpg  still frame used by selftest.html
assets/car.glb        the model
assets/vendor/        three.js r132, GLTFLoader, ar-threex 3.4.0 (self hosted)
```

The libraries are vendored rather than loaded from a CDN so the page has no third-party request at runtime.

## How the model is placed

`app.js` measures the loaded model, scales its longest horizontal side to 0.95 of a marker edge, centres it, and drops it so its lowest point sits on the marker plane. A soft contact shadow is drawn on the marker plane so the car reads as standing on the surface instead of floating.

## Credits and licences

- **three.js** r132 — MIT, © three.js authors.
- **AR.js / ar-threex** 3.4.0 — MIT, © Jerome Etienne and AR.js contributors.
- **ToyCar.glb** — CC0 1.0. Initial car model by Guido Odendahl, extensions and scene composition by Eric Chadwick. From the Khronos glTF Sample Assets.
- Everything else in this repository: MIT, see `LICENSE`.

## What has been verified

- The page loads over HTTPS and requests the rear camera.
- The tracking pipeline was exercised end to end against a still frame containing the marker (`selftest.html`), not only against a live camera.
- Marker tracking with a physical camera on an actual phone was **not** verified in the environment where this was built, which has no camera.
