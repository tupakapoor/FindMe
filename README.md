# FindMe

Find another FindMe user in a crowded room — **iPhone or Android**. Shows estimated distance and a directional arrow.

Uses **Bluetooth Low Energy (BLE)** for cross-platform discovery and distance, plus **compass + signal-strength triangulation** for direction (no UWB required).

## How it works

1. Both people open FindMe and tap the **power button** to become visible.
2. Phones advertise and scan for each other over BLE (same protocol on iOS and Android).
3. **Distance** is estimated from Bluetooth signal strength (RSSI).
4. **Direction** is estimated by slowly turning in place — the app tracks which way the signal is strongest and points an arrow that way.

This works across **iPhone ↔ Android**, unlike UWB-based systems which only work within the same platform.

## Getting started

Requires a **development build** (native Bluetooth code):

```bash
npm install
npx expo prebuild
npx expo run:ios
npx expo run:android
```

Test with **two physical phones** in the same room, both with Bluetooth on and the app in the foreground.

## Tips for best results

- **Slowly rotate** 360° once after a peer is found — this calibrates the direction arrow.
- Hold the phone **flat** (screen facing up) while turning.
- Distance is approximate (±1–3 m indoors); walls and crowds affect Bluetooth signal.
- Keep both apps **open and visible** — background BLE is limited on both platforms.

## Architecture

| Layer | Role |
|-------|------|
| `modules/findme-ranging` (native) | BLE advertise + scan, RSSI, distance estimate |
| `src/hooks/useBleDirection.ts` | Magnetometer + RSSI peak → arrow bearing |
| `App.tsx` | Power button UI + finder display |

## Limitations

- Direction is **estimated**, not laser-precise like Apple’s UWB Precision Finding.
- RSSI distance varies with environment, body blocking, and phone model.
- Multiple nearby FindMe users: app navigates to the **closest** signal.

## License

MIT
