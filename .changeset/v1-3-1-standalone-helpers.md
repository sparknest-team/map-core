---
"@sparknest/map-core": patch
---

Export standalone `locatePosition` and `reverseGeocode` helpers so headless forms and UI wrappers reuse the exact same geolocation CRS conversion and Greater China `adcodeResolver` pipeline without duplicating logic.
