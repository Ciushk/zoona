# Zoona.ro Android (Capacitor) — `ro.zoona.app`

Acest folder este complet izolat de aplicația Next.js din rădăcină, astfel încât build-ul Firebase App Hosting să rămână rapid și curat. Aplicația Android încarcă live `https://zoona.ro` (fără `output: 'export'`).

## 1. Rulare locală
```bash
cd mobile
npm install
npx cap add android
npx cap sync android
npx cap open android
```

## 2. Configurare Firebase Push (FCM)
1. Descarcă `google-services.json` din Firebase Console (`zoona-bf1c2`, aplicație Android cu package `ro.zoona.app`).
2. Local: plasează-l în `mobile/android/app/google-services.json` (ignorat de `.gitignore`).
3. În GitHub Actions: adaugă secretul `ANDROID_GOOGLE_SERVICES_JSON_B64` (`base64 -w 0 google-services.json`).

## 3. Semnare Google Play & App Links
1. Generează keystore-ul de upload:
   ```bash
   keytool -genkey -v -keystore zoona-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias zoona
   ```
2. Adaugă în GitHub Secrets:
   - `ANDROID_KEYSTORE_B64` (`base64 -w 0 zoona-upload.jks`)
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (`zoona`)
   - `ANDROID_KEY_PASSWORD`
3. După prima încărcare în Google Play Console → **App integrity → App signing**, copiază SHA-256 certificate fingerprint în `public/.well-known/assetlinks.json`.

## 4. Google Play Billing (+20%, 12 SKU-uri consumable)
Creează în Google Play Console (Monetize → Products → In-app products) cele 12 SKU-uri:
- `promo_bump_standard` (5 RON), `promo_bump_medium` (9 RON), `promo_bump_premium` (15 RON)
- `promo_start_3d_standard` (11 RON), `promo_start_3d_medium` (18 RON), `promo_start_3d_premium` (30 RON)
- `promo_standard_7d_standard` (23 RON), `promo_standard_7d_medium` (35 RON), `promo_standard_7d_premium` (59 RON)
- `promo_pro_30d_standard` (54 RON), `promo_pro_30d_medium` (83 RON), `promo_pro_30d_premium` (143 RON)

Pe server (Firebase App Hosting), setează `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` (sau `GOOGLE_PLAY_SERVICE_ACCOUNT_B64`) pentru un Service Account cu permisiunea **View financial data, orders, and cancellation survey responses** / **Manage orders and subscriptions** în Google Play Console.

## 5. OAuth (Google / Facebook / Yahoo) în WebView
`allowNavigation` din `capacitor.config.ts` permite domeniile de autentificare, iar `MarketplaceProvider` folosește `signInWithRedirect` nativ. Pentru compatibilitate deplină Google Sign-In fără `disallowed_useragent`, configurează în `mobile/android/app/src/main/AndroidManifest.xml` App Links pentru `https://zoona.ro` și `https://zoona-bf1c2.firebaseapp.com` sau Chrome Custom Tabs (`@capacitor/browser`) către `/cont`.

## 6. Permisiune locație (doar `ACCESS_COARSE_LOCATION`)
Workflow-ul `.github/workflows/android-build.yml` adaugă `xmlns:tools="http://schemas.android.com/tools"` pe `<manifest>`, declară `android.permission.ACCESS_COARSE_LOCATION` și elimină explicit `android.permission.ACCESS_FINE_LOCATION` cu `tools:node="remove"`, astfel încât aplicația să nu ceară locație GPS fină în Google Play Data Safety.

