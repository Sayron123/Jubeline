// The UI is bundled from spa/dist, which `npm run sync:*` builds with APP_URL.
// Changing the scheme or hostname changes the origin: people would lose their local data, and the API
// would refuse the app until shared/lib/cors.ts lists the new one.
module.exports = {
  appId: "com.sayron123.jubeline",
  appName: "Jubeline",
  webDir: "../spa/dist",
  loggingBehavior: "none",
  android: { allowMixedContent: false },
  ios: { contentInset: "automatic" },
  // The App plugin is only here to receive sign-in links. By default it would also take over Android's Back button.
  plugins: { App: { disableBackButtonHandler: true } }
};
