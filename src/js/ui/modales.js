import { estadoApp, crearAjustesPorDefecto, crearMapeoPorDefecto, crearMapeoGruposPorDefecto, GRUPOS_POR_PAGINA_POR_DEFECTO, GRUPOS_POR_PAGINA_MAX, GRUPOS_POR_PAGINA_OPCIONES } from '../core/estado.js';
import {
    abrirCarpetaDatos,
    abrirDialogo,
    asignarCodigos,
    autoAjustarProporciones,
    buscarActualizacion,
    calcularTotal,
    consolidarEntreArchivos,
    descargarActualizacion,
    descartarVinculacionesLegacy,
    eliminarArchivoReciente,
    eliminarGrupo,
    eliminarTodosLosGruposGuardados,
    escucharEvento,
    exportarExcelRust,
    guardarAjustesProcesamiento,
    guardarArchivosRecientes,
    guardarAutoProcesar,
    guardarColoresFilas,
    guardarDialogo,
    guardarGrupo,
    guardarGruposPorPagina,
    guardarMapeoGrupos,
    guardarMapeoInsumos,
    guardarRutaDiccionario,
    guardarVersionColoresFilas,
    guardarVinculaciones,
    guardarVistaCompacta,
    importarGruposExcel,
    instalarActualizacion,
    leerDiccionario,
    mensajeDialogo,
    obtenerAjustesProcesamiento,
    obtenerArchivosRecientes,
    obtenerAutoProcesar,
    obtenerColoresFilas,
    obtenerGruposGuardados,
    obtenerGruposPorPagina,
    obtenerHojasExcel,
    obtenerMapeoGrupos,
    obtenerMapeoInsumos,
    obtenerRutaDiccionario,
    obtenerVentanaActual,
    obtenerVersionColoresFilas,
    obtenerVinculaciones,
    obtenerVistaCompacta,
    preguntarDialogo,
    procesarHojasExcel,
    reiniciarAplicacion
} from '../core/tauriApi.js';
import {
    booleano,
    calcularSimilitud,
    claveConsolidada,
    claveNombreGrupo,
    claveNombreIngrediente,
    construirArchivosPorClave,
    debounce,
    enteroNoNegativo,
    escaparHtml,
    fechaCabeceraImpresion,
    fusionarSecciones,
    grupoTieneFactorCalculo,
    listaSinonimos,
    normalizarTextoSimilitud,
    normalizarUnidadMedida,
    opcionPermitida,
    seccionesDesdeImportacion,
    textoNumeroExportacion
} from '../utils/helpers.js';
import { mostrarToast } from '../utils/toast.js';
import {
    actualizarBotonEliminarSeleccionados,
    aplicarAutoProcesar,
    archivosSeleccionadosParaEliminar,
    cargarArchivosRecientes,
    eliminarArchivoDeLista,
    eliminarArchivosSeleccionados,
    escucharHojasProcesando,
    inicializarAutoProcesar,
    initPanelIzquierdo,
    limpiarDatosDeArchivosEliminados,
    obtenerHojasDeArchivo
} from '../ui/panelIzquierdo.js';
import {
    abrirMenuColores,
    abrirMenuContextual,
    abrirMenuFiltroColor,
    abrirResumenColores,
    actualizarAvisoFiltroVacio,
    actualizarDireccionAutoScroll,
    actualizarIndicadorFiltroColor,
    actualizarIndicadorHojasProcesadas,
    actualizarTotalTrasCambioCantidad,
    actualizarTotalesCalculados,
    agruparEntero,
    alternarColorFiltro,
    aplicarCantidadManual,
    aplicarColoresGuardados,
    aplicarRangoSeleccionFilas,
    aplicarTotalManual,
    asegurarColoresCargados,
    avisarSinColumnasExportacion,
    buscarContenedorDesplazable,
    calcularVinculados,
    cantidadDeFila,
    cantidadTotalDeFila,
    cerrarMenuContextual,
    cerrarMenuFiltroColor,
    cerrarResumenColores,
    cerrarResumenPorEscape,
    codigoDeFila,
    colorFilaExportacion,
    columnasExportacionActivas,
    construirCabeceraImpresion,
    construirHojaImpresion,
    contarFilasPorColor,
    crearCeldaCantidad,
    crearCeldaCantidadTotal,
    crearCeldaCodigo,
    crearInputCodigo,
    crearOpcionFiltroColor,
    crearSelectCodigo,
    datosFilaTabla,
    describirFiltroColor,
    detenerAutoScrollFilas,
    exportarExcel,
    exportarPdf,
    factorCalculoActual,
    factorConocido,
    filaBajoElPuntero,
    filasDelRangoSeleccion,
    filasParaAccionContextual,
    filasVisiblesTabla,
    flushColoresAlCerrar,
    formatearCantidad,
    formatearNumeroTabla,
    formatoNumerosActivo,
    incluirColoresExportacion,
    ingredientePorIdFila,
    inicializarSeleccionFilas,
    initTablaResultados,
    limpiarCodigosTabla,
    limpiarColoresHuerfanos,
    limpiarSeleccionFilas,
    migrarColoresLegacy,
    mostrarMensajeEnTabla,
    mostrarMenuContextual,
    moverArrastreFilas,
    nombreArchivoExportacion,
    nombreColor,
    obtenerFilasPorColor,
    parsearNumeroTabla,
    pasoAutoScrollFilas,
    persistirColoresFilas,
    persistirVersionColores,
    pintarControlCodigo,
    pintarFilaPorId,
    pintarFilasPorIds,
    pintarTablaConsolidada,
    pintarTablaConsolidadaConTotal,
    pintarTotalFila,
    pkColorFila,
    quitarColorFila,
    quitarColorFilas,
    quitarFiltroColor,
    reaplicarFiltroColor,
    reformatearCantidadesTabla,
    restaurarCantidadOriginal,
    restaurarTotalOriginal,
    seleccionarTodoElFiltroColor,
    sincronizarCheckboxesFiltro,
    sincronizarCodigoSeleccionado,
    terminarArrastreFilas,
    tituloExportacion,
    tituloInputCantidad,
    tituloInputTotal,
    valorTotalTexto
} from '../ui/tablaResultados.js';
import * as panelIzquierdo from '../ui/panelIzquierdo.js';
import * as tablaResultados from '../ui/tablaResultados.js';
import * as modalVinculacion from '../ui/modalVinculacion.js';
import * as modalAjustes from '../ui/modalAjustes.js';
import * as panelDerecho from '../ui/panelDerecho.js';
import * as importacionGrupos from '../ui/importacionGrupos.js';
const { delayAutoprocesadoMs, solicitarProcesamientoHojas, desmarcarHoja, solicitarProcesamientoPorSeleccion, programarRecalculoTabla, mostrarProcesando, ocultarProcesando, contarHojasSeleccionadas, actualizarIndicadorHojasSeleccionadas, actualizarProgresoHojasRust, iniciarArrastreFilas, aplicarVistaCompacta, inicializarVistaCompacta } = panelIzquierdo;
const { guardarColorFilas, guardarColorFila, cargarColoresFilas } = tablaResultados;
const { columnasExportacionSeleccionadas, normalizarAjustes, normalizarUnidadesMapeo, normalizarMapeoInsumos, normalizarMapeoGrupos, faltantesMapeoGrupos, faltantesMapeoInsumos, aplicarTema, cargarAjustesProcesamiento, cerrarAjustesProcesamiento, cerrarAjustesPorEscape, crearCampoAjuste, seccionAjustes, crearSelectAjuste, crearCheckboxAjuste, crearToggleAjuste, normalizarValorLista, crearBotonLista, crearEditorListaAjuste, crearTablaParesAjustes, crearEditorUnidadesAjuste, crearEditorSinonimosGrupo, valorListaDesdeModal, valorUnidadesDesdeModal, leerAjustesDesdeModal, leerMapeoDesdeModal, leerMapeoGruposDesdeModal, volcarAjustesEnModal, volcarMapeoEnModal, volcarMapeoGruposEnModal, crearPestanasAjustes, abrirCarpetaDatosDesdeModal, restablecerAjustesDesdeModal, guardarAjustesDesdeModal, abrirAjustesProcesamiento } = modalAjustes;
const { renderizarSecciones, calcularProporcionesAutomatico, normalizarGruposPorPagina, aplicarGruposPorPagina, inicializarGruposVista, cargarGruposGuardados, renderizarGruposGuardados, actualizarPaginacionGrupos, irPaginaGrupos, eliminarTodosLosGrupos, usarGrupoGuardado, preguntarConflictoGrupo } = panelDerecho;
const { claveHojaVinculacion, gruposDeHoja, hayVinculacionesHojas, asegurarGruposHoja, serializarVinculacionesHojas, normalizarVinculacionesHojas, migrarVinculacionesLegacy, cargarVinculaciones, persistirVinculaciones, alternarVinculacionHoja, desvincularHojaDeGrupo, quitarGrupoDeVinculaciones, depurarVinculacionesDeArchivo, multiplicadorSeccionesDeHoja, aplicarMultiplicadorHoja, actualizarPanelVinculaciones, cerrarModalVincular, cerrarVinculacionPorEscape, ejecutarProcesamientoHojas, ejecutarRecalculoTabla, aplicarTotalesVinculados, obtenerItemsVinculables, abrirModalVincular } = modalVinculacion;
const { importarGruposDesdeExcel } = importacionGrupos;

