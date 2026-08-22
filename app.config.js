module.exports = ({ config }) => {
  if (process.env.EXPO_PUBLIC_GOOGLE_DRIVE_E2E !== '1') return config;

  return {
    ...config,
    plugins: (config.plugins ?? []).map((plugin) => {
      if (!Array.isArray(plugin) || plugin[0] !== 'expo-build-properties') return plugin;

      return [
        plugin[0],
        {
          ...plugin[1],
          android: {
            ...plugin[1]?.android,
            // The instrumented build talks only to the emulator's host loopback server.
            usesCleartextTraffic: true,
          },
        },
      ];
    }),
  };
};
