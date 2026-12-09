// Estado global compartido de la interfaz.
//
// Se expone un único objeto (`estadoApp`) en lugar de variables `export let`
// porque un módulo ES no puede reasignar desde fuera una variable importada.
// Así cualquier módulo lee y actualiza `estadoApp.campo` sin duplicar la
// fuente de verdad.

// --- Configuración de la paginación de grupos guardados ---
export const GRUPOS_POR_PAGINA_POR_DEFECTO = 10;
export const GRUPOS_POR_PAGINA_MAX = 500;
export const GRUPOS_POR_PAGINA_OPCIONES = [5, 10, 20, 50];

// --- Valores por defecto de la configuración ---
export function crearAjustesPorDefecto() {
    return {
        delayAutoprocesadoMs: 500,
        tema: 'claro',
        formatoNumeros: 'punto',
        incluirColoresExportacion: true,
        columnasExportacion: ['ingrediente', 'codigo', 'unidad', 'cantidad', 'total', 'comentarios'],
        ingredientesNoEncontrados: 'omitir',
        // Automatizaciones: solo se aplican a valores realmente ausentes
        // (primera ejecución). Un `false` guardado por el usuario se respeta.
        autoCalcularVinculados: true,
        autoCalcularProporciones: true
    };
}

export function crearMapeoPorDefecto() {
    return {
        sinonimosIngrediente: ['ingrediente', 'descripción', 'material'],
        sinonimosUnidad: ['u/m', 'um', 'unidad'],
        // Una sola lista de cantidad: incluye las abreviaturas que antes
        // estaban repartidas entre prefijos y etiquetas parciales.
        sinonimosCantidad: ['cantidad', 'cant.', 'cant', 'ctdad.', 'ctdad', 'peso', 'q'],
        sinonimosTotal: ['total', 'total cantidad'],
        palabrasFilaIgnorada: ['material', 'descripción'],
        unidades: [
            { estandar: 'Litro', variantes: ['litro', 'litros', 'lt', 'lts', 'l'] },
            { estandar: 'Kilo', variantes: ['kilo', 'kilos', 'kg', 'kgs', 'kilogramo', 'kilogramos'] },
            { estandar: 'Gramo', variantes: ['gramo', 'gramos', 'g', 'gr', 'grs'] },
            { estandar: 'Unidad', variantes: ['unidad', 'unidades', 'un', 'und', 'u'] }
        ],
        filasCabeceraIgnoradas: 0,
        filasEscaneoCabecera: 15
    };
}

export function crearMapeoGruposPorDefecto() {
    return {
        codigo: ['codigo', 'cod', 'clave'],
        asignatura: ['asignatura', 'materia', 'ramo', 'curso'],
        secciones: ['secciones', 'seccion'],
        alumnos: ['alumnos x seccion', 'alumnos', 'alumno']
    };
}

// --- Estado mutable de la aplicación ---
export const estadoApp = {
    // Consolidado actual y datos de origen
    seccionesActuales: [],
    ingredientesConsolidados: [],
    ingredientesPorArchivo: [],
    ingredientesPorHoja: [],
    tituloConsolidado: 'Consolidado de ingredientes',
    diccionarioMaestro: [],

    // Selección múltiple de filas
    filasSeleccionadas: new Set(),
    estadoArrastreFilas: null,
    frameAutoScrollFilas: null,

    // Búsqueda en la tabla consolidada
    terminoBusqueda: '',
    modoAislado: false,
    filtroColorActivo: false,

    // Configuración cargada desde Rust
    ajustesProcesamiento: crearAjustesPorDefecto(),
    mapeoInsumos: crearMapeoPorDefecto(),
    mapeoGrupos: crearMapeoGruposPorDefecto(),
    ajustesCargadosPromise: null,
    vistaCompactaCargadaPromise: null,
    formatoNumerosVista: null,

    // Control de concurrencia y autoprocesado
    idSeleccionHojas: 0,
    idRecalculoTabla: 0,
    tareasProcesando: 0,
    ultimoCalculoVinculado: false,
    autoProcesarActivo: true,
    hojasEnLectura: 0,

    // Grupos guardados y paginación
    gruposPorPaginaGuardado: GRUPOS_POR_PAGINA_POR_DEFECTO,
    gruposPorPaginaActivo: GRUPOS_POR_PAGINA_POR_DEFECTO,
    gruposGuardadosCache: [],
    paginaGruposActual: 0,
    gruposVistaCargadaPromise: null,
    vistaCompactaGuardada: false,
    vistaCompactaActiva: false,
    editoresListaAjustes: new Map(),
    editoresUnidadesAjustes: new Map(),

    // Vinculaciones hoja -> grupos
    vinculacionesHojasGrupos: new Map(),
    hojasPorArchivoCache: new Map(),
    promesasHojasPorArchivo: new Map(),
    vinculacionesCargadasPromise: null,
    persistenciaVinculacionesCola: Promise.resolve(),

    // Colores de filas
    coloresIngredientes: new Map(),
    coloresPendientesMigracion: new Map(),
    versionColoresCargada: 0,
    coloresCargadosPromise: null,
    coloresCargados: false,
    cargaColoresFallida: false,
    persistenciaColoresCola: Promise.resolve(),
    coloresFiltroActivos: new Set(),
    menuFiltroColor: null
};