const CLASE_FILA_SELECCIONADA = 'fila-seleccionada';

const procesarHojasDebounced = debounce(
    (idSolicitud) => {
        if (!estadoApp.autoProcesarActivo) return;
        ejecutarProcesamientoHojas(idSolicitud, { silencioso: true });
    },
    () => delayAutoprocesadoMs()
);

const recalcularTablaDebounced = debounce(
    (idSolicitud) => ejecutarRecalculoTabla(idSolicitud),
    () => delayAutoprocesadoMs()
);

const desmarcarHojaDebounced = debounce(
    (idSolicitud) => {
        if (!estadoApp.autoProcesarActivo) return;
        ejecutarProcesamientoHojas(idSolicitud, { silencioso: true });
    },
    () => delayAutoprocesadoMs()
);

const quitarHojaDebounced = desmarcarHojaDebounced;

const quitarHoja = desmarcarHoja;

const AJUSTES_POR_DEFECTO = crearAjustesPorDefecto();

const MAPEO_POR_DEFECTO = crearMapeoPorDefecto();

const MAPEO_GRUPOS_POR_DEFECTO = crearMapeoGruposPorDefecto();

const TEMAS_AJUSTES = [
    { valor: 'claro', texto: 'Claro' },
    { valor: 'oscuro', texto: 'Oscuro' }
];

