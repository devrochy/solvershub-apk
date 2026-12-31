// Los matchers de @testing-library/react-native v14 son built-in; no se
// necesita extend-expect. Este archivo queda como punto de extensión.

// Las pruebas fijan la marca neutra: la edición navideña depende de la fecha (`@core/navidad`).
process.env.EXPO_PUBLIC_XMAS_DOODLE = "off";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("expo-video", () => {
  const React = require("react");
  const { View } = require("react-native");
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  let setupHecho = false;
  const player = {
    loop: false,
    muted: false,
    playing: false,
    play: jest.fn(),
    pause: jest.fn(),
    addListener: jest.fn((evento: string, cb: (...args: unknown[]) => void) => {
      if (!listeners.has(evento)) listeners.set(evento, new Set());
      listeners.get(evento)!.add(cb);
      return { remove: () => listeners.get(evento)?.delete(cb) };
    }),
  };
  return {
    VideoView: (props: Record<string, unknown>) => React.createElement(View, props),
    useVideoPlayer: jest.fn((_source: unknown, setup?: (p: typeof player) => void) => {
      if (!setupHecho) {
        setupHecho = true;
        setup?.(player);
      }
      return player;
    }),
    __player: player,
    __emitir: (evento: string, payload?: unknown) => {
      for (const cb of listeners.get(evento) ?? []) cb(payload);
    },
    __limpiar: () => {
      listeners.clear();
      setupHecho = false;
      player.loop = false;
      player.muted = false;
      player.playing = false;
      player.play.mockClear();
      player.pause.mockClear();
      player.addListener.mockClear();
    },
  };
});

jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: {
    addEventListener: jest.fn(() => jest.fn()),
    fetch: jest.fn().mockResolvedValue({ isConnected: true }),
  },
  addEventListener: jest.fn(() => jest.fn()),
  fetch: jest.fn().mockResolvedValue({ isConnected: true }),
}));

jest.mock("@expo/vector-icons", () => {
  const React = require("react");
  const { Text } = require("react-native");
  const Icono = (props: { name: string; color?: string }) =>
    React.createElement(
      Text,
      { testID: `icono-${props.name}`, style: { color: props.color } },
      props.name,
    );
  return { MaterialIcons: Icono };
});

jest.mock("expo-location", () => ({
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: false }),
  getCurrentPositionAsync: jest.fn().mockResolvedValue({
    coords: { latitude: -17.78, longitude: -63.18 },
  }),
  geocodeAsync: jest.fn().mockResolvedValue([]),
  Accuracy: { Balanced: 3 },
}));

jest.mock("react-native-webview", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    WebView: React.forwardRef(
      (props: Record<string, unknown>, ref: { current: unknown } | null) => {
        React.useImperativeHandle(ref, () => ({ injectJavaScript: jest.fn() }));
        return React.createElement(View, props);
      },
    ),
  };
});

jest.mock("react-native-safe-area-context", () => {
  const React = require("react");
  const { View } = require("react-native");
  const SafeAreaInsetsContext = React.createContext({
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  });
  return {
    SafeAreaInsetsContext,
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) =>
      React.createElement(View, null, children),
    SafeAreaView: ({ children, ...rest }: Record<string, unknown>) =>
      React.createElement(View, rest, children),
    useSafeAreaInsets: jest.fn(() => ({ top: 0, right: 0, bottom: 0, left: 0 })),
  };
});


jest.mock("@react-native-community/datetimepicker", () => {
  const React = require("react");
  const { View, Pressable, Text } = require("react-native");
  const Picker = (props: {
    value?: Date;
    onChange?: (evento: { type: string }, fecha?: Date) => void;
    testID?: string;
  }) =>
    React.createElement(
      View,
      { testID: props.testID ?? "datetimepicker" },
      React.createElement(
        Pressable,
        {
          testID: `${props.testID ?? "datetimepicker"}-confirmar`,
          onPress: () => props.onChange?.({ type: "set" }, props.value ?? new Date()),
        },
        React.createElement(Text, null, "OK"),
      ),
    );
  return {
    __esModule: true,
    default: Picker,
    DateTimePickerAndroid: { open: jest.fn(), dismiss: jest.fn() },
  };
});

export {};

jest.mock("@react-navigation/native", () => {
  const actual = jest.requireActual("@react-navigation/native");
  return {
    ...actual,
    useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
    useIsFocused: () => true,
  };
});

// Las pruebas corren en español: así cada texto que comprueban también valida su entrada en `src/core/i18n/es.json`.
// Mientras se importan los módulos, `t()` falla: una constante resuelta ahí se quedaría en un solo idioma.
jest.mock("expo-sqlite/kv-store", () => {
  const datos = new Map<string, string>([["sh_locale", "es"]]);
  return {
    __esModule: true,
    default: {
      getItemSync: (clave: string) => datos.get(clave) ?? null,
      setItemSync: (clave: string, valor: string) => void datos.set(clave, valor),
    },
  };
});
const i18n = globalThis as unknown as { __i18nImportando?: boolean };
i18n.__i18nImportando = true;
beforeAll(() => {
  i18n.__i18nImportando = false;
});
