export function cfg(input, version) {
  const raw = typeof input === "string" ? input.trim() : input;
  if (!/^https:\/\/[\w.-]+(:\d+)?\/?$/i.test(raw) || !URL.canParse(raw)) {
    throw new Error("APP_URL must be a single HTTPS origin.");
  }
  const url = new URL(raw);
  return {
    version,
    app: {
      windows: [
        {
          label: "main",
          title: "Jubeline",
          url: url.origin + "/player",
          width: 772,
          height: 494,
          minWidth: 750,
          minHeight: 494,
          center: true,
          decorations: false,
          resizable: true,
        },
      ],
      security: {
        capabilities: [
          {
            identifier: "player",
            local: false,
            windows: ["main"],
            remote: { urls: [url.origin + "/*"] },
            permissions: ["player-controls"],
          },
        ],
      },
    },
  };
}
