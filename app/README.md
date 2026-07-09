# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Environment configuration

This is a **dev-client** project — [Expo Go is not a supported runtime](https://docs.expo.dev/develop/development-builds/introduction/); use `npx expo run:android` / `npx expo run:ios` or a custom dev client build.

App config lives in `src/config/env.ts`, which reads six `EXPO_PUBLIC_*` variables (see `.env.example`):

- `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `EXPO_PUBLIC_DJANGO_URL`
- `EXPO_PUBLIC_GATEWAY_URL`
- `EXPO_PUBLIC_MODELS_BASE_URL`
- `EXPO_PUBLIC_AGORA_APP_ID`
- `EXPO_PUBLIC_EMERGENCY_NUMBER`

Copy `.env.example` to `.env` and fill in real values. `.env` is git-ignored (see repo-root `.gitignore`).

**Edge cases to know:**

- `EXPO_PUBLIC_*` values are inlined into the JS bundle at build/start time by Metro. Editing `.env` while Metro is already running does **not** take effect until you restart with a cache clear: `npx expo start -c`.
- The default `EXPO_PUBLIC_DJANGO_URL` / `EXPO_PUBLIC_GATEWAY_URL` (`http://10.0.2.2:8000` / `:8001`) use `10.0.2.2`, which only resolves on the **Android emulator** (it's the emulator's alias for the host machine's `localhost`). A **physical device** on the same network needs your host machine's LAN IP instead (e.g. `http://192.168.1.23:8000`) — update `.env` accordingly and restart Metro with `-c`.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
