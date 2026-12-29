# PANIC ROOM — Google Play Store Submission Kit

Use the assets and copy-paste metadata below inside **Google Play Console**.

---

## 1. App Identity
- **App name:** `PANIC ROOM`
- **Package ID:** `com.pradeep.panicroom`
- **Version:** `1.0.0` (`versionCode: 1`)
- **Category:** Games → Action (or Puzzle / Adventure)
- **Pricing:** Free (No ads, no mandatory in-app purchases)
- **Privacy Policy URL:** `https://wild-bread-730e.pg5890168.workers.dev/privacy.html`
- **Terms of Service URL:** `https://wild-bread-730e.pg5890168.workers.dev/terms.html`
- **Support / Developer Email:** `pg5890168@gmail.com`

---

## 2. Store Listing Copy

### Short description (79 / 80 chars)
`100 3D trap-survival rooms across 11 worlds. Nothing is what it seems — escape!`

### Full description
```text
Step into PANIC ROOM — a high-craft 3D suspense and trap-survival adventure across 100 handcrafted levels and 11 distinct worlds. Nothing is what it seems, yet every room is 100% fair and skill-based.

OUTSMART THE FACILITY
• Read clues, spot cracked floors, time laser curtains, leap past spinning blades, survive control-reversal traps, and outrun lockdown countdowns.
• Beware of fake exits, collapsing bridges, and sudden prank twists — every trap leaves subtle clues for sharp players.

4K-CLASS 3D VISUALS & 5 CAMERA VIEWS
• Built with a custom WebGL2 PBR engine featuring real-time dynamic shadows, HDR Bloom, volumetric light shafts, shimmering puddles, swirling dimensional portals, and atmospheric horror lighting.
• Switch seamlessly between Third Person, First Person, Isometric 3D, Visitor, and Classic 2.5D views at any time.

100 LEVELS · 11 WORLDS · 10 HORROR ROOMS
• Conquer 11 themed worlds — from The Facility and Horror Mansion to Flooded Sewers, Cryo Labs, Neon Arcade, and the final Escape Vault.
• Brave 10 atmospheric HORROR levels with handheld flashlight cones, tension-driven heartbeats, and sudden scares (fully customizable or optional in Settings).

DESIGNED FOR MOBILE & 100% OFFLINE
• Floating dynamic dual-thumb controls, quick camera recenter, tappable tactical fog-of-war minimap, haptic feedback, and Bluetooth gamepad support.
• Race your personal best-run ghost, unlock 7 survivor skins, earn 13 achievements, and climb the local rank ladder up to Apex.
• Zero accounts, zero ads, zero tracking — plays completely offline anywhere.
```

### Release Notes (v1.0.0)
```text
Initial Google Play release of PANIC ROOM!
• 100 validated levels across 11 worlds (including 10 atmospheric HORROR rooms)
• Custom WebGL2 PBR 3D engine with HDR Bloom, volumetric lighting, and 5 camera views
• Floating touch controls, Bluetooth gamepad support, best-run ghost racing, and 100% offline play
```

---

## 3. Ready-to-Upload Store Graphics (`store/play-store/`)
- **App icon (`512×512`):** `store/play-store/app-icon-512.png`
- **Feature graphic (`1024×500`):** `store/play-store/feature-graphic-1024x500.png`
- **Phone / Tablet Screenshots (`1920×1080`):** `store/play-store/screenshots/01-facility-3d.png` through `08-worlds-campaign.png`

---

## 4. Play Console Policy Questionnaires

### Data Safety Form
- **Does your app collect or share any of the required user data types?** → **No**
- All saves, scores, settings, and ghost replays remain strictly in on-device storage. Zero analytics, zero ad SDKs, zero network calls during gameplay.

### Content Rating (IARC)
- **Violence:** None / Mild non-graphic cartoon/abstract trap hazards (laser/fall respawn, zero blood or gore).
- **Fear / Horror:** Mild atmospheric suspense (10 optional dark/flashlight horror rooms, toggleable in Settings).
- **User interaction / Sharing / Purchases:** None.
- Expected rating: **PEGI 7 / ESRB Everyone 10+ (E10+)**.

### Target Audience
- Recommended: **13+** (or **9+ / 13+**, avoiding Families-only special ad/policy restrictions unless targeting children specifically).

---

## 5. Signing Your Release `.aab` for Google Play Upload

Google Play requires `.aab` uploads to be signed with your **private upload keystore** (never commit `.jks` or `keystore.properties` to Git — both are already in `.gitignore`).

1. **Generate your private upload keystore (one-time):**
   ```powershell
   keytool -genkey -v -keystore panic-room-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias panicroom
   ```
2. **Create `android/keystore.properties` (kept local, gitignored):**
   ```properties
   storeFile=../panic-room-upload.jks
   storePassword=YOUR_STORE_PASSWORD
   keyAlias=panicroom
   keyPassword=YOUR_KEY_PASSWORD
   ```
3. **Build the signed Play Store `.aab`:**
   ```powershell
   npm run android:sync
   cd android
   .\gradlew.bat bundleRelease
   ```
   Upload `android/app/build/outputs/bundle/release/app-release.aab` in **Google Play Console → Testing → Closed testing** (required 14-day closed test with 12+ opted-in testers for personal Play Developer accounts before Production rollout).
