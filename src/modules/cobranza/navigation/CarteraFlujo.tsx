import { useCallback, useEffect, useState } from "react";
import { BackHandler, StyleSheet, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useKit } from "@shared/ui";
import { OverlaysActivos } from "./OverlaysActivos";
import { usePantallaActiva } from "./pantalla-activa-context";
import { useTrayectosOverlay } from "./trayectos-overlay-context";
import { useMenuLateral, type MenuItem } from "./menu-lateral-context";
import { CarteraDetalleScreen } from "../screens/CarteraDetalleScreen";
import { TrayectoDiarioScreen } from "../screens/TrayectoDiarioScreen";
import { ClientesScreen } from "../screens/ClientesScreen";
import { aCarteraActiva, useCarteraActiva } from "../session/cartera-activa-context";
import { useSession } from "../session/session-context";
import type { FiltroClientes } from "@shared/domain/filtro-clientes";
import type { CarteraApkPublic } from "@shared/types/gestor";
import type { RootStackParamList } from "./types";
import { localizedList, t } from "@/core/i18n";

type Seccion = "Cartera" | "TrayectoDiario" | "Clientes";

type Props = NativeStackScreenProps<RootStackParamList, "Cartera">;

const FILTROS: { key: FiltroClientes; label: string; icon: string }[] = localizedList(() => [
  { key: "todos", label: t("All"), icon: "list" },
  { key: "al_dia", label: t("Up to date"), icon: "check-circle" },
  { key: "en_mora", label: t("Past due"), icon: "warning" },
  { key: "sin_prestamos", label: t("No loans"), icon: "money-off" },
]);

/**
 * Flujo de cartera a pantalla completa. Las secciones se eligen desde el menú
 * lateral: **Inicio** (info), **Carteras** (desplegable, solo si hay >1),
 * **Clientes** (desplegable con filtros) y **Diario**. Abre por defecto en Inicio.
 */
export function CarteraFlujo({ route, navigation }: Props) {
  const [seccion, setSeccion] = useState<Seccion>(route.params?.seccion ?? "Cartera");
  const [filtro, setFiltro] = useState<FiltroClientes>("todos");
  const [carteras, setCarteras] = useState<CarteraApkPublic[]>([]);
  const { api } = useSession();
  const { carteraActiva, setCarteraActiva } = useCarteraActiva();
  const { setItemsExtra } = useMenuLateral();
  const { pantalla, cerrar } = usePantallaActiva();
  const { contenido: trayectosAbiertos, cerrar: cerrarTrayectos } = useTrayectosOverlay();
  const { tonos } = useKit();

  useEffect(() => {
    let activo = true;
    api
      .misCarteras()
      .then((lista) => {
        if (activo) {
          setCarteras(lista);
        }
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [api]);

  useEffect(() => {
    const hayVariasCarteras = carteras.length > 1;
    const items: MenuItem[] = [
      {
        key: "seccion-inicio",
        label: t("Home"),
        icon: "home",
        activo: !hayVariasCarteras && seccion === "Cartera",
        onPress: () => {
          if (hayVariasCarteras) {
            navigation.navigate("Main");
          } else {
            setSeccion("Cartera");
            navigation.navigate("Cartera");
          }
        },
      },
    ];

    if (hayVariasCarteras) {
      items.push({
        key: "carteras-lista",
        label: t("Portfolios"),
        icon: "map",
        subItems: carteras.map((c) => ({
          key: `car-${c.id}`,
          label: c.nombre,
          icon: "circle",
          color: c.estatus === "activo" ? tonos.success.fg : tonos.danger.fg,
          activo: c.id === carteraActiva?.carteraId,
          onPress: () => {
            setCarteraActiva(aCarteraActiva(c));
            setSeccion("Cartera");
          },
        })),
      });
    }

    const clientesItem: MenuItem = {
      key: "seccion-clientes",
      label: t("Customers"),
      icon: "people",
      activo: seccion === "Clientes",
      subItems: FILTROS.map((f) => ({
        key: `filtro-${f.key}`,
        label: f.label,
        icon: f.icon,
        activo: seccion === "Clientes" && filtro === f.key,
        onPress: () => {
          setSeccion("Clientes");
          setFiltro(f.key);
        },
      })),
    };

    const diarioItem: MenuItem = {
      key: "seccion-diario",
      label: t("Daily"),
      icon: "route",
      activo: seccion === "TrayectoDiario",
      onPress: () => setSeccion("TrayectoDiario"),
    };

    items.push({
      key: "cartera",
      label: carteraActiva?.carteraNombre ?? t("Portfolio"),
      icon: "account-balance-wallet",
      grupo: true,
      subItems: [clientesItem, diarioItem],
    });

    setItemsExtra(items);
    return () => setItemsExtra([]);
  }, [seccion, filtro, carteras, carteraActiva, setCarteraActiva, setItemsExtra, navigation, tonos]);

  const volver = useCallback(() => navigation.navigate("Main"), [navigation]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (pantalla) {
        cerrar();
        return true;
      }
      if (trayectosAbiertos) {
        cerrarTrayectos();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [pantalla, cerrar, trayectosAbiertos, cerrarTrayectos]);

  return (
    <View style={styles.fill}>
      {seccion === "Cartera" ? <CarteraDetalleScreen onCerrar={volver} /> : null}
      {seccion === "TrayectoDiario" ? <TrayectoDiarioScreen /> : null}
      {seccion === "Clientes" ? (
        <ClientesScreen filtro={filtro} onFiltroChange={setFiltro} />
      ) : null}
      <OverlaysActivos />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
