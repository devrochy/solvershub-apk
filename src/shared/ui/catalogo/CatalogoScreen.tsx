import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@core/theme/theme-context";
import { shRadius, shSpace, shType } from "@core/theme/tokens";
import {
  Avatar,
  Badge,
  BarraRecomendado,
  Button,
  Chip,
  Elegible,
  EncabezadoEscenario,
  PildoraDelAgente,
  ResumenDeEstaciones,
  RutaDeEstaciones,
  CanalIcono,
  Card,
  Checkbox,
  Drawer,
  EmptyState,
  Field,
  IconButton,
  Icono,
  KpiTile,
  ListItem,
  NavGroup,
  PageHeader,
  RadioGroup,
  RecordRow,
  Sheet,
  Skeleton,
  Stepper,
  Switch,
  SyncStatus,
  TextField,
  ToastProvider,
  useKit,
  useToast,
} from "../index";
import { localizedList, t } from "@/core/i18n";

/**
 * Catálogo del kit (HU-DS-09): cada componente con sus variantes y estados en
 * el tema activo. SOLO para builds de desarrollo: el shell lo registra detrás
 * de `__DEV__`. Sirve para las capturas en claro y oscuro desde el OPPO y para
 * revisar la fuente del sistema al 200 % (nada debe cortarse ni superponerse).
 */
export function CatalogoScreen() {
  return (
    <ToastProvider>
      <Catalogo />
    </ToastProvider>
  );
}

const noop = () => undefined;

