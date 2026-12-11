/* Presets, estilos de piedra, formas, tipografías y banco de inspiración en español */

window.LAPIDAS_PRESETS = {
  shapes: [
    { id: "arch", label: "Arco Clásico", icon: "∩" },
    { id: "gothic", label: "Arco Gótico", icon: "⋀" },
    { id: "baroque", label: "Barroco", icon: "❦" },
    { id: "pediment", label: "Templete", icon: "△" },
    { id: "cross", label: "Corona Cruz", icon: "✝" },
    { id: "obelisk", label: "Estela", icon: "⬟" }
  ],

  stones: [
    {
      id: "carrara",
      label: "Mármol Carrara",
      swatch: "linear-gradient(135deg, #f0ece3 0%, #d8d4cb 50%, #eae6dd 100%)",
      isDark: false,
      base: "#e7e3da",
      edgeDark: "#9c978d",
      edgeLight: "#faf8f2",
      groove: "#524e47",
      highlight: "rgba(255, 255, 255, 0.82)",
      textDark: "#383530",
      textLight: "#f5f2eb"
    },
    {
      id: "granite_dark",
      label: "Granito Oscuro",
      swatch: "linear-gradient(135deg, #3c4047 0%, #1e2126 55%, #30343a 100%)",
      isDark: true,
      base: "#292d33",
      edgeDark: "#121417",
      edgeLight: "#555b66",
      groove: "#0d0f12",
      highlight: "rgba(210, 218, 228, 0.34)",
      textDark: "#141619",
      textLight: "#d9dde3"
    },
    {
      id: "limestone",
      label: "Caliza Antigua",
      swatch: "linear-gradient(135deg, #d8ccb4 0%, #b7a88e 60%, #cfc1a8 100%)",
      isDark: false,
      base: "#ccc0a8",
      edgeDark: "#82755f",
      edgeLight: "#ece3d0",
      groove: "#4f4638",
      highlight: "rgba(255, 249, 235, 0.72)",
      textDark: "#3e362a",
      textLight: "#f7f1e3"
    },
    {
      id: "slate",
      label: "Pizarra Negra",
      swatch: "linear-gradient(135deg, #434b56 0%, #262c34 55%, #373f4a 100%)",
      isDark: true,
      base: "#313842",
      edgeDark: "#161a20",
      edgeLight: "#5e6878",
      groove: "#13171c",
      highlight: "rgba(205, 218, 235, 0.32)",
      textDark: "#171b21",
      textLight: "#dde4ed"
    },
    {
      id: "granite_grey",
      label: "Granito Gris",
      swatch: "linear-gradient(135deg, #b8bcbf 0%, #868b90 55%, #a7abaf 100%)",
      isDark: false,
      base: "#a1a6aa",
      edgeDark: "#5e6368",
      edgeLight: "#d6d9dc",
      groove: "#2f3337",
      highlight: "rgba(245, 248, 250, 0.65)",
      textDark: "#24272b",
      textLight: "#f2f4f6"
    },
    {
      id: "rose_marble",
      label: "Mármol Rosa",
      swatch: "linear-gradient(135deg, #e5d2c9 0%, #c4a89d 55%, #dcc6bc 100%)",
      isDark: false,
      base: "#d8c2b8",
      edgeDark: "#8f756b",
      edgeLight: "#f2e5de",
      groove: "#57433c",
      highlight: "rgba(255, 246, 240, 0.75)",
      textDark: "#43322c",
      textLight: "#fbf3ef"
    }
  ],

  fonts: [
    {
      id: "ibarra",
      label: "Ibarra Real Bold",
      titleFamily: "'Ibarra Real Nova', Georgia, serif",
      bodyFamily: "'Ibarra Real Nova', Georgia, serif",
      titleWeight: "700",
      uppercaseTitle: false,
      italicBody: true
    },
    {
      id: "comic",
      label: "Comic Sans",
      titleFamily: "'Comic Sans MS', 'Comic Neue', 'Chalkboard SE', cursive",
      bodyFamily: "'Comic Sans MS', 'Comic Neue', 'Chalkboard SE', cursive",
      titleWeight: "700",
      uppercaseTitle: false,
      italicBody: false
    },
    {
      id: "sancreek",
      label: "Sancreek",
      titleFamily: "'Sancreek', Georgia, serif",
      bodyFamily: "'Ibarra Real Nova', Georgia, serif",
      titleWeight: "400",
      uppercaseTitle: false,
      italicBody: true
    },
    {
      id: "manufacturing",
      label: "Manufacturing Consent",
      titleFamily: "'Manufacturing Consent', Georgia, serif",
      bodyFamily: "'Ibarra Real Nova', Georgia, serif",
      titleWeight: "400",
      uppercaseTitle: false,
      italicBody: true
    },
    {
      id: "amarante",
      label: "Amarante",
      titleFamily: "'Amarante', Georgia, serif",
      bodyFamily: "'Cormorant Garamond', Georgia, serif",
      titleWeight: "400",
      uppercaseTitle: false,
      italicBody: true
    },
    {
      id: "cinzel",
      label: "Romana Cincel",
      titleFamily: "'Cinzel', 'Trajan Pro', 'Palatino Linotype', Georgia, serif",
      bodyFamily: "'Cormorant Garamond', 'Palatino Linotype', Georgia, serif",
      titleWeight: "700",
      uppercaseTitle: true,
      italicBody: true
    },
    {
      id: "imfell",
      label: "Epitafio S. XVII",
      titleFamily: "'IM Fell English', Georgia, serif",
      bodyFamily: "'IM Fell English', Georgia, serif",
      titleWeight: "400",
      uppercaseTitle: false,
      italicBody: true
    },
    {
      id: "editorial",
      label: "Editorial Clásica",
      titleFamily: "'Playfair Display', Georgia, 'Times New Roman', serif",
      bodyFamily: "'Cormorant Garamond', Georgia, serif",
      titleWeight: "700",
      uppercaseTitle: false,
      italicBody: true
    }
  ],

  hierarchies: [
    { id: "monumental", label: "Monumental", desc: "Equilibrio clásico" },
    { id: "epitaph", label: "Epitafio rey", desc: "Frase grande, nombre firma" },
    { id: "theatrical", label: "Teatral", desc: "Cabecera grande y fechas finas" },
    { id: "minimal", label: "Minimal", desc: "Aireado y espaciado" },
    { id: "plaque", label: "Cartela", desc: "Causa grabada en placa" }
  ],

  nameSizes: [
    { id: "sm", label: "S", mult: 0.78 },
    { id: "md", label: "M", mult: 1.0 },
    { id: "lg", label: "L", mult: 1.2 },
    { id: "xl", label: "XL", mult: 1.38 }
  ],

  epitaphSizes: [
    { id: "sm", label: "S", mult: 0.84 },
    { id: "md", label: "M", mult: 1.0 },
    { id: "lg", label: "L", mult: 1.24 }
  ],

  caseModes: [
    { id: "auto", label: "Auto" },
    { id: "upper", label: "MAYÚS" },
    { id: "normal", label: "Normal" }
  ],

  engravings: [
    { id: "chiseled", label: "Cincelado Natural" },
    { id: "chalk", label: "Plata / Marfil" },
    { id: "ink", label: "Grabado Oscuro" },
    { id: "gold", label: "Oro Antiguo" }
  ],

  borders: [
    { id: "double", label: "Doble Filete" },
    { id: "victorian", label: "Victoriano" },
    { id: "simple", label: "Cincel Simple" },
    { id: "none", label: "Sin Marco" }
  ],

  ornaments: [
    { id: "laurel", label: "Laurel", icon: "🌿" },
    { id: "angel", label: "Angelito", icon: "👼" },
    { id: "skull", label: "Calavera", icon: "💀" },
    { id: "cross", label: "Cruz", icon: "✝" },
    { id: "rose", label: "Rosa", icon: "🌹" },
    { id: "hourglass", label: "Reloj Arena", icon: "⏳" },
    { id: "chalice", label: "Brindis", icon: "🍷" },
    { id: "moon", label: "Luna", icon: "☾" },
    { id: "dove", label: "Alas", icon: "🕊" },
    { id: "cat", label: "Gato", icon: "🐈" },
    { id: "star", label: "Estrella", icon: "✦" },
    { id: "none", label: "Ninguno", icon: "—" }
  ],

  decorations: [
    { id: "angel_statue", label: "Angelito", desc: "Esculpido en lo alto" },
    { id: "raven", label: "Cuervo", desc: "Posado a la derecha" },
    { id: "owl", label: "Búho", desc: "Posado a la izquierda" },
    { id: "stone_bouquet", label: "Ramo de piedra", desc: "Tallado en el pedestal" },
    { id: "stone_candle", label: "Vela fija", desc: "Encendida en la base" }
  ],

  photoFilters: [
    { id: "sepia", label: "Porcelana Sepia" },
    { id: "bw", label: "B&N Antiguo" },
    { id: "stone", label: "Relieve Piedra" },
    { id: "vintage", label: "Color Vintage" }
  ],

  headers: [
    "R. I. P.",
    "AQUÍ YACE",
    "D. E. P.",
    "EN MEMORIA DE",
    "Q. E. P. D.",
    "DESCANSA EN PAZ",
    "SE NOS FUE"
  ],

  epitaphs: {
    humor: [
      "«Os dije que no me encontraba bien.»",
      "«Por fin nadie me va a preguntar qué tal el trabajo.»",
      "«Aquí estoy fresquito, no molesten.»",
      "«No estoy muerto, solo me he echado una siesta definitiva.»",
      "«Borrad mi historial del navegador, por favor.»",
      "«Si estás leyendo esto, estás pisando mi salón.»",
      "«Me prometieron que el lunes empezaba la dieta.»",
      "«Al menos aquí abajo no hay grupos de WhatsApp.»",
      "«Se aceptan visitas, pero traed croquetas.»",
      "«Vine a la fiesta por la barra libre y me quedé para siempre.»",
      "«Aquí yace alguien que jamás cerró las pestañas del navegador.»",
      "«No lloréis por mí, llorad por la hipoteca.»",
      "«Por fin tengo cobertura cero y nadie me puede llamar.»",
      "«Dejo mis plantas al más valiente. Suerte.»",
      "«Todo era risa hasta que dijo: “esto caducó ayer, no pasa nada”.»"
    ],
    fiesta: [
      "«La última y nos vamos. (Era mentira).»",
      "«Murió como vivió: diciendo “cinco minutitos más”.»",
      "«Que pongan buena música o me levanto.»",
      "«Aquí reposa el alma de la pista de baile.»",
      "«Prometió volver pronto a casa. Todavía lo esperan.»",
      "«Brindad por mí, que yo invito a la primera ronda en el más allá.»",
      "«Nunca dijo que no a una ronda extra.»",
      "«Se marchó antes de recoger la mesa. Jugada maestra.»",
      "«Que nadie apague la música por mi culpa.»",
      "«Vivió rápido, cenó tarde y durmió poco.»"
    ],
    dramatico: [
      "«Demasiado icónico para este plano terrenal.»",
      "«El drama nunca muere, solo cambia de escenario.»",
      "«Si no hay lágrimas teatrales, ni os acerquéis.»",
      "«Se fue sin perdonar el último visto sin respuesta.»",
      "«Una leyenda no muere: entra en modo exclusivo.»",
      "«Me voy, pero dejo el listón inalcanzable.»",
      "«Traed flores caras. Nada de claveles de gasolinera.»",
      "«Mi único arrepentimiento fue no ser aún más dramático.»"
    ],
    solemne: [
      "«Polvo somos, mas qué bien lo pasamos mientras duró.»",
      "«Quien bien vivió, dejó risa y recuerdo eterno.»",
      "«Entre piedra y silencio reposa un espíritu indomable.»",
      "«No terminó el viaje, solo cambió de constelación.»",
      "«Que la tierra le sea leve y la sobremesa eterna.»",
      "«Su memoria florece en cada brindis compartido.»",
      "«Descansa al fin quien nunca supo estarse quieto.»"
    ]
  },

  causes: [
    "Causa: Dijo «aguántame el vaso y mira esto»",
    "Causa: Sobredosis de croquetas caseras",
    "Causa: Intentó doblar una sábana bajera",
    "Causa: Exceso de cafeína y cero horas de sueño",
    "Causa: Murió esperando un mensaje que nunca llegó",
    "Causa: Se rió demasiado fuerte de su propio chiste",
    "Causa: Confió en el «nos tomamos solo una»",
    "Causa: Discutió con el GPS y tomó el atajo",
    "Causa: Bailó hasta que fallaron las rodillas",
    "Causa: Se comió el último trozo que no era suyo",
    "Causa: Le dio al botón de «actualizar ahora» antes de una entrega",
    "Causa: Alergia severa a madrugar los lunes",
    "Causa: Dijo «esto lo arreglo yo en cinco minutos»",
    "Causa: Atrapado en una reunión que pudo ser un correo",
    "Causa: Intentó montar un mueble sin leer las instrucciones",
    "Causa: Demasiado sarcasmo acumulado",
    "Causa: Se quedó sin batería al 1% buscando la salida",
    "Causa: Puso «jajaja» sin reírse y el karma actuó"
  ],

  sampleDates: [
    "1990 — 2026",
    "1994 — Todavía coleando",
    "1988 — Hasta que aguante el cuerpo",
    "1996 — Próximamente",
    "1992 — 2099 (con suerte)",
    "1985 — En mantenimiento"
  ]
};
