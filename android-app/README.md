# VarshaGuard Android

This APK provides a new mobile overview for the existing VarshaGuard OG system. It uses the deployed Flask API at `https://varshaguard-theta.vercel.app` and opens the original dashboards for maps, discharge, and the assistant. It requires an internet connection. Google sign-in opens in the device browser because Google does not support sign-in from embedded WebViews.

The overview preserves the backend's distinctions: the CWC gauge warning-level probability is an experimental 24-hour estimate, Open-Meteo rainfall is provider forecast context, and the river-stage trend is an unvalidated baseline. Missing or stale estimates are shown as unavailable.

Build with JDK 17, Android SDK 35 and Gradle 8.10.2:

```sh
cd android-app
gradle assembleDebug
```

The APK will be `app/build/outputs/apk/debug/app-debug.apk`. The GitHub Actions `Android APK` workflow also builds and uploads it as a downloadable artifact. The debug APK is suitable for testing; store distribution requires a release signing key.