function Catalogo() {
  const { c } = useKit();
  const { tema, alternarTema } = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [cajonAbierto, setCajonAbierto] = useState(false);
  const [grupoAbierto, setGrupoAbierto] = useState(true);
  const [nombre, setNombre] = useState("");
  const [acepta, setAcepta] = useState(false);
  const [avisos, setAvisos] = useState(true);
  const [tipo, setTipo] = useState<string | undefined>("soporte");
  const [cargando, setCargando] = useState(false);

  return (
    <ScrollView
      testID="catalogo-ui"
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.contenido, { paddingBottom: insets.bottom + shSpace[16] }]}
    >
      <PageHeader
        title={t("Kit catalog")}
        description={t("{tema} theme · development only", { tema })}
        actions={
          <IconButton
            icon={tema === "claro" ? "dark-mode" : "light-mode"}
            label={tema === "claro" ? t("Switch to dark theme") : t("Switch to light theme")}
            onPress={alternarTema}
            testID="catalogo-tema"
          />
        }
      />

      <Seccion titulo="Button">
        <Fila>
          <Button onPress={noop}>{t("Primary")}</Button>
          <Button variant="secondary" onPress={noop}>
            {t("Secondary")}
          </Button>
          <Button variant="ghost" onPress={noop}>
            {t("Ghost")}
          </Button>
        </Fila>
        <Fila>
          <Button variant="danger" iconLeft="delete-outline" onPress={noop}>
            {t("Delete")}
          </Button>
          <Button variant="link" onPress={noop}>
            {t("Link")}
          </Button>
        </Fila>
        <Fila>
          <Button size="sm" onPress={noop}>
            {t("Small")}
          </Button>
          <Button size="md" onPress={noop}>
            {t("Medium")}
          </Button>
          <Button size="lg" iconRight="arrow-forward" onPress={noop}>
            {t("Large")}
          </Button>
        </Fila>
        <Fila>
          <Button
            loading={cargando}
            onPress={() => {
              setCargando(true);
              setTimeout(() => setCargando(false), 1500);
            }}
          >
            {t("Save")}
          </Button>
          <Button disabled>{t("Disabled")}</Button>
          <Button variant="secondary" disabled>
            {t("Disabled")}
          </Button>
        </Fila>
        <Button fullWidth size="lg" iconLeft="receipt-long" onPress={noop}>
          {t("Generate settlement")}
        </Button>
      </Seccion>

      <Seccion titulo="IconButton">
        <Fila>
          <IconButton icon="search" label={t("Search")} onPress={noop} />
          <IconButton icon="edit" label={t("Edit")} tone="accent" onPress={noop} />
          <IconButton icon="delete-outline" label={t("Delete")} tone="danger" onPress={noop} />
          <IconButton icon="star" label={t("Favorite")} selected onPress={noop} />
          <IconButton icon="share" label={t("Share")} disabled />
        </Fila>
      </Seccion>

      <Seccion titulo="Field + TextField">
        <Field label={t("Customer name")} hint={t("As it appears on the ID document")} required>
          <TextField value={nombre} onChangeText={setNombre} placeholder="Laura Martínez" />
        </Field>
        <Field label={t("Amount")} error={t("Enter an amount greater than zero")}>
          <TextField value="0" keyboardType="numeric" />
        </Field>
        <Field label={t("Portfolio")}>
          <TextField value={t("North")} disabled />
        </Field>
      </Seccion>

      <Seccion titulo="Badge">
        <Fila>
          <Badge label={t("Draft")} />
          <Badge tone="accent" icon="auto-awesome" label={t("New")} />
          <Badge tone="info" icon="info-outline" label={t("Scheduled")} />
        </Fila>
        <Fila>
          <Badge tone="success" icon="check-circle" label={t("Up to date")} />
          <Badge tone="warning" icon="schedule" label={t("Pending")} />
          <Badge tone="danger" icon="error-outline" label={t("Past due")} size="md" />
        </Fila>
      </Seccion>

      <Seccion titulo={t("Stepper and controls")}>
        <Stepper
          label={t("Create agent")}
          steps={[
            { id: "negocio", title: t("Your business"), state: "complete" },
            { id: "canal", title: t("Channel"), state: "error" },
            { id: "horario", title: t("Business hours||horario"), state: "current" },
            { id: "tono", title: t("Tone"), state: "upcoming" },
          ]}
        />
        <Checkbox label={t("I accept the terms")} checked={acepta} onCheckedChange={setAcepta} />
        <Switch label={t("WhatsApp notifications")} description={t("We message you one day before")} value={avisos} onValueChange={setAvisos} />
        <RadioGroup
          label={t("What will you use it for?")}
          value={tipo}
          onValueChange={setTipo}
          options={[
            { value: "ventas", label: t("Sales") },
            { value: "soporte", label: t("Support"), description: t("Handles customer questions") },
            { value: "cobranza", label: t("Collections"), disabled: true },
          ]}
        />
      </Seccion>

      <Seccion titulo={t("Launch path")}>
        <EncabezadoEscenario onCerrar={() => undefined} titulo={t("New agent · 2 of 5")} estaciones={ESTACIONES_DEMO} actual={1}>
          <PildoraDelAgente siglas="TO" nombre="Tomás" detalle={t("Schedule · Draft")} />
        </EncabezadoEscenario>
        <RutaDeEstaciones estaciones={ESTACIONES_DEMO} actual={3} />
        <BarraRecomendado cambios={2} onUsar={() => undefined} />
        <Elegible titulo={t("Scheduling")} ayuda={t("Books appointments and deliveries")} icono="event" etiqueta={t("Recommended")} elegido onPress={() => undefined} />
        <Elegible
          titulo={t("Sales")}
          icono="storefront"
          elegido={false}
          deshabilitado
          nota={t("You already have a “Sales” agent: edit it instead of creating another.")}
          onPress={() => undefined}
        />
        <View style={styles.fila}>
          <Chip titulo="Tomás" inicial="T" rol="radio" elegido onPress={() => undefined} />
          <Chip titulo="Sofía" inicial="S" rol="radio" elegido={false} onPress={() => undefined} />
        </View>
        <ResumenDeEstaciones estaciones={[{ id: "1", titulo: t("Type"), resumen: t("Scheduling") }]} onEditar={() => undefined} />
      </Seccion>

      <Seccion titulo={t("Channels")}>
        <Fila>
          <CanalIcono canal="whatsapp" />
          <CanalIcono canal="instagram" />
          <CanalIcono canal="messenger" />
          <CanalIcono canal="webchat" />
          <CanalIcono canal="whatsapp_waweb" size={18} />
          <CanalIcono canal="instagram" muted />
        </Fila>
      </Seccion>

      <Seccion titulo="Avatar">
        <Fila>
          <Avatar name="Laura Martínez" size="xs" />
          <Avatar name="Laura Martínez" size="sm" />
          <Avatar name="Laura Martínez" size="md" status={{ tone: "success", label: t("On route||ruta") }} />
          <Avatar name="Pedro Gómez" size="lg" status={{ tone: "danger", label: t("No signal") }} />
        </Fila>
      </Seccion>

      <Seccion titulo="Skeleton">
        <Fila>
          <Skeleton shape="circle" height={40} />
          <View style={styles.flex}>
            <Skeleton shape="text" lines={3} />
          </View>
        </Fila>
        <Skeleton shape="rect" height={64} />
      </Seccion>

      <Seccion titulo="KpiTile">
        <View style={styles.grilla}>
          <View style={styles.celda}>
            <KpiTile label={t("Amount collected")} value="$ 1.250.000" delta={12} period={t("vs. the previous 7 days")} />
          </View>
          <View style={styles.celda}>
            <KpiTile label={t("Past due")} value="14" delta={8} polarity="up-bad" period={t("vs. yesterday")} onPress={noop} />
          </View>
          <View style={styles.celda}>
            <KpiTile label={t("Customers")} value="128" delta={0} period={t("vs. yesterday")} />
          </View>
          <View style={styles.celda}>
            <KpiTile label={t("Collected today")} value="" loading />
          </View>
        </View>
        <KpiTile label={t("Visits")} value="" error={t("Couldn't load. Swipe to retry.")} />
      </Seccion>

      <Seccion titulo="ListItem / RecordRow">
        <View style={[styles.lista, { borderColor: c.border }]}>
          <ListItem
            leading={<Avatar name="Laura Martínez" />}
            title="Laura Martínez"
            subtitle="Calle 10 # 4-21"
            meta={t("Visit 9:30")}
            badge={<Badge tone="danger" icon="error-outline" label={t("Past due")} />}
            onPress={noop}
          />
          <ListItem title={t("North portfolio")} subtitle={t("42 customers")} selected onPress={noop} />
          <RecordRow
            title={t("Installment 3 payment")}
            subtitle="Laura Martínez"
            value="$ 120.000"
            valueTone="success"
            badge={<Badge tone="warning" icon="cloud-upload" label={t("Pending")} />}
            onPress={noop}
          />
          <ListItem title={t("Read only")} subtitle={t("No action")} />
        </View>
      </Seccion>

      <Seccion titulo="Card">
        <Card accentColor={c.statusSuccessFg} accessibilityLabel={t("Customer Laura")} onPress={noop}>
          <Text style={[shType.block, { color: c.text }]}>Laura Martínez</Text>
          <Text style={[shType.dense, { color: c.textMuted }]}>{t("WhatsApp · $120,000")}</Text>
          <Badge tone="success" icon="check-circle" label={t("Up to date")} />
        </Card>
        <Card>
          <Text style={[shType.body, { color: c.text }]}>{t("Card with no action")}</Text>
        </Card>
      </Seccion>

      <Seccion titulo="SyncStatus">
        <SyncStatus state="online" />
        <SyncStatus state="offline" pending={3} />
        <SyncStatus state="syncing" pending={3} />
        <SyncStatus state="error" pending={3} onRetry={noop} />
      </Seccion>

      <Seccion titulo="EmptyState">
        <View style={[styles.lista, { borderColor: c.border }]}>
          <EmptyState
            icon="people-outline"
            title={t("No customers yet")}
            description={t("Add the first one to start collecting.")}
            action={{ label: t("New customer"), onPress: noop }}
            secondaryAction={{ label: t("Import"), onPress: noop }}
          />
        </View>
      </Seccion>

      <Seccion titulo="Drawer / NavGroup">
        <NavGroup label={t("Collections")} icon="payments" abierto={grupoAbierto} onToggle={() => setGrupoAbierto((v) => !v)}>
          <ListItem title={t("Collectors")} leading={<Icono name="manage-accounts" size={20} color={c.textMuted} />} selected showChevron={false} onPress={() => undefined} />
          <ListItem title={t("Portfolios")} leading={<Icono name="account-balance-wallet" size={20} color={c.textMuted} />} showChevron={false} onPress={() => undefined} />
        </NavGroup>
        <NavGroup label={t("Store (pack off)")} icon="storefront" abierto bloqueado onToggle={() => undefined} />
        <Button variant="secondary" onPress={() => setCajonAbierto(true)}>
          {t("Open Drawer")}
        </Button>
        <Drawer abierto={cajonAbierto} onCerrar={() => setCajonAbierto(false)} testID="catalogo-drawer" cerrarConBack>
          <Text accessibilityRole="header" style={[shType.h1, { color: c.text }]}>
            {t("Sample drawer")}
          </Text>
          <ListItem title={t("Close")} showChevron={false} onPress={() => setCajonAbierto(false)} />
        </Drawer>
      </Seccion>
      <Seccion titulo={t("Toast and Sheet")}>
        <Fila>
          <Button variant="secondary" onPress={() => toast.success(t("Payment recorded"))}>
            {t("Success toast")}
          </Button>
          <Button variant="secondary" onPress={() => toast.error(t("Couldn't save. Check the connection."))}>
            {t("Error toast")}
          </Button>
        </Fila>
        <Button variant="secondary" iconLeft="vertical-align-top" onPress={() => setHojaAbierta(true)}>
          {t("Open Sheet")}
        </Button>
      </Seccion>

      <Sheet
        visible={hojaAbierta}
        onClose={() => setHojaAbierta(false)}
        title={t("Record payment")}
        description={t("Installment 3 of 12 · Laura Martínez")}
        footer={
          <>
            <View style={styles.flex}>
              <Button variant="secondary" fullWidth onPress={() => setHojaAbierta(false)}>
                {t("Cancel")}
              </Button>
            </View>
            <View style={styles.flex}>
              <Button
                fullWidth
                onPress={() => {
                  setHojaAbierta(false);
                  toast.success(t("Payment recorded"));
                }}
              >
                {t("Register")}
              </Button>
            </View>
          </>
        }
      >
        <Field label={t("Amount")} required>
          <TextField keyboardType="numeric" placeholder="$ 0" />
        </Field>
        <Field label={t("Note")} hint={t("Optional")}>
          <TextField multiline />
        </Field>
      </Sheet>
    </ScrollView>
  );
}

const ESTACIONES_DEMO = localizedList(() => [
  { id: "tipo", titulo: t("Type") },
  { id: "habilidades", titulo: t("Skills") },
  { id: "datos-cliente", titulo: t("Customer details") },
  { id: "datos-probar", titulo: t("Test data") },
  { id: "revisar", titulo: t("Review and publish") },
]);

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  const { c } = useKit();
  return (
    <View style={styles.seccion}>
      <Text accessibilityRole="header" style={[shType.block, { color: c.text }]}>
        {titulo}
      </Text>
      {children}
    </View>
  );
}

function Fila({ children }: { children: ReactNode }) {
  return <View style={styles.fila}>{children}</View>;
}

const styles = StyleSheet.create({
  contenido: { gap: shSpace[6], paddingBottom: shSpace[16] },
  seccion: { gap: shSpace[3], paddingHorizontal: shSpace[4] },
  fila: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: shSpace[2] },
  flex: { flex: 1 },
  grilla: { flexDirection: "row", flexWrap: "wrap", gap: shSpace[3] },
  celda: { flexGrow: 1, flexBasis: 150 },
  lista: { borderWidth: 1, borderRadius: shRadius.md, overflow: "hidden" },
});
