import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AdminApiError, crearClienteAdmin } from "@core/api/admin";
import { useAdminSession } from "@core/session/admin-session-context";
import { shSpace, shType } from "@core/theme/tokens";
import { Badge, Button, Card, EmptyState, KpiTile, PageHeader, useKit } from "@shared/ui";
import { leerMiCodigo, listarReferidos, type ReferidosMiCodigo, type ReferidosPagina, type ReferidosReferido } from "../api";
import { creditos, detalleDeReferido, infoDeEstado, mensajeDeError, mensajeParaCompartir, recompensaEnPalabras } from "../textos";
import { formatearNumero } from "@shared/domain/formato-clientes";
import { t } from "@/core/i18n";

export interface ReferidosScreenProps {
  onBack(): void;
}

/**
 * «Referidos» (HU-REF-15): el código del negocio, el enlace para compartir con el menú del sistema,
 * el resumen de créditos y la lista de referidos. Solo lectura: regenerar el código y todo lo demás
 * del programa se hace en el panel.
 */
export function ReferidosScreen({ onBack }: ReferidosScreenProps) {
  const insets = useSafeAreaInsets();
  const { c } = useKit();
  const { sesion } = useAdminSession();
  const api = useMemo(() => crearClienteAdmin(sesion), [sesion]);

  const [codigo, setCodigo] = useState<ReferidosMiCodigo | null>(null);
  const [resumen, setResumen] = useState<ReferidosPagina["resumen"] | null>(null);
  const [items, setItems] = useState<ReferidosReferido[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [masCargando, setMasCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [falloCompartir, setFalloCompartir] = useState(false);
  const pedido = useRef(0);

  const cargar = useCallback(async () => {
    const n = ++pedido.current;
    setCargando(true);
    setError(null);
    try {
      const [mi, pagina] = await Promise.all([leerMiCodigo(api), listarReferidos(api)]);
      if (n !== pedido.current) return;
      setCodigo(mi);
      setResumen(pagina.resumen);
      setItems(pagina.items);
      setCursor(pagina.next_cursor);
    } catch (e) {
      if (n !== pedido.current) return;
      setError(mensajeDeError(e instanceof AdminApiError ? e.status : null));
    } finally {
      if (n === pedido.current) setCargando(false);
    }
  }, [api]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial de la pantalla
    void cargar();
  }, [cargar]);

  const cargarMas = async () => {
    if (!cursor || masCargando || cargando) return;
    const n = pedido.current;
    setMasCargando(true);
    try {
      const pagina = await listarReferidos(api, { cursor });
      if (n !== pedido.current) return;
      setItems((actuales) => [...actuales, ...pagina.items]);
      setCursor(pagina.next_cursor);
    } catch {
      // La página siguiente se vuelve a pedir al llegar otra vez al final.
    } finally {
      setMasCargando(false);
    }
  };

  const compartir = async () => {
    if (!codigo) return;
    setFalloCompartir(false);
    try {
      await Share.share({ message: mensajeParaCompartir(codigo.enlace) });
    } catch {
      setFalloCompartir(true);
    }
  };

  const cabecera = codigo ? (
    <View style={styles.cabecera}>
      <Card testID="referidos-codigo-card">
        <Text style={[shType.caption, { color: c.textMuted }]}>{t("Your referral code")}</Text>
        <Text
          testID="referidos-codigo"
          selectable
          accessibilityLabel={t("Your referral code is {split}", { split: codigo.codigo.split("").join(" ") })}
          style={[styles.codigo, { color: c.text }]}
        >
          {codigo.codigo}
        </Text>
        <Text testID="referidos-enlace" selectable style={[shType.dense, { color: c.link }]}>
          {codigo.enlace}
        </Text>
        <Button testID="referidos-compartir" iconLeft="share" fullWidth onPress={() => void compartir()} accessibilityHint={t("Opens the phone's share menu with your link")}>
          {t("Share my link")}
        </Button>
        {falloCompartir ? (
          <Text testID="referidos-compartir-error" accessibilityRole="alert" style={[shType.dense, { color: c.statusDangerFg }]}>
            {t("We couldn't open the share menu. Try again.")}
          </Text>
        ) : null}
        {!codigo.programa.activo ? (
          <Text testID="referidos-programa-apagado" style={[shType.dense, { color: c.textMuted }]}>
            {t("The program isn't active right now: your code is saved, but gifts start once it's activated.")}
          </Text>
        ) : null}
      </Card>

      {codigo.programa.recompensas.length > 0 ? (
        <Card testID="referidos-recompensas">
          <Text style={[shType.label, { color: c.text }]}>{t("How it works")}</Text>
          <Text style={[shType.dense, { color: c.textMuted }]}>
            {codigo.programa.espera_dias ? t("When the business you refer pays for its first plan, you both get gift credits after {espera_dias} days.", { espera_dias: codigo.programa.espera_dias }) : t("When the business you refer pays for its first plan, you both get gift credits.")}
          </Text>
          {codigo.programa.recompensas.map((r) => (
            <Text key={r.plan} style={[shType.dense, { color: c.text }]}>
              {t("{plan_nombre} plan: you get {creditos} and your referral gets {creditos2}", { plan_nombre: r.plan_nombre, creditos: creditos(r.referidor), creditos2: creditos(r.referido) })}
            </Text>
          ))}
        </Card>
      ) : null}

      {resumen ? (
        <View testID="referidos-resumen" style={styles.kpis}>
          <KpiTile testID="referidos-kpi-ganados" label={t("Credits earned")} value={formatearNumero(resumen.creditos_ganados)} />
          <KpiTile testID="referidos-kpi-espera" label={t("On hold")} value={formatearNumero(resumen.creditos_en_espera)} />
          <KpiTile testID="referidos-kpi-activos" label={t("Active referrals")} value={formatearNumero(resumen.referidos_activos)} />
        </View>
      ) : null}

      {items.length > 0 ? (
        <Text accessibilityRole="header" style={[shType.label, { color: c.text }]}>
          {t("Your referrals")}
        </Text>
      ) : null}
    </View>
  ) : null;

  return (
    <View testID="referidos" style={[styles.pantalla, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <PageHeader
        testID="referidos-header"
        title={t("Referrals")}
        description={t("Recommend SolversHub and earn gift credits.")}
        onBack={onBack}
      />
      <FlatList
        testID="referidos-lista"
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.contenido}
        ListHeaderComponent={cabecera ?? undefined}
        refreshControl={<RefreshControl refreshing={cargando && codigo !== null} onRefresh={() => void cargar()} />}
        onEndReachedThreshold={0.4}
        onEndReached={() => void cargarMas()}
        ListEmptyComponent={
          cargando && !codigo ? (
            <View style={styles.cargando} testID="referidos-cargando" accessibilityLabel={t("Loading referrals")}>
              <ActivityIndicator color={c.link} />
            </View>
          ) : error ? (
            <EmptyState
              testID="referidos-error"
              icon="wifi-off"
              title={t("We couldn't load the referrals")}
              description={error}
              action={{ label: t("Retry"), onPress: () => void cargar() }}
            />
          ) : codigo ? (
            <EmptyState
              testID="referidos-vacio"
              icon="group"
              title={t("You don't have any referrals yet")}
              description={t("Share your link with other businesses. Here you'll see how each one is progressing.")}
              action={{ label: t("Refresh"), onPress: () => void cargar() }}
            />
          ) : undefined
        }
        ListFooterComponent={masCargando ? <ActivityIndicator color={c.link} style={styles.mas} /> : undefined}
        renderItem={({ item }) => {
          const info = infoDeEstado(item.estado);
          const recompensa = recompensaEnPalabras(item);
          const detalle = detalleDeReferido(item);
          return (
            <Card testID={`referido-${item.id}`}>
              {/* Una sola parada de TalkBack por referido: nombre, estado, plan, recompensa y motivo. */}
              <View
                accessible
                accessibilityLabel={`${item.nombre}. ${info.etiqueta}. ${detalle}${recompensa ? `. ${recompensa}` : ""}${item.motivo_publico ? `. ${item.motivo_publico}` : ""}`}
                style={styles.fila2}
              >
                <View style={styles.fila}>
                  <Text style={[shType.label, styles.nombre, { color: c.text }]} numberOfLines={2}>
                    {item.nombre}
                  </Text>
                  <Badge tone={info.tono} icon={info.icono} label={info.etiqueta} />
                </View>
                <Text style={[shType.dense, { color: c.textMuted }]}>{detalle}</Text>
                {recompensa ? (
                  <Text testID={`referido-${item.id}-recompensa`} style={[shType.dense, { color: c.statusSuccessFg }]}>
                    {recompensa}
                  </Text>
                ) : null}
                {item.motivo_publico ? (
                  <Text testID={`referido-${item.id}-motivo`} style={[shType.dense, { color: c.textMuted }]}>
                    {item.motivo_publico}
                  </Text>
                ) : null}
              </View>
            </Card>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { padding: shSpace[4], gap: shSpace[3], paddingBottom: shSpace[8] },
  cabecera: { gap: shSpace[3], marginBottom: shSpace[2] },
  codigo: { ...shType.hero, letterSpacing: 4, marginVertical: shSpace[2] },
  kpis: { gap: shSpace[2] },
  cargando: { paddingVertical: shSpace[8], alignItems: "center" },
  fila2: { gap: shSpace[1] },
  fila: { flexDirection: "row", alignItems: "flex-start", gap: shSpace[2] },
  nombre: { flex: 1 },
  mas: { marginVertical: shSpace[4] },
});
