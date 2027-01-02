import { fireEvent, render } from "@testing-library/react-native";
import { afterEach, expect, it } from "@jest/globals";

import { locale, setLocale, t } from "@/core/i18n";
import { LanguageSwitch } from "./LanguageSwitch";

afterEach(() => setLocale("es"));

it("cambia el idioma de la app y lo marca", async () => {
  const { getByTestId } = await render(<LanguageSwitch />);
  expect(getByTestId("idioma-es").props.accessibilityState).toEqual({ checked: true });
  await fireEvent.press(getByTestId("idioma-en"));
  expect(locale()).toBe("en");
  expect(t("Settings")).toBe("Settings");
  expect(getByTestId("idioma-en").props.accessibilityState).toEqual({ checked: true });
});
