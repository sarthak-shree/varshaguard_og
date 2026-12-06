# VarshaGuard Android

The APK bundles a gauge overview and text and voice assistant. Both use the deployed Flask API at `https://varshaguard-theta.vercel.app` and require internet and an updated Android System WebView.

## Gauge Watch

Choose Patna–Gandhighat or Muzaffarpur–Sikandarpur. The experimental percentage covers the selected CWC gauge reaching its warning level within 24 hours of the reading. A crossing may occur minutes later. Neighborhood flooding and 24 hours of advance notice are unverified. Follow official CWC, IMD and local warnings.

- Elevated means the backend probability meets its research decision threshold. A below-trigger result does not establish safety. Observed warning or danger crossings take precedence over predictions.
- The device clock determines freshness. Readings 24 hours old or older and future readings are excluded. Missing inputs or inconsistent model reports can suppress estimates. The last refresh can reflect partial data and differs from observation time. Open-Meteo rainfall and the unvalidated river trend are separate context.
- Enable notifications on Overview for the current session. Monitoring follows the selected gauge while the app is open. Repeated signals for the same gauge, reading and level are suppressed. Android settings can block delivery. There is no background monitoring or official warning feed.
- Muzaffarpur's holdout lacked one outcome class. Operational use requires timestamped local inundation records, independent event testing, calibration, measured lead times, missed-event and false-alarm rates, and reliable notification delivery.

Voice sends recordings and gauge context to AI providers. Cancel before the 20-second auto-send to discard a recording. AI answers may be wrong.

## Build and test

Build with JDK 17, Android SDK 35 and Gradle 8.10.2.

```sh
cd android-app
gradle assembleDebug
```

The APK will be `app/build/outputs/apk/debug/app-debug.apk`. The GitHub Actions `Android APK` workflow also builds and uploads it as a downloadable artifact. The debug APK is suitable for testing. Store distribution requires a release signing key.

Run `node test-gauge.cjs` and `node test-watch.cjs` from this directory with Node 22+, playwright-core and Microsoft Edge installed. The second test accepts an extracted APK assets directory and mocks API responses. These tests do not verify Android permission prompts, installation or notification delivery.

## Direct releases

Live data refreshes separately every five minutes while visible. The updater checks on resume once per day after a successful check, or manually from Overview. No Google Play dependency. Artwork and motion are original CSS, SVG and Android vectors. No external template assets.

Use a strictly increasing versionCode and a unique three-part versionName. Build assembleRelease and sign with the existing private RSA key using apksigner. Never distribute CI debug builds as updates. Verify package, version, non-debuggable status, signatures and certificate against Release.PIN. Keep the keystore and credential outside Git and make an encrypted offline recovery copy. The local DPAPI credential depends on the Windows profile.

Compile tools/SignFeed.java and Release.java together with JDK 17. Set VG to the keystore password only in the signing process environment. Run SignFeed with APK path, PKCS12 path, code, minimum supported code, version name and output path. The minimum is advisory. Publish only VarshaGuard-VERSION.apk and latest.txt at the root of the android-releases branch specified by Release.BASE, in one commit. Protect the branch. Renew metadata before its 90-day expiry. Check public HTTPS access and test upgrades on Android. The clock and highest previously seen code limit replay. Key rotation requires a separately planned migration.

