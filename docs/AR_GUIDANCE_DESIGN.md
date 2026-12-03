# AR Guidance design, Phase 4A

## Decision and acceptance

- Keep the same walking route and GPS watcher when the camera view is entered. A screen-space camera overlay provides approximate heading guidance; it is not a world anchor or a reconstruction of the walkway.
- Alternatives considered: always-on camera while walking (power, distraction and permission costs), immediate return to map on any bad sample (disruptive for brief signal loss), and true world anchoring (requires a separate supported-device experiment and alignment evidence). Choose opt-in camera view, immediate suppression of unreliable arrows and timed fallback to the still-active walking map.
- The user can always return to the map. On prolonged loss of route, accurate GPS, a usable compass or camera playback, return to the walking map after 12 seconds. Intentionally lowering the phone hides the arrow without triggering that timer. Backgrounding releases the camera and requires explicit resume. No automatic camera restart.
- Show the heading cue for the current mapped segment separately from the next route maneuver. The next maneuver and remaining route distance come from the walking engine, not a straight-line bearing to the final destination. Road previews cannot supply AR cues.
- Smooth heading and arrow rotation across north and +/-180 degrees, and use hysteresis for turn labels. Honor reduced motion. Never infer device heading from the route itself.
- Tests should establish route synchronization, threshold stability, fallback and camera track cleanup. Actual compass calibration, outdoor readability, sensor drift and physical access require field verification.

## Phase 4B: Spatial tracking experiment

Research checked 3 December 2026:

- Google documents WebXR immersive AR on supported ARCore Android devices, including hit test and anchors: https://developers.google.com/ar/develop/webxr/arcore-comparison and https://developers.google.com/ar/develop/webxr/requirements.
- iPhone Safari is not a reliable immersive AR target. Probe runtime support rather than enabling browser flags or assuming support from hardware. See https://caniuse.com/webxr and https://developer.apple.com/forums/thread/756850.
- Apple's native geographic tracking uses localization imagery and may be unavailable in gated or pedestrian-only areas. Check actual device and coordinate availability before relying on it: https://developer.apple.com/documentation/arkit/tracking-geographic-locations-in-ar.

Decision: the separate `/map/spatial-lab` route tests local WebXR tracking without changing walking navigation or camera guidance. Start is explicit. It requires immersive AR, hit testing and DOM overlay, detects a near-horizontal surface, and accepts two stable points 1 to 5 m apart with at most 0.15 m vertical difference. Chevrons are rendered in the local XR reference space between the selected points; they are not persistent AR anchors and are not a campus route. Reset calibration when the reference space resets. Hide geometry without a tracked viewer pose and release the session on exit. No GPS, camera upload, or sensor-history storage is added by the experiment.

Field test: from a stationary safe location, select two points on a clear level surface, gently change camera orientation and position, then observe whether the virtual markers remain aligned. Record device, browser, supported features, selected baseline length, tracking loss and observed drift. The experiment does not establish that the path between the points is unobstructed. Do not walk following these arrows.

A true campus-aligned arrow also requires a surveyed alignment between the local tracking coordinate frame and the campus map. The lab does not implement that transform or verify physical access. On iPhone, retain the existing GPS camera guidance unless a separate native ARKit experiment is approved. Android success does not establish iPhone support.