const FORMATOS_NUMEROS_AJUSTES = [
    { valor: 'punto', texto: 'Punto (1,234.56)' },
    { valor: 'coma', texto: 'Coma (1.234,56)' },
    { valor: 'sin-decimales', texto: 'Sin decimales (1,235)' }
];

const INGREDIENTES_NO_ENCONTRADOS_AJUSTES = [
    { valor: 'omitir', texto: 'Omitir' },
    { valor: 'blanco', texto: 'Dejar en blanco' },
    { valor: 'similitud', texto: 'Buscar similitud' }
];

const COLUMNAS_AJUSTES_EXPORTACION = [
    { id: 'ingrediente', etiqueta: 'Ingrediente' },
    { id: 'codigo', etiqueta: 'Código' },
    { id: 'unidad', etiqueta: 'Unidad' },
    { id: 'cantidad', etiqueta: 'Cantidad' },
    { id: 'total', etiqueta: 'Total' },
    { id: 'comentarios', etiqueta: 'Comentarios' }
];

const COLORES_INGREDIENTE = [
    { id: 'rojo', valor: '#f8d7da' },
    { id: 'naranja', valor: '#ffe8cc' },
    { id: 'amarillo', valor: '#fff3bf' },
    { id: 'verde', valor: '#d3f9d8' },
    { id: 'turquesa', valor: '#c5f6fa' },
    { id: 'azul', valor: '#d0ebff' },
    { id: 'violeta', valor: '#e5dbff' },
    { id: 'rosa', valor: '#f3d9fa' }
];

