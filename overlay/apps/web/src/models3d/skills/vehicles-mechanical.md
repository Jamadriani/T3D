# Vehicles & Mechanical Parts

Adapted from `arjun988/blender-skills` (`vehicle-artist`), MIT licensed.

## Proportions & Stance
- Lock overall wheelbase, track width, ground clearance, and cabin-to-hood ratios before modeling trim or lights.
- Seat all four wheels cleanly on `Z = 0` with real wheel-arch clearance around every tire so wheels never clip the fenders or float above the ground.
- Give body panels crisp creases, subtle curvature across the hood/roof/doors, and recessed window frames rather than flat vertical boxes.

## Motion Groups & Clickable Parts
- Keep genuinely moving mechanical pieces as distinct named objects: `wheel_front_left`, `wheel_front_right`, `wheel_rear_left`, `wheel_rear_right`, `steering_wheel`, `left_door`, `right_door`, `turret`, `propeller`.
- Merge stationary body panels, trim strips, mirrors, bumpers, and vents thoughtfully so the hierarchy stays clean and Roblox-friendly while still letting the user click major parts to edit.
- Separate visual materials cleanly: gloss/clearcoat painted body (`Coat Weight > 0.5`), dark matte rubber tires (`Roughness ~ 0.85`), metallic rims/chrome (`Metallic = 1.0`), tinted reflective glass, and emissive headlights/taillights.
