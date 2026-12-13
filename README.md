# Trip Together

Trip Together is an Expo Android app with an Express and MongoDB API. Sign in to create or join trips, review dates and per-person budgets, and share invite codes. Every new trip starts with its creator as the only member. Budgets are stored as whole paise.

## Start the API on Windows

Use Node.js 24 and a running MongoDB instance. For local MongoDB Community Edition, the Windows installer can run it as a service. The example URI uses MongoDB on port 27017. [MongoDB installation guide](https://www.mongodb.com/docs/v8.0/tutorial/install-mongodb-on-windows/)

From the repository root in PowerShell, run the following for first-time setup. This creates `server/.env` with a randomly generated signing secret. If you use a different MongoDB instance, update `MONGODB_URI` in that file.

```powershell
npm.cmd --prefix server ci
Copy-Item .\server\.env.example .\server\.env
$tripJwtSecret = node.exe -p "require('node:crypto').randomBytes(32).toString('hex')"
(Get-Content .\server\.env) -replace '^JWT_SECRET=.*$', "JWT_SECRET=$tripJwtSecret" | Set-Content -Encoding ascii .\server\.env
Remove-Variable tripJwtSecret
npm.cmd --prefix server start
```

On later runs, start the API with `npm.cmd --prefix server start`. The example binds the API to port `3000` on the LAN. Keep MongoDB on loopback for this local setup. Use test accounts on a trusted private Wi-Fi network while the API uses HTTP.

## Open the app on a physical Android phone

Connect the PC and phone to the same Wi-Fi. In a second PowerShell terminal at the repository root, run these first-time setup commands.

```powershell
npm.cmd ci
Copy-Item .\.env.example .\.env
ipconfig
```

Find the Windows Wi-Fi adapter's **IPv4 Address**. In the root `.env`, replace `YOUR_PC_LAN_IP` with that address. For example, use `EXPO_PUBLIC_API_URL=http://192.168.1.25:3000` if the PC's address is `192.168.1.25`. The phone's `localhost` points to the phone itself. Keep the database URI and JWT secret in `server/.env`. Expo bundles `EXPO_PUBLIC_` values into the app, and both local `.env` files are ignored by Git. [Expo environment variables](https://docs.expo.dev/guides/environment-variables/)

With the API running, visit `http://YOUR_PC_LAN_IP:3000/health` using the phone's browser. It should show `{"status":"ok"}`. If it only works on the PC, check the IP, Wi-Fi, and Windows Firewall permissions for Node.js on private networks. Then start Expo and scan the terminal QR code in Expo Go for SDK 58. Restart Metro after changing the API URL. [Expo device setup](https://docs.expo.dev/get-started/start-developing/) · [Expo Go downloads](https://expo.dev/go)

```powershell
npm.cmd start -- --go --lan
```

## Try it with two accounts

1. Create account A, then sign out and sign back in to test the password. Create a trip and verify that A is the only member. Use **Share invite code** or copy the displayed code.
2. Sign out and create account B. Confirm that **Your trips** is empty, then open **Join Trip**. Try an invalid code, then enter A's code. The overview should show both names. Join again with the same code and confirm the list still has two members.
3. Sign back in as A and open the trip. Use **Refresh members** if the overview is already open. Close and reopen the app to check that a valid saved session restores. Sign out and reopen again to check that it stays signed out.

Sessions expire after eight hours. Sign-out removes the saved token from Android SecureStore and attempts to revoke the session with the API. If the API is unreachable, the device still signs out and the server session expires on its original schedule.

## Enable the private trip album

Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in `server/.env` using the placeholders in `server/.env.example`, then restart the API. Use the Cloud Name value from the Cloudinary console without an extra `CLOUDINARY_CLOUD_NAME=` prefix. The Expo app uses its existing API URL. Cloudinary credentials belong in the server environment.

Open **Trip Album** from Trip Overview. Select a JPEG, PNG, or WebP photo smaller than 10 MB and assign it to a trip day. The API validates and re-encodes the photo, strips embedded metadata, and stores the full image and thumbnail as authenticated Cloudinary assets. Trip members receive five-minute signed links. Anyone with a copied link can use it until expiry. [Cloudinary access controls](https://cloudinary.com/documentation/control_access_to_media)

For a live check, upload a photo with one account and refresh the album with a second trip member. Open the thumbnail, then the full photo. Verify that an unsigned Cloudinary URL is denied and a copied signed URL stops working after five minutes. A signed-in account outside the trip should be denied by the album API.

## Checks

Run these from the repository root. The API test connects to MongoDB on `127.0.0.1:27017` by default. Set `TEST_MONGODB_URI` to use a different test server. The test creates and removes an isolated database with a random name.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd exec -- eslint server/src server/test test
npm.cmd --prefix server test
node.exe --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test test/itinerary.test.mjs test/network.test.mjs
npx.cmd expo export --platform android --output-dir dist
```

## Private Android preview release

### Deploy the API

1. In GitHub, choose **New repository → Private** and leave the new repository empty. From AppTask, add it with `git remote add origin 'https://github.com/OWNER/REPO.git'` using its actual URL, then run `git push -u origin main`. In the Render dashboard, choose **New → Blueprint**, connect that repository, and select its `main` branch. The root [render.yaml](render.yaml) configures a Node 24 Web Service using the `server` directory, `npm ci`, `npm start`, and `/health`. It binds to `0.0.0.0` and uses Render's assigned `PORT`. [Create a GitHub repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-new-repository) · [Render Blueprints](https://render.com/docs/infrastructure-as-code) · [Render Web Services](https://render.com/docs/web-services)
2. In MongoDB Atlas, create a test cluster and add a database user under **Database & Network Access → Database Users**. Give it `readWrite` on `trip_together_preview`. From the cluster's **Connect → Drivers** panel, copy the connection string, substitute the database user's credentials, and use `trip_together_preview` as the database name in the URI. Under **Database & Network Access → IP Access List**, add the outbound CIDR ranges shown in the Render service's **Connect → Outbound** tab. Once those entries are active, redeploy if the API's first connection attempt failed. [Atlas connection setup](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/) · [Render outbound addresses](https://render.com/docs/outbound-ip-addresses)
3. Enter the Atlas URI as `MONGODB_URI` and the Cloudinary project values as `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` when Render prompts during Blueprint setup. You can edit them later under **trip-together-api → Environment**. For Cloudinary, open **Settings → API Keys** in the selected product environment. Replace the key pair previously exposed in the example file, disable the old key in Cloudinary, and update your ignored local `server/.env` if you still use it. The Blueprint generates `JWT_SECRET` on Render. [Cloudinary credentials](https://cloudinary.com/documentation/developer_onboarding_faq_find_credentials) · [Render environment variables](https://render.com/docs/configure-environment-variables)
4. After Render reports the service is live, use its actual HTTPS origin in the following PowerShell commands. The health check should return `status: ok`. Render's free service may need time to wake up after inactivity. [Render health checks](https://render.com/docs/health-checks) · [Render free instance limits](https://render.com/docs/free)

```powershell
$tripApiUrl = 'https://YOUR-SERVICE.onrender.com'
Invoke-RestMethod -Uri "$tripApiUrl/health" -TimeoutSec 90
```

### Build and share the APK

In PowerShell at the AppTask root, sign in and link the project to the Expo account or organization that owns the release. Run `eas init` once for this project. [Expo build setup](https://docs.expo.dev/build/setup/)

```powershell
npx.cmd eas-cli@latest login
npx.cmd eas-cli@latest init
```

In the linked Expo project, open **Environment variables**, add `EXPO_PUBLIC_API_URL` with **Plain text** visibility for **Preview**, and use the deployed HTTPS origin without `/health`. It is bundled into the app. Keep the Atlas URI, JWT secret, and Cloudinary values in Render. In **Project settings**, turn off **Unauthenticated access to internal builds** and give your testers access through their Expo accounts. [Expo environment variables](https://docs.expo.dev/eas/environment-variables/manage/) · [Expo internal distribution](https://docs.expo.dev/build/internal-distribution/)

```powershell
npx.cmd eas-cli@latest build --platform android --profile preview
```

Allow EAS to generate an Android keystore on the first build. Use the same signing credentials for later updates. Share the build URL with testers once the build finishes. On Android, open it with an authorized Expo account and install the APK. [Expo APK builds](https://docs.expo.dev/build-reference/apk/)

On the installed APK, run the two-phone checks below against the hosted API. Also post a pinned discussion announcement, reply from the second phone, and switch accounts without restarting the app. Check an account with no trips, a lost connection followed by Retry, and sign-out while offline.

## Two-phone QA checklist

Use test accounts, a dedicated MongoDB database, and a sample photo. For a local API, put both phones on the same Wi-Fi as the PC. Configure Cloudinary before the photo step.

1. **Trip and membership.** On A, sign up and create a trip that includes today. Try an end date before the start date first. On B, sign up and try an invalid invite code, then join with A’s real code. Both phones should show exactly two members.
2. **Itinerary and Today.** On A, add two future activities for today. On B, move the second activity ahead of the first. On A, refresh the itinerary and confirm **Today** marks the moved activity **Next up**. Open directions for that activity.
3. **Expenses and repayment.** On A, log ₹100.01 and split it between both members. Confirm the shares are ₹50 and ₹50.01 and total spending is ₹100.01. On B, record a ₹10 partial repayment. The amount owed should fall by ₹10 while spending and each budget share stay the same. Try a repayment larger than the remaining debt.
4. **Private album.** On A, pick a photo, set its day, and upload. On B, refresh the album and open the thumbnail and full image. Interrupt Wi-Fi during another upload, reconnect, and retry from the same form. Check that the album shows one copy. On B, sign out and sign in as an unrelated account. The original trip should be absent from Home, and Android Back should never reopen the friend’s album.
5. **Reopen and solo.** Close and reopen while signed in to check session restore. On B, create a solo trip while using the unrelated account, then add an activity and a self-paid expense split only with yourself. Balances should be empty. With the app already open, disconnect Wi-Fi and sign out. Reconnect and reopen. The sign-in screen should appear.