const COLORES_POR_ID = new Map(COLORES_INGREDIENTE.map(c => [c.id, c.valor]));

const SCHEMA_VERSION_COLORES = 2;

const SEPARADOR_PK_COLOR = '::';

const FILTRO_SIN_COLOR = '__sin_color__';

const COLUMNAS_EXPORTACION = [
    'Ingrediente',
    'Código',
    'Unidad',
    'Cantidad',
    'Cantidad Total',
    'Comentarios'
];

const COLUMNAS_NUMERICAS_EXPORTACION = [3, 4];

const CODIGO_MANUAL = '__MANUAL__';


// Módulo de modales y lógica restante extraída de main.js.

export function initModales() {
    const btnAddSection = document.getElementById('btnAddSection');
    const sectionList = document.getElementById('sectionList');
    const btnSaveGroup = document.getElementById('btnSaveGroup');
    const btnNewGroup = document.getElementById('btnNewGroup');
    const btnImportarGruposExcel = document.getElementById('btnImportarGruposExcel');
    const btnAdjust = document.getElementById('btnAdjust');
    const btnAddExcel = document.getElementById('btnAddExcel');
    const btnEliminarSeleccionados = document.getElementById('btnEliminarSeleccionados');
    const btnAddDiccionario = document.getElementById('btnAddDiccionario');
    const dictionaryList = document.getElementById('dictionaryList');
    const btnProcesarSeleccionadas = document.getElementById('btnProcesarSeleccionadas');
    const btnLimpiarSeleccion = document.getElementById('btnLimpiarSeleccion');
    const btnCalcularTotal = document.getElementById('btnCalcularTotal');
    const btnCalcularVinculados = document.getElementById('btnCalcularVinculados');
    const btnResumenColores = document.getElementById('btnResumenColores');
    const btnVincular = document.getElementById('btnVincular');
    const inputTituloConsolidado = document.getElementById('tituloConsolidado');

    // Carga inicial de los colores persistidos (no bloquea el arranque)
    estadoApp.coloresCargadosPromise = cargarColoresFilas();

    // Carga inicial de las vinculaciones hoja-grupo (no bloquea el arranque)
    estadoApp.vinculacionesCargadasPromise = cargarVinculaciones();

    // Carga inicial de los ajustes de procesamiento (no bloquea el arranque)
    estadoApp.ajustesCargadosPromise = cargarAjustesProcesamiento();

    // Resumen visual de colores aplicados (solo lectura)
    if (btnResumenColores) {
        btnResumenColores.addEventListener('click', abrirResumenColores);
    }

    // Filtro por color de la tabla (reemplaza al antiguo botón "Auto-color")
    const btnFiltrarColor = document.getElementById('btnFiltrarColor');
    if (btnFiltrarColor) {
        btnFiltrarColor.addEventListener('click', abrirMenuFiltroColor);
    }

    // Cierre del menú de filtro: clic fuera, Escape, scroll, resize o blur
    document.addEventListener('click', (evento) => {
        if (!estadoApp.menuFiltroColor) return;
        if (evento.target.closest && evento.target.closest('#colorFilterMenu, #btnFiltrarColor')) return;
        window.cerrarMenuFiltroColor();
    });
    document.addEventListener('keydown', (evento) => {
        if (evento.key === 'Escape' && estadoApp.menuFiltroColor) window.cerrarMenuFiltroColor();
    });
    document.addEventListener('scroll', () => {
        if (estadoApp.menuFiltroColor) window.cerrarMenuFiltroColor();
    }, true);
    window.addEventListener('resize', cerrarMenuFiltroColor);
    window.addEventListener('blur', cerrarMenuFiltroColor);

    // Vinculación de hojas Excel con los grupos guardados
    if (btnVincular) {
        btnVincular.addEventListener('click', () => abrirModalVincular());
    }

    // Ajustes de procesamiento (delay y sinónimos de columnas)
    const btnAjustesProcesamiento = document.getElementById('btnAjustesProcesamiento');
    if (btnAjustesProcesamiento) {
        btnAjustesProcesamiento.addEventListener('click', abrirAjustesProcesamiento);
    }

    // Exportación: Excel (.xlsx) y PDF (respetan el filtro de color activo)
    const btnExportExcel = document.getElementById('btnExportExcel');
    const btnExportPdf = document.getElementById('btnExportPdf');

    if (btnExportExcel) {
        btnExportExcel.addEventListener('click', exportarExcel);
    }
    if (btnExportPdf) {
        btnExportPdf.addEventListener('click', exportarPdf);
    }

    // Cierre de la ventana: volcado de colores y cierre forzado.
    //
    // `onCloseRequested` de Tauri impide el cierre nativo (lo intercepta el
    // JS), así que somos nosotros quienes debemos cerrar. Se usa `destroy()`
    // y NO `close()`: `close()` vuelve a emitir `closeRequested` y, como
    // `core:window:default` no incluye `allow-destroy`, el cierre se quedaba
    // esperando para siempre (ventana abierta y proceso colgado).
    try {
        const ventanaActual = obtenerVentanaActual();
        let cerrando = false;

        ventanaActual.onCloseRequested(async (evento) => {
            // Doble clic en la X u otro evento mientras se guarda: se bloquea
            // el cierre nativo para no cortar el guardado a medias.
            if (cerrando) {
                evento.preventDefault();
                return;
            }

            cerrando = true;
            evento.preventDefault();

            try {
                // Si el store no responde, no se retiene al usuario más de 1.5 s.
                // `flushColoresAlCerrar` ya captura sus propios errores.
                await Promise.race([
                    window.flushColoresAlCerrar(),
                    new Promise(resolve => setTimeout(resolve, 1500))
                ]);
            } catch (error) {
                console.error('Error al guardar los colores antes de cerrar:', error);
            } finally {
                // `destroy()` no vuelve a emitir `closeRequested`: evita el
                // bucle y cierra aunque el guardado haya fallado.
                try {
                    await ventanaActual.destroy();
                } catch (error) {
                    // Si falla (p. ej. falta el permiso en una build vieja),
                    // se libera la bandera para que otra pulsación de X lo
                    // reintente, en vez de dejar la ventana muerta.
                    cerrando = false;
                    console.error(
                        'No se pudo cerrar la ventana (revisa el permiso core:window:allow-destroy):',
                        error
                    );
                }
            }
        }).then(() => {
            console.log('[colores] onCloseRequested enganchado correctamente.');
        }).catch((error) => {
            console.error('No se pudo enganchar onCloseRequested:', error);
        });
    } catch (error) {
        console.warn('[colores] No se pudo obtener la ventana de Tauri; sin flush al cerrar.', error);
    }

    if (inputTituloConsolidado) {
        inputTituloConsolidado.value = estadoApp.tituloConsolidado;

        inputTituloConsolidado.addEventListener('input', () => {
            estadoApp.tituloConsolidado = inputTituloConsolidado.value;
        });

        inputTituloConsolidado.addEventListener('blur', () => {
            if (inputTituloConsolidado.value.trim() === '') {
                estadoApp.tituloConsolidado = 'Consolidado de ingredientes';
                inputTituloConsolidado.value = estadoApp.tituloConsolidado;
            } else {
                estadoApp.tituloConsolidado = inputTituloConsolidado.value;
            }
        });
    }

    // Click derecho sobre una fila de ingredientes: menú de colores
    const tablaConsolidadaBody = document.getElementById('tablaConsolidadaBody');
    if (tablaConsolidadaBody) {
        tablaConsolidadaBody.addEventListener('contextmenu', (evento) => {
            const fila = evento.target.closest('tr');
            if (!fila || !fila.querySelector('strong')) return; // filas de estado sin ingrediente

            const idFila = fila.dataset.idFila;
            if (!idFila) return;

            // Sobre el input de cantidad se conserva el menú nativo del
            // navegador (copiar/pegar), útil para pegar valores de Excel.
            if (evento.target.closest('.input-cantidad')) return;

            evento.preventDefault();
            evento.stopPropagation();

            // El menú de colores actúa sobre el bloque seleccionado. Si la
            // fila pulsada no estaba seleccionada, la selección se reemplaza
            // por esa sola fila.
            const idsColor = window.filasParaAccionContextual(fila);
            window.abrirMenuColores(evento.clientX, evento.clientY, idFila, fila, idsColor);
        });

        // Edición manual de la cantidad. Se usa delegación para que sobreviva
        // a los repintados de la tabla (innerHTML = '').
        tablaConsolidadaBody.addEventListener('input', (evento) => {
            const inputCantidad = evento.target.closest('.input-cantidad');
            if (inputCantidad) window.aplicarCantidadManual(inputCantidad);

            const inputTotal = evento.target.closest('.input-cantidad-total');
            if (inputTotal) window.aplicarTotalManual(inputTotal);

            // Comentarios, cantidades y totales disparan el recálculo
            // automático con el delay configurado en el Store.
            if (evento.target.closest(
                '.input-cantidad, .input-cantidad-total, .input-comentario'
            )) {
                programarRecalculoTabla();
            }
        });

        tablaConsolidadaBody.addEventListener('change', (evento) => {
            const inputCantidad = evento.target.closest('.input-cantidad');
            if (inputCantidad) window.aplicarCantidadManual(inputCantidad, { confirmar: true });

            const inputTotal = evento.target.closest('.input-cantidad-total');
            if (inputTotal) window.aplicarTotalManual(inputTotal, { confirmar: true });
        });
    }

    if (btnCalcularTotal) {
        btnCalcularTotal.addEventListener('click', async () => {
            if (estadoApp.ingredientesConsolidados.length === 0) {
                mostrarToast('Primero procesa algunas hojas para obtener ingredientes.', 'info');
                return;
            }

            if (estadoApp.seccionesActuales.length === 0) {
                mostrarToast('Agrega al menos una sección antes de calcular el total.', 'info');
                return;
            }

            try {
                // `calcular_total` no vuelve a leer el Excel: recibe la lista de
                // estado y solo escala `cantidad` para obtener `cantidad_total`.
                // Las filas con modificadoManualmente ya llevan su cantidad base
                // fijada por el usuario, así que no se sobrescriben.
                const conTotales = await calcularTotal({
                    ingredientes: estadoApp.ingredientesConsolidados,
                    secciones: estadoApp.seccionesActuales
                });

                window.pintarTablaConsolidadaConTotal(conTotales);
                estadoApp.ultimoCalculoVinculado = false;
            } catch (error) {
                console.error('Error al calcular total:', error);
                mostrarToast('Error al calcular total: ' + error, 'error');
            }
        });
    }

    if (btnCalcularVinculados) {
        btnCalcularVinculados.addEventListener('click', calcularVinculados);
    }

    // --- Panel derecho: grupos y secciones ---
    // Estos listeners se perdieron al extraer el módulo; se restauran con el
    // mismo comportamiento que tenían en main.js.
    if (btnAdjust && sectionList) {
        btnAdjust.addEventListener('click', async () => {
            try {
                const seccionesAjustadas = await autoAjustarProporciones({
                    secciones: estadoApp.seccionesActuales
                });
                renderizarSecciones(seccionesAjustadas, sectionList);
            } catch (error) {
                console.error('Error al auto ajustar:', error);
                mostrarToast('Error al calcular las proporciones: ' + error, 'error');
            }
        });
    }

    if (btnNewGroup) {
        btnNewGroup.addEventListener('click', () => {
            const inputTitulo = document.getElementById('groupTitle');
            if (inputTitulo) inputTitulo.value = 'Nuevo Grupo';
            estadoApp.seccionesActuales = [];
            if (sectionList) renderizarSecciones([], sectionList);
            document.activeElement.blur();
        });
    }

    // --- Agregar sección: 100% en frontend ---
    if (btnAddSection && sectionList) {
        btnAddSection.addEventListener('click', async () => {
            // Calcular siguiente id disponible (evita colisiones tras eliminar)
            const nextId = estadoApp.seccionesActuales.length > 0
                ? Math.max(...estadoApp.seccionesActuales.map(s => s.id)) + 1
                : 1;

            estadoApp.seccionesActuales.push({
                id: nextId,
                nombre: 'Nueva Sección',
                alumnos: 0,
                proporcion: 0.0
            });

            renderizarSecciones(estadoApp.seccionesActuales, sectionList);

            // Si el ajuste está activo, la sección nueva recibe su proporción.
            await calcularProporcionesAutomatico();
        });
    }

    if (btnSaveGroup) {
        btnSaveGroup.addEventListener('click', async (event) => {
            event.preventDefault();

            const inputNombre = document.getElementById('groupTitle');
            const nombreGrupo = inputNombre.value.trim();

            if (!nombreGrupo) {
                mostrarToast('El nombre del grupo no puede estar vacío.', 'error');
                return;
            }

            if (nombreGrupo.toLowerCase() === 'nuevo grupo' || nombreGrupo.toLowerCase() === 'nombre de grupo') {
                mostrarToast('Por favor, cambia el nombre por defecto antes de guardar.', 'info');
                return;
            }

            try {
                await guardarGrupo({
                    nombreGrupo: nombreGrupo,
                    secciones: estadoApp.seccionesActuales
                });
                mostrarToast('Grupo guardado exitosamente.', 'exito');
                await cargarGruposGuardados();
            } catch (error) {
                mostrarToast('Error al guardar el grupo: ' + error, 'error');
            }
        });
    }

    // --- Importar grupos desde un Excel (codigo / Asignatura / secciones / alumnos) ---
    if (btnImportarGruposExcel) {
        btnImportarGruposExcel.addEventListener('click', importarGruposDesdeExcel);
    }

    const btnEliminarTodosGrupos = document.getElementById('btnEliminarTodosGrupos');
    if (btnEliminarTodosGrupos) {
        btnEliminarTodosGrupos.addEventListener('click', eliminarTodosLosGrupos);
    }

    window.initPanelIzquierdo();
    window.initTablaResultados();

    // El control de Vista compacta vive ahora en Ajustes → General. Aquí solo
    // se carga el valor persistido al arrancar; el modal espera esta promesa
    // para mostrar el estado real en su checkbox.
    estadoApp.vistaCompactaCargadaPromise = inicializarVistaCompacta();

    // La lista de grupos necesita el tamaño de página persistido antes de
    // pintarse, así que se carga después de leer esa configuración.
    estadoApp.gruposVistaCargadaPromise = inicializarGruposVista().then(() => cargarGruposGuardados());

    const btnGruposAnterior = document.getElementById('btnGruposAnterior');
    if (btnGruposAnterior) {
        btnGruposAnterior.addEventListener('click', () => irPaginaGrupos(-1));
    }

    const btnGruposSiguiente = document.getElementById('btnGruposSiguiente');
    if (btnGruposSiguiente) {
        btnGruposSiguiente.addEventListener('click', () => irPaginaGrupos(1));
    }

}

Object.assign(window, {
    initModales
});

Object.assign(window, { CLASE_FILA_SELECCIONADA, procesarHojasDebounced, recalcularTablaDebounced, desmarcarHojaDebounced, quitarHojaDebounced, quitarHoja, AJUSTES_POR_DEFECTO, MAPEO_POR_DEFECTO, MAPEO_GRUPOS_POR_DEFECTO, TEMAS_AJUSTES, FORMATOS_NUMEROS_AJUSTES, INGREDIENTES_NO_ENCONTRADOS_AJUSTES, COLUMNAS_AJUSTES_EXPORTACION, COLORES_INGREDIENTE, COLORES_POR_ID, SCHEMA_VERSION_COLORES, SEPARADOR_PK_COLOR, FILTRO_SIN_COLOR, COLUMNAS_EXPORTACION, COLUMNAS_NUMERICAS_EXPORTACION, CODIGO_MANUAL });
