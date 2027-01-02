# CHANGELOG — App oficial SolversHub

## 1.0.0 (en preparación)

**App oficial**: el APK de cobranza evoluciona a la app de todo el panel de SolversHub
(SPEC-25), conservando el flujo de campo intacto.

### Nuevo

- Arreglos del ciclo de pruebas 2027-01-01: quien tiene varios negocios vuelve a ver «Elige tu negocio» al entrar (la app abría siempre el de por defecto), también si la cierra sin elegir; y un gestor sin el permiso «Ver cartera» conserva la cabecera y el menú en Inicio, Clientes y Diario. En Equipo, el dueño puede volver a guardar permisos y «Sin acceso» en un módulo cierra también sus secciones. Al eliminar un cliente que debe, la app dice por qué no se puede. Llega por OTA.
- Cobrar, cancelar y devolver desde el detalle del pedido (HU-MOS-02 y HU-MOS-03): «Registrar pago» guarda si fue en efectivo (con el cambio), datáfono o transferencia (con la referencia); cancelar pide el motivo; «Devolver productos» registra cuántas unidades volvieron. Un pedido entregado ya no se cancela: se devuelve. Las tres exigen conexión; cancelar antes quedaba en cola. Va después del servidor.
- Inglés y español: la app abre en el idioma del lugar donde está el teléfono (según su zona horaria) y se cambia en el inicio de sesión, el menú o la cuenta; queda guardado. Los errores y catálogos que la API envía en español también se ven en inglés (`src/core/i18n/api.json`). Los enlaces al panel y a la landing usan sus direcciones nuevas, así que va después de ellos. Llega por OTA.
- Precio de un producto escrito con puntos de miles: «25.000» se guarda como $ 25.000 (antes, como $ 25) y un precio que no se entiende se avisa bajo el campo en vez de guardar el producto sin precio.
- Detalle del pedido en Ventas › Pedidos: tocar cualquier pedido (del asistente, del mostrador o de la tienda) abre qué pidió el cliente, el total, la entrega y el pago, con un botón para el paso siguiente y los demás cambios en «Más acciones». Reemplaza el menú de estados, que en Android no dejaba salir sin elegir uno. Desde ahí se revisa el comprobante de una transferencia (foto, lo que se leyó, confirmar o rechazar con motivo), se marca como pagada la que se verificó en el banco y se resuelve un pago en revisión. La ficha del cliente se abre desde el pedido. Un aviso de pedido y un resultado de la búsqueda abren ese pedido, aunque no esté en la lista. Con solo lectura se ve todo y no se ofrece cambiar nada. Llega por OTA.
- Fotos livianas de productos (HU-CRM-30): en Comercio › Productos la lista carga la versión de 320 px en vez de la original; con un servidor que no la tenga usa la original. Al editar un producto con foto subida se ve la foto con un aviso (se cambia en el panel web) y guardar ya no la toca; con link externo, el campo muestra el link que se guardó. Antes el campo traía la URL firmada, que vence, y al guardar reemplazaba el link. Requiere agent-core#1176. Llega por OTA.
- Aviso de ubicación del gestor (HU-COB-11): la primera vez que inicia el GPS de la trayectoria, el gestor ve qué se comparte. Su posición llega al negocio cada 30 s con la trayectoria activa y la app abierta, y también se guarda la de cada visita y pago. Con la app cerrada o la trayectoria detenida no se envía. Las posiciones de la ruta se borran a los 30 días. Con «Ahora no» el GPS no arranca. El aviso vuelve a salir solo si cambia el texto (`VERSION_AVISO_UBICACION`). Además, «Detener y enviar» siempre cierra la jornada en el servidor, aunque haya menos de 2 puntos («Jornada cerrada.»): antes el gestor quedaba «sin señal» en el mapa del dueño hasta la medianoche. Llega por OTA.
- Nuevo pedido de mostrador (HU-MOS-01, SPEC-62): en Comercio › Pedidos, quien puede escribir en Comercio crea una venta presencial desde una hoja inferior: productos y cantidades, descuento del pedido, cómo paga (efectivo, datáfono o transferencia) y cliente (sin datos o nuevo). El total que se ve es una estimación; el servidor calcula precios y total. Cada intento lleva su `Idempotency-Key`, así un reintento por red no duplica la venta ni el descuento de stock. Si falta stock aparece «Vender igual» (el stock queda en 0; el negocio puede no permitirlo). El pedido queda abierto con el pago pendiente. Requiere agent-core con `POST /pack/commerce/orders` (agent-core#1100). Llega por OTA.
- Gestor sin permiso `actualizar_cliente` (agent-core#705): la app de campo ya no ofrece «Nuevo cliente» ni «Registrar cliente» en la lista vacía; sin ese permiso el servidor responde 403. Se agregan `editar_cuota` y `eliminar_cuota` al catálogo de permisos (la app de campo no tiene esas acciones en pantalla).
- Referidos (HU-REF-15, SPEC-55): en la tarjeta de cuenta del cajón, solo para el owner (sección `referidos`), una pantalla de solo lectura con su código y su enlace `solvershub.site/?ref=CODIGO`, el menú de compartir del sistema con el mensaje y el enlace, el resumen (créditos ganados, en espera y referidos activos) y la lista paginada de referidos con estado, plan, su recompensa, la fecha estimada y el motivo público. Regenerar el código y configurar el programa quedan en el panel. Los avisos `referido_calificado` y `referido_otorgado` abren la pantalla; el regalo de bienvenida y los tipos que la app no conoce se leen sin romper. Tipos de API regenerados desde agent-core develop.
- Edición navideña de la marca (1 dic – 6 ene, hora de Bogotá): el login y el logo horizontal con ícono llevan guirnaldas enrolladas en las líneas de HUB, luces amarillas pegadas y gorro de felpa como capa aditiva sobre el logo oficial, en los dos temas. Llega por OTA; el ícono nativo no cambia (necesita build). `EXPO_PUBLIC_XMAS_DOODLE=on|off` la fuerza. Ver `docs/navidad-2026.md`.
- Reportar un problema (HU-FB-07, SPEC-54): en la tarjeta de cuenta del cajón, cualquier usuario del negocio cuenta un error, una mejora o una idea con título, descripción, área y hasta 5 capturas (galería o cámara, comprimidas a JPEG; sin PDF en la app). El borrador y su `Idempotency-Key` quedan en el celular hasta que el backend confirma: si la señal se corta, «Reintentar envío» repite la misma clave y no se duplica. «Mis reportes» muestra estado, tipo, fecha y créditos de regalo (el owner ve también los del negocio); el detalle trae las capturas por URL firmada, el motivo del rechazo y la etiqueta «Duplicado». El aviso `feedback_reporte` abre el detalle. Con la bandera apagada (catálogo 404) la entrada no sale. El saldo desglosado suma la fila «Regalos».
- Ruta de lanzamiento (HU-APP-23, SPEC-49): la bienvenida y Nuevo agente pasan a las mismas 5 estaciones que el panel (Tu negocio o Tipo, Habilidades, Datos del cliente, Datos para probar y Revisar y publicar), a pantalla completa con la franja del escenario, la mini ruta y el pie fijo. Todo llega con lo recomendado («Laura» en la bienvenida, «Tomás» en Agenda) y «Usar lo recomendado» deshace los cambios. Nuevo agente crea el borrador al salir de «Tipo» y lo retoma sin duplicarlo, avisa el tipo ocupado (con «Desarchívalo» si está archivado) y publica eligiendo dónde atiende. Las estaciones 1 a 4 tienen un chat simulado sin red; la 5 prueba al agente de verdad.
- Datos del cliente como estación 3 (HU-APP-24, SPEC-49): en la bienvenida y en Nuevo agente el dueño elige qué datos pide el agente, con «Cuánto pregunta» («Lo justo» recomendado), una tarjeta por operación con Requerido, Recomendado o No pedir (ícono y palabra), los datos que exige el sistema fijos y explicados, «Tipos de pedido» en Ventas (el último no se apaga) y «Consultar historial». «Guardar y seguir» escribe un solo `PUT /admin/agents/{id}/datos-cliente`; si falla, se queda con el error y «Reintentar».
- Telegram (HU-CONN-28, ADR-0199): las conversaciones y conexiones de Telegram se ven con su logo y la etiqueta «Telegram», y la conexión muestra el @usuario del bot (nunca su id).
- «Documentación» en la tarjeta de cuenta del cajón (entre Perfil y Tema oscuro): abre la wiki del panel (`/ayuda`, exige sesión del panel) en el navegador del sistema. `LICENSE` con el titular del proyecto y aviso de Expo en `NOTICE`.
- Seguridad del negocio (SPEC-42, ADR-0174): la app registra el teléfono (`X-Device-Id` en toda
  petición, también el refresh, y `device-session` al elegir negocio y al reanudar) y, si el
  dueño aún no lo aprueba o lo bloqueó, muestra una pantalla que lo explica en vez de un error;
  la espera sondea cada 10 s y entra sola al aprobarse. Dispositivos y Alertas de acceso pasan de
  Cobranza a la entrada «Seguridad» del cajón (secciones `devices` y `access_alerts`).
- Logo definitivo de SolversHub en el ícono (iOS y adaptativo de Android, con capa
  monocroma para íconos temáticos), el splash y la pantalla de login.
- Splash compacto (logo a 220 dp sobre navy profundo) que se retiene hasta que la app está
  lista, y presentación en video de primer inicio para quien aún no tiene sesión: omitible,
  silenciada por defecto, con botón de sonido y respeto por “reducir movimiento”.
- Login unificado (panel + campo vía intercambio de tokens), recuperación de contraseña con
  código de un solo uso y desbloqueo biométrico opt-in.
- PanelShell por permisos: Dashboard con KPIs, Operación (conversaciones con acciones,
  escalaciones, clientes), Cobranza admin (resumen, clientes con ficha y cambios, pagos,
  promesas, dispositivos, auditoría, gestores con permisos finos y propietario con cargos y
  mensajes), Comercio (resumen con KPIs, pedidos con cambio de estado, productos,
  promociones, categorías), Agenda en una sola vista (varias agendas con chips y filtros,
  línea del día con arrastre y redimensión, y cajón de ajustes de tipos, horario y agendas;
  Google Calendar se conecta desde Conexiones), Negocio (plan/consumo, costos IA), Configuración (colaboradores,
  habilidades, conexiones con checklist de Meta, ajustes del agente: identidad, cerebro y
  memoria) y Herramientas/Plataforma (DLQ, negocios para master).
- Clientes con paridad al panel: tarjetas con avatar, clasificación, canal,
  teléfono, ubicación, agentes y estado del bot; filtros por canal, conexión y
  packs, paginación, exportación CSV y envío de plantilla desde la tarjeta. La
  ficha del CRM suma perfil editable, pestañas por agente, geocodificación y
  consentimiento. En Cobranza, los clientes de cartera estrenan tarjetas,
  filtro por cartera, alta/edición/eliminación y ficha con préstamos,
  pagos/abonos, cuotas y movimientos.
- Resumen por agente (ADR-0171): el Resumen muestra los KPIs del agente general y, en una
  sección plegable por especialista, los de su actividad y los de su módulo (pedidos, citas,
  recaudo…), siempre contra los 7 días previos. Cada cifra con pantalla en la app lleva a ella; si
  el servicio no responde, quedan las tarjetas de siempre. Las tarjetas usan el `KpiTile` del kit.
- Búsqueda global con resultados por sección (y fallback local sin red).
- Cobranza admin profunda: detalle de cartera (caja, ajustes, liquidación por período, ruta
  optimizada), reportes consolidados, monitoreo IA, reglas de negociación y alertas de acceso.
- Escrituras móviles: crear productos/categorías/promociones, tipos y bloqueos de agenda,
  invitar colaboradores.
- Bandeja de conversaciones con paridad del panel: filtros por estado y conexión, tarjetas con
  último mensaje/canal, lista e hilo en vivo, ticket de escalación, notas internas, plantillas
  fuera de la ventana de 24 h y uso de tokens.
- Herramientas profundas: playground del asistente, plan y suscripción (purga para master),
  plantillas Meta por conexión, opt-out de push y deep links desde resultados de búsqueda.
- Sync offline-first por módulos (cursor incremental, caché cifrada, escrituras encoladas).
- Notificaciones push (Expo) con deep link al diario de campo.
- Seguridad: almacenamiento local cifrado (SQLCipher), certificate pinning de la API,
  auditoría local de acciones críticas.
- Cajón del panel: logo horizontal de SolversHub, grupos plegados con scroll a la sección
  activa y tarjeta de cuenta fija (avatar, nombre y correo) con Perfil, tema y cerrar sesión.
- Perfil propio en la app: nombre, usuario, teléfono, foto y cambio de contraseña, como ruta
  del panel con gesto de volver.

- Cobranza por jerarquía de datos (HU-UX-12): cinco áreas (Resumen, Carteras, Actividad,
  Equipo, Asistente) en dos niveles, en vez de 12 pastillas planas; Clientes pasa a la
  cartera (la ficha de cartera lista sus clientes y el header muestra cartera › cliente);
  Monitoreo IA ya no repite la lista de promesas y Cobranza ya no incluye «Cobros al
  propietario» (lo maneja el agente de suscripciones).

### Campo (sin regresiones)

- Diario, clientes, visitas pago/no-pago, gastos con evidencias, trayectoria GPS,
  liquidación con PDF y cola offline idempotente — intactos, ahora sobre la base cifrada.

### Técnico

- Avisos de seguimiento de Ventas (HU-AOS-70, ADR-0193): leen y guardan la config de Captar leads del core
  (`/admin/captar-leads/config`), no la de comercio. Tipos de la API regenerados con agent-core develop.

- App sobre **Expo SDK 58** (React Native 0.88 y React 19.3): es un cambio nativo, así que
  necesita binario nuevo (APK/AAB); los binarios anteriores en SDK 57 no reciben el OTA.
  Requiere Node 22.13+/24.3+ para compilar.

### Corregido

- El chat web sale en Conexiones (HU-AOS-95): antes un negocio que solo tenía chat web se veía sin conexiones. Donde atiende el Coordinador se ven también sus habilidades fijas, en solo lectura. Llega por OTA.
- Iniciar sesión con varios negocios abre «Elige tu negocio». Antes la app se volvía a montar al iniciar sesión y entraba directo al panel del primero. Ahora solo se vuelve a montar al cerrar sesión. Con desbloqueo biométrico, tras desbloquear se sigue en el selector. Llega por OTA.
- «Elige tu negocio» al iniciar sesión muestra todos los negocios de la cuenta. Antes solo salía el que el servidor marca como seleccionado, y quien tenía varios (también el master) no podía entrar a los demás. Llega por OTA.
- Ficha del cliente en la app de campo: un cliente con tipo de documento `cc` o `ce` (los que guarda el panel) mostraba «Documento: undefined» y el gestor no podía corregir su número. Llega por OTA.
- Pantallas del panel sin encabezado propio (Inicio, Comercio, Calendario, Negocio,
  Configuración) y el selector de negocio respetan el área segura: las pestañas ya no quedan
  bajo la barra de estado (el toque se perdía en Android edge-to-edge).
- Cobranza admin: la barra de pestañas ya no deja un hueco vacío antes del contenido.
- Calendario · Horario confirma "Horario guardado."; Ajustes muestra el resultado junto al
  botón Guardar (antes quedaba arriba, fuera de pantalla).
- Cada pestaña inferior del panel tiene su propio ícono (todas usaban la casa y las
  etiquetas van truncadas).
- Calendario · Conectar con Google abre el panel del mismo entorno que la API (estaba fijo a
  test) y en el negocio activo de la app (`?tenant=`): el panel avisa si su sesión está en
  otro negocio antes de conectar.
- Configuración · Cerebro y Memoria: los números aceptan coma decimal, solo dígitos y sin ceros
  a la izquierda; un campo vacío o fuera de rango se marca y no se guarda (antes pasaba como 0
  o como el valor por defecto en silencio). Los decimales usan el teclado con punto y coma.
- Configuración · Frases prohibidas, palabras de escalamiento y palabras de baja pasan de un
  texto separado por comas a una lista con botón Agregar (también con Enter) y ✕ para quitar:
  ahora se pueden registrar frases con espacios y comas («no, gracias»), sin repetidas ni
  tildes o mayúsculas distintas.
- Configuración · Si escribes una frase en esas listas y pulsas Guardar sin tocar Agregar, la
  frase se suma y se guarda (antes se perdía sin aviso). Si es demasiado corta o la lista está
  llena, aparece un aviso junto al campo y no se guarda. Dos frases hechas solo de emojis o
  símbolos ya no se toman como repetidas.
