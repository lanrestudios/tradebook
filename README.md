# Put Tradebook online

## 1. Firebase (console.firebase.google.com)
1. Create a project. Google Analytics is not needed.
2. Authentication > Get started > enable **Email/Password**.
3. Authentication > Users > Add user. Email: `uthman@tradebook.app`, plus your password.
4. Firestore Database > Create database > production mode.
5. Firestore > Rules: paste everything from `firestore.rules`, then Publish.
6. Project settings > Your apps > Web (`</>`). Copy apiKey, authDomain, projectId and appId into `firebase-config.js`.

## 2. GitHub
1. Create a public repository called `tradebook`.
2. Unzip this folder, then use Add file > Upload files and upload every file (not the zip).
3. Settings > Pages > Deploy from a branch > `main`, `/ (root)` > Save.
4. After a few minutes your app is at `https://YOURNAME.github.io/tradebook/`.

## 3. Finish
1. Firebase > Authentication > Settings > Authorised domains > add `YOURNAME.github.io`.
2. Open your link and log in with username `uthman`.
3. On Android: Chrome menu > Add to Home screen.

## Check it works
Save a trade with a screenshot, close it, refresh, and log in on a second device.
Export a CSV from Trade History.

## Keep in mind
- Never put your password in any file. The Firebase config is safe to publish; the rules protect your data.
- The made-up email cannot receive password resets, so keep your password safe.
- Screenshots are compressed and stored in Firestore, so no billing plan is needed. The free storage limit is about 1 GB.
- The app needs internet.
