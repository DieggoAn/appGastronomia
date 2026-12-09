import { estadoApp } from '../core/estado.js';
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

// Funciones del panel izquierdo extraídas de main.js.
// Las llamadas a funciones que siguen viviendo en main.js se resuelven vía
// `window.*` (expuestas por main.js al arrancar).

    // Muestra en el panel izquierdo el diccionario cargado (reemplaza el anterior)
    function pintarDiccionarioCargado(ruta, totalArticulos) {
        const dictionaryList = document.getElementById('dictionaryList');
    if (!dictionaryList) return;

        dictionaryList.innerHTML = '';

        const archivo = ruta.split(/[\\/]/).pop();

        const li = document.createElement('li');
        li.className = 'dictionary-item';

        const icono = document.createElement('span');
        icono.className = 'dictionary-item-icon';
        icono.innerHTML = '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>';

        const nombre = document.createElement('span');
        nombre.className = 'dictionary-item-name';
        nombre.textContent = archivo;
        nombre.title = `${ruta}\n${totalArticulos} artículos`;

        const eliminar = document.createElement('button');
        eliminar.type = 'button';
        eliminar.className = 'dictionary-delete';
        eliminar.title = 'Quitar diccionario';
        eliminar.setAttribute('aria-label', 'Quitar diccionario');
        eliminar.innerHTML = '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';
        eliminar.addEventListener('click', () => {
            estadoApp.diccionarioMaestro = [];
            pintarDiccionarioVacio();
            window.limpiarCodigosTabla();

            // Olvidar la ruta persistida para no restaurarla al reiniciar
            guardarRutaDiccionario({ ruta: '' }).catch((error) => {
                console.warn('No se pudo borrar la ruta del diccionario:', error);
            });
        });

        li.appendChild(icono);
        li.appendChild(nombre);
        li.appendChild(eliminar);
        dictionaryList.appendChild(li);
    }

    function pintarDiccionarioVacio() {
        const dictionaryList = document.getElementById('dictionaryList');
    if (!dictionaryList) return;
        dictionaryList.innerHTML = '<li class="dictionary-empty">No hay diccionarios cargados</li>';
    }


function aplicarAutoProcesar(activo, { persistir = false } = {}) {
    estadoApp.autoProcesarActivo = Boolean(activo);

    const grupo = document.getElementById('grupoProcesar');
    const chk = document.getElementById('chkAutoProcesar');
    const btn = document.getElementById('btnProcesarSeleccionadas');

    if (chk) chk.checked = estadoApp.autoProcesarActivo;
    if (grupo) grupo.classList.toggle('auto-activo', estadoApp.autoProcesarActivo);

    if (btn) {
        btn.disabled = estadoApp.autoProcesarActivo;
        btn.setAttribute('aria-disabled', String(estadoApp.autoProcesarActivo));
        btn.title = estadoApp.autoProcesarActivo
            ? 'Auto-procesar activo: las hojas se procesan automáticamente'
            : 'Procesar hojas seleccionadas';
    }

    if (!estadoApp.autoProcesarActivo) {
        // Al apagarlo, se descartan los debounces pendientes y se invalidan
        // las tareas en curso para que no rendericen resultados viejos.
        estadoApp.idSeleccionHojas++;
        estadoApp.idRecalculoTabla++;
        window.procesarHojasDebounced.cancelar();
        window.desmarcarHojaDebounced.cancelar();
        window.recalcularTablaDebounced.cancelar();
    }

    if (persistir) {
        guardarAutoProcesar({ activo: estadoApp.autoProcesarActivo }).catch(error => {
            console.error('No se pudo guardar el estado de auto-procesar:', error);
        });
    }
}
async function inicializarAutoProcesar() {
    try {
        const activo = await obtenerAutoProcesar();
        aplicarAutoProcesar(activo);
    } catch (error) {
        console.error('No se pudo leer el estado de auto-procesar:', error);
        aplicarAutoProcesar(true);
    }
}
function escucharHojasProcesando() {
    // Sin Tauri (p. ej. vite preview) el listener falla y solo se pierde el
    // spinner de avance; el resto de la app sigue funcionando.
    escucharEvento('hojas-procesando', (evento) => {
        window.actualizarProgresoHojasRust(evento.payload);
    }).catch(error => {
        console.warn('No se pudo escuchar el progreso de hojas:', error);
    });
}
async function cargarArchivosRecientes() {
    const fileList = document.getElementById('fileList');
    if (!fileList) return;

    // La lista se repinta entera al agregar o quitar archivos, y el estado de
    // selección vive en las propias casillas. Antes de vaciarla se recuerda qué
    // archivos estaban marcados (y qué hojas) para volver a marcarlos después.
    const seleccionPrevia = new Map();

    fileList.querySelectorAll('.excel-file-details').forEach(detalle => {
        const ruta = detalle.dataset.ruta;
        const chkFile = detalle.querySelector('.chk-file');
        if (!ruta || !chkFile) return;

        const hojasMarcadas = Array.from(detalle.querySelectorAll('.chk-sheet'))
            .filter(chk => chk.checked)
            .map(chk => chk.dataset.hoja);

        if (chkFile.checked || chkFile.indeterminate || hojasMarcadas.length > 0) {
            seleccionPrevia.set(ruta, {
                marcado: chkFile.checked,
                indeterminado: chkFile.indeterminate,
                hojas: hojasMarcadas
            });
        }
    });

    try {
        const archivos = await obtenerArchivosRecientes();
        fileList.innerHTML = '';

        // Lecturas de hojas lanzadas para restaurar selecciones. Se esperan
        // antes de recalcular el badge: así no parpadea a 0 al agregar un
        // archivo mientras las casillas de hojas todavía se están recreando.
        const cargasSeleccion = [];

        archivos.forEach(archivo => {
            const detalles = document.createElement('details');
            detalles.className = 'excel-file-details';

            // Se muestra el nombre sin la extensión del archivo
            const nombreArchivo = archivo.ruta.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');

            detalles.innerHTML = `
                <summary class="excel-file-summary">
                    <input type="checkbox" class="chk-file" title="Seleccionar todas las hojas">
                    <svg class="icon xlsx" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                        <polyline points="14 2 14 8 20 8"/>
                        <line x1="8" y1="13" x2="16" y2="13"/>
                        <line x1="8" y1="17" x2="16" y2="17"/>
                    </svg>
                    <span class="file-name">${nombreArchivo}</span>
                    <svg class="icon chevron" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M6 9l6 6 6-6"/>
                    </svg>
                </summary>
                <ul class="sheets-list">
                    <li class="loading-text">Cargando hojas...</li>
                </ul>
            `;

            detalles.dataset.ruta = archivo.ruta;

            // Nombre completo en el tooltip: en vista compacta el texto se
            // trunca con "…" y en la normal puede quedar partido en varias
            // líneas. Se asigna como propiedad (no interpolado en el HTML)
            // para que un nombre con comillas o "<" no rompa el marcado.
            const nombreElemento = detalles.querySelector('.file-name');
            if (nombreElemento) nombreElemento.title = nombreArchivo;

            // Menú de contexto (click derecho) del archivo. Ya no hay vínculo a
            // nivel de archivo: las acciones de grupo viven en cada hoja.
            detalles.addEventListener('contextmenu', (evento) => {
                evento.preventDefault();
                evento.stopPropagation();

                window.abrirMenuContextual(evento.clientX, evento.clientY, [
                    {
                        label: 'Vincular hojas…',
                        icon: '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
                        onClick: () => window.abrirModalVincular({
                            ruta: archivo.ruta,
                            soloRuta: true
                        })
                    },
                    {
                        label: 'Eliminar',
                        danger: true,
                        onClick: () => eliminarArchivoDeLista(detalles)
                    }
                ], detalles);
            });

            const chkFile = detalles.querySelector('.chk-file');
            const listaHojas = detalles.querySelector('.sheets-list');
            let hojasCargadas = false;
            let promesaCarga = null;

            // Restaura la selección que tenía este archivo antes del repintado.
            // Se asigna la propiedad directamente y no se dispara `change`, así
            // agregar un archivo no vuelve a procesar lo que ya estaba marcado.
            const seleccionArchivo = seleccionPrevia.get(archivo.ruta);
            if (seleccionArchivo) {
                chkFile.checked = seleccionArchivo.marcado;
                chkFile.indeterminate = seleccionArchivo.indeterminado;

                // El repintado borra las casillas de hojas. Si el archivo tenía
                // hojas marcadas se leen en segundo plano (sin abrir el
                // acordeón) para que el badge del panel no baje a 0 y la
                // selección siga siendo válida al procesar.
                if (seleccionArchivo.hojas.length > 0) {
                    cargasSeleccion.push(cargarHojas());
                }
            }

            async function cargarHojas() {
                if (hojasCargadas) return;
                if (promesaCarga) return promesaCarga;

                promesaCarga = (async () => {
                    try {
                        const hojas = await obtenerHojasDeArchivo(archivo.ruta);
                        listaHojas.innerHTML = '';

                        // Hojas renombradas/eliminadas en el Excel no deben
                        // conservar vinculaciones huérfanas.
                        window.depurarVinculacionesDeArchivo(archivo.ruta, hojas);

                        hojas.forEach(nombreHoja => {
                            const liHoja = document.createElement('li');
                            liHoja.className = 'sheet-item';

                            liHoja.innerHTML = `
                                <label class="sheet-item-label">
                                    <span class="sheet-sections-count"></span>
                                    <input type="checkbox" class="chk-sheet">
                                    <span class="sheet-name"></span>
                                </label>
                            `;

                            // textContent: los nombres de hoja vienen del Excel
                            // y no deben interpretarse como HTML.
                            const chkSheet = liHoja.querySelector('.chk-sheet');
                            chkSheet.dataset.hoja = nombreHoja;
                            liHoja.querySelector('.sheet-name').textContent = nombreHoja;

                            // Multiplicador de ESTA hoja: suma las secciones de
                            // sus grupos vinculados. Se actualiza en sitio cuando
                            // cambian las vinculaciones; el nombre del grupo no
                            // se muestra en esta lista.
                            window.aplicarMultiplicadorHoja(
                                liHoja.querySelector('.sheet-sections-count'),
                                window.multiplicadorSeccionesDeHoja(archivo.ruta, nombreHoja)
                            );

                            // Menú contextual de la hoja: vincular/desvincular
                            // actúa solo sobre esta hoja, nunca sobre el archivo.
                            liHoja.addEventListener('contextmenu', (evento) => {
                                evento.preventDefault();
                                evento.stopPropagation();

                                const gruposHoja = Array.from(
                                    window.gruposDeHoja(archivo.ruta, nombreHoja)
                                ).sort((a, b) => a.localeCompare(b, 'es'));

                                window.abrirMenuContextual(evento.clientX, evento.clientY, [
                                    {
                                        label: 'Vincular a grupo…',
                                        onClick: () => window.abrirModalVincular({
                                            ruta: archivo.ruta,
                                            hoja: nombreHoja
                                        })
                                    },
                                    {
                                        label: 'Desvincular grupo',
                                        disabled: gruposHoja.length === 0,
                                        title: gruposHoja.length === 0
                                            ? 'Esta hoja no tiene grupos vinculados'
                                            : 'Quitar la vinculación de esta hoja con uno de sus grupos',
                                        submenu: gruposHoja.map(nombreGrupo => ({
                                            label: nombreGrupo,
                                            onClick: () => window.desvincularHojaDeGrupo(
                                                archivo.ruta,
                                                nombreHoja,
                                                nombreGrupo
                                            )
                                        }))
                                    }
                                ], liHoja);
                            });

                            chkSheet.addEventListener('change', () => {
                                const todasLasHojas = Array.from(detalles.querySelectorAll('.chk-sheet'));
                                const todasMarcadas = todasLasHojas.every(chk => chk.checked);
                                const algunaMarcada = todasLasHojas.some(chk => chk.checked);

                                chkFile.checked = todasMarcadas;
                                chkFile.indeterminate = algunaMarcada && !todasMarcadas;

                                // El badge del panel se actualiza con cada
                                // casilla, sin esperar al procesamiento.
                                window.actualizarIndicadorHojasSeleccionadas();

                                // Si se desmarca, se utiliza la función debounced de desmarcado;
                                // si se marca, se mantiene la lógica de añadir hojas.
                                if (!chkSheet.checked) {
                                    window.desmarcarHoja();
                                } else {
                                    window.solicitarProcesamientoPorSeleccion();
                                }
                            });

                            // Ya NO hay listener de clic en .sheet-name.
                            // El procesamiento lo dispara el botón #btnProcesarSeleccionadas.

                            listaHojas.appendChild(liHoja);
                        });

                        // Si el archivo ya tenía hojas marcadas antes del
                        // repintado, se vuelven a marcar al terminar de leerlas.
                        // Se respeta lo que el usuario haya hecho mientras tanto:
                        // si ya desmarcó el archivo, no se recuperan sus hojas.
                        if (
                            seleccionArchivo
                            && (chkFile.checked || chkFile.indeterminate)
                            && seleccionArchivo.hojas.length > 0
                        ) {
                            const marcadas = new Set(seleccionArchivo.hojas);
                            listaHojas.querySelectorAll('.chk-sheet').forEach(chk => {
                                if (marcadas.has(chk.dataset.hoja)) chk.checked = true;
                            });
                        }

                        // Las hojas restauradas también cuentan para el badge.
                        window.actualizarIndicadorHojasSeleccionadas();

                        hojasCargadas = true;
                    } catch (error) {
                        listaHojas.innerHTML = `<li class="error-text">Error al leer el archivo</li>`;
                    } finally {
                        promesaCarga = null;
                    }
                })();

                return promesaCarga;
            }

            chkFile.addEventListener('change', async (e) => {
                const isChecked = e.target.checked;

                // Al DESMARCAR un archivo que nunca se abrió no hace falta leer
                // el Excel para desmarcar hojas que ni siquiera existen en el
                // DOM: esa lectura era la que bloqueaba ~1 s por archivo.
                // Solo al marcar se necesitan las hojas para poder tildarlas.
                if (!hojasCargadas && !isChecked) {
                    chkFile.indeterminate = false;
                    window.desmarcarHoja();
                    window.actualizarIndicadorHojasSeleccionadas();
                    return;
                }

                // Si el acordeón nunca se abrió, las hojas aún no existen:
                // cargarlas antes de tildarlas.
                if (!hojasCargadas) {
                    await cargarHojas();
                }

                const chkHojas = detalles.querySelectorAll('.chk-sheet');
                chkHojas.forEach(chk => {
                    chk.checked = isChecked;
                });

                chkFile.indeterminate = false;

                window.actualizarIndicadorHojasSeleccionadas();

                // Al desmarcar el lote completo se usa window.desmarcarHoja(debounced);
                // al marcarlo se mantiene la selección habitual.
                if (!isChecked) {
                    window.desmarcarHoja();
                } else {
                    window.solicitarProcesamientoPorSeleccion();
                }
            });

            detalles.addEventListener('toggle', async () => {
                if (detalles.open && !hojasCargadas) {
                    await cargarHojas();
                }
            });

            fileList.appendChild(detalles);
        });

        // Espera a que se recreen las casillas de hojas seleccionadas antes
        // de fijar el conteo definitivo del panel.
        await Promise.allSettled(cargasSeleccion);

        // Refresca el multiplicador por hoja al repintar la lista.
        window.actualizarPanelVinculaciones();
        actualizarBotonEliminarSeleccionados();
        window.actualizarIndicadorHojasSeleccionadas();
    } catch (error) {
        console.error("Error al cargar archivos recientes:", error);
    }
}
async function obtenerHojasDeArchivo(ruta, { refrescar = false } = {}) {
    if (!ruta) return [];

    if (!refrescar && estadoApp.hojasPorArchivoCache.has(ruta)) {
        return estadoApp.hojasPorArchivoCache.get(ruta);
    }

    if (estadoApp.promesasHojasPorArchivo.has(ruta)) {
        return estadoApp.promesasHojasPorArchivo.get(ruta);
    }

    const promesa = (async () => {
        try {
            const hojas = await obtenerHojasExcel({ ruta });
            const lista = Array.isArray(hojas)
                ? hojas.filter(nombre => typeof nombre === 'string' && nombre.trim() !== '')
                : [];
            estadoApp.hojasPorArchivoCache.set(ruta, lista);
            return lista;
        } finally {
            estadoApp.promesasHojasPorArchivo.delete(ruta);
        }
    })();

    estadoApp.promesasHojasPorArchivo.set(ruta, promesa);
    return promesa;
}
function archivosSeleccionadosParaEliminar() {
    return Array.from(
        document.querySelectorAll('#fileList .excel-file-details')
    ).filter(detalle => detalle.querySelector('.chk-file')?.checked);
}
function actualizarBotonEliminarSeleccionados() {
    const boton = document.getElementById('btnEliminarSeleccionados');
    if (!boton) return;

    const cantidad = archivosSeleccionadosParaEliminar().length;
    boton.disabled = cantidad === 0;
    boton.title = cantidad === 0
        ? 'Marca la casilla de uno o más archivos para poder eliminarlos'
        : `Elimina de la lista ${cantidad === 1 ? 'el archivo marcado' : `los ${cantidad} archivos marcados`}`;
}
function limpiarDatosDeArchivosEliminados(rutas) {
    const eliminadas = new Set(rutas);
    if (eliminadas.size === 0) return;

    let vinculacionesCambiadas = false;
    eliminadas.forEach(ruta => {
        if (estadoApp.vinculacionesHojasGrupos.delete(ruta)) vinculacionesCambiadas = true;
    });
    if (vinculacionesCambiadas) window.persistirVinculaciones();

    // Sin los datos crudos de la última consolidación no se puede saber qué
    // ingredientes venían de cada archivo; se dejan los colores intactos.
    if (!estadoApp.coloresCargados || !Array.isArray(estadoApp.ingredientesPorArchivo)) return;

    const nombresRestantes = new Set();
    const nombresEliminados = new Set();

    estadoApp.ingredientesPorArchivo.forEach(({ ruta, datos }) => {
        if (!Array.isArray(datos)) return;
        const destino = eliminadas.has(ruta) ? nombresEliminados : nombresRestantes;

        datos.forEach(ing => {
            const nombre = claveNombreIngrediente(ing);
            if (nombre) destino.add(nombre);
        });
    });

    if (nombresEliminados.size === 0) return;

    let coloresEliminados = 0;
    nombresEliminados.forEach(nombre => {
        // El ingrediente sigue existiendo en otro archivo: su color se conserva.
        if (nombresRestantes.has(nombre)) return;

        estadoApp.coloresIngredientes.forEach((_, clave) => {
            const corte = clave.lastIndexOf(window.SEPARADOR_PK_COLOR);
            const nombreClave = corte >= 0 ? clave.slice(0, corte) : clave;

            if (nombreClave === nombre) {
                estadoApp.coloresIngredientes.delete(clave);
                coloresEliminados++;
            }
        });
    });

    if (coloresEliminados > 0) {
        console.log(`[colores] Colores huérfanos eliminados: ${coloresEliminados}`);
        window.persistirColoresFilas();
    }
}
async function eliminarArchivosSeleccionados() {
    const detalles = archivosSeleccionadosParaEliminar();
    if (detalles.length === 0) return;

    const cantidad = detalles.length;
    const mensaje = cantidad === 1
        ? '¿Estás seguro de que deseas eliminar el archivo seleccionado de la lista?\n\n'
            + 'Esta acción no se puede deshacer. El archivo original no se borra del disco.'
        : `¿Estás seguro de que deseas eliminar los ${cantidad} archivos seleccionados de la lista?\n\n`
            + 'Esta acción no se puede deshacer. Los archivos originales no se borran del disco.';

    const confirmar = await preguntarDialogo(mensaje, {
        title: 'Eliminar archivos seleccionados',
        kind: 'warning',
        okLabel: 'Eliminar',
        cancelLabel: 'Cancelar'
    });

    if (!confirmar) return;

    const boton = document.getElementById('btnEliminarSeleccionados');
    if (boton) boton.disabled = true;

    const rutasEliminadas = [];
    const errores = [];

    for (const detalle of detalles) {
        const ruta = detalle.dataset.ruta;
        if (!ruta) continue;

        try {
            await eliminarArchivoReciente({ ruta });
            detalle.remove();
            rutasEliminadas.push(ruta);
        } catch (error) {
            console.error('Error al eliminar el archivo de la lista:', error);
            const nombre = ruta.split(/[\\/]/).pop();
            errores.push(`${nombre}: ${error}`);
        }
    }

    if (rutasEliminadas.length > 0) {
        limpiarDatosDeArchivosEliminados(rutasEliminadas);

        // Las hojas de los archivos borrados ya no existen en el DOM. Se
        // recalcula con la selección restante; si no queda ninguna hoja
        // marcada, la tabla y los totales se vacían.
        window.actualizarIndicadorHojasSeleccionadas();
        window.procesarHojasDebounced.cancelar();
        window.desmarcarHojaDebounced.cancelar();
        window.ejecutarProcesamientoHojas(++estadoApp.idSeleccionHojas, { silencioso: true });
    }

    actualizarBotonEliminarSeleccionados();

    if (errores.length > 0) {
        await mensajeDialogo(
            `No se pudieron eliminar ${errores.length} archivo(s):\n\n${errores.join('\n')}`,
            { title: 'Error al eliminar', kind: 'error' }
        );
    }
}
async function eliminarArchivoDeLista(detalles) {
    const ruta = detalles.dataset.ruta;
    const nombre = ruta.split(/[\\/]/).pop();
    const teniaHojasMarcadas = Boolean(detalles.querySelector('.chk-sheet:checked'));

    const confirmar = await preguntarDialogo(
        `¿Quitar "${nombre}" de la lista de archivos recientes?`,
        {
            title: 'Eliminar archivo',
            kind: 'warning',
            okLabel: 'Eliminar',
            cancelLabel: 'Cancelar'
        }
    );

    if (!confirmar) return;

    try {
        await eliminarArchivoReciente({ ruta });
        detalles.remove();
        window.actualizarIndicadorHojasSeleccionadas();

        // Un archivo eliminado no debe conservar vinculaciones ni colores que
        // solo dependían de él.
        limpiarDatosDeArchivosEliminados([ruta]);
        actualizarBotonEliminarSeleccionados();

        // Sus hojas ya no forman parte de la selección: se programa un único
        // reprocesamiento (debounced) para recalcular con lo que quede.
        if (teniaHojasMarcadas) window.desmarcarHoja();
    } catch (error) {
        console.error('Error al eliminar el archivo de la lista:', error);
        await mensajeDialogo(
            'No se pudo eliminar: ' + error,
            { title: 'Error', kind: 'error' }
        );
    }
}

export function initPanelIzquierdo() {
    escucharHojasProcesando();
    const btnAddExcel = document.getElementById('btnAddExcel');
    const btnEliminarSeleccionados = document.getElementById('btnEliminarSeleccionados');
    const btnAddDiccionario = document.getElementById('btnAddDiccionario');
    const dictionaryList = document.getElementById('dictionaryList');
    const btnProcesarSeleccionadas = document.getElementById('btnProcesarSeleccionadas');
    const btnLimpiarSeleccion = document.getElementById('btnLimpiarSeleccion');
    const chkAutoProcesar = document.getElementById('chkAutoProcesar');

    if (btnAddExcel) {
        btnAddExcel.addEventListener('click', async () => {
            try {
                const selected = await abrirDialogo({
                    multiple: true,
                    filters: [{ name: 'Archivos Excel', extensions: ['xlsx', 'xls'] }]
                });
                if (selected && selected.length > 0) {
                    await guardarArchivosRecientes({ rutas: selected });
                    await cargarArchivosRecientes();
                }
            } catch (error) {
                console.error("Error al agregar Excel:", error);
            }
        });
    }

    if (btnEliminarSeleccionados) {
        btnEliminarSeleccionados.addEventListener('click', eliminarArchivosSeleccionados);
    }

    const fileList = document.getElementById('fileList');
    if (fileList) {
        fileList.addEventListener('change', (evento) => {
            if (evento.target.closest('.chk-file, .chk-sheet')) {
                actualizarBotonEliminarSeleccionados();
            }
        });
    }

    if (btnAddDiccionario) {
        btnAddDiccionario.addEventListener('click', async () => {
            try {
                const ruta = await abrirDialogo({
                    multiple: false,
                    filters: [{ name: 'Diccionario Excel', extensions: ['xlsx', 'xls'] }]
                });
                if (!ruta) return;
                estadoApp.diccionarioMaestro = await leerDiccionario({ ruta });
                try {
                    await guardarRutaDiccionario({ ruta });
                } catch (error) {
                    console.warn('No se pudo guardar la ruta del diccionario:', error);
                }
                pintarDiccionarioCargado(ruta, estadoApp.diccionarioMaestro.length);
                await mensajeDialogo(
                    `Diccionario cargado con ${estadoApp.diccionarioMaestro.length} artículos.`,
                    { title: 'Éxito', kind: 'info' }
                );
            } catch (error) {
                console.error('Error al cargar el diccionario:', error);
                mostrarToast('No se pudo cargar el diccionario: ' + error, 'error');
            }
        });
    }

    pintarDiccionarioVacio();

    (async () => {
        try {
            const rutaGuardada = await obtenerRutaDiccionario();
            if (!rutaGuardada) return;
            try {
                estadoApp.diccionarioMaestro = await leerDiccionario({ ruta: rutaGuardada });
                pintarDiccionarioCargado(rutaGuardada, estadoApp.diccionarioMaestro.length);
                console.info(`Diccionario restaurado: ${rutaGuardada} (${estadoApp.diccionarioMaestro.length} artículos).`);
            } catch (error) {
                estadoApp.diccionarioMaestro = [];
                pintarDiccionarioVacio();
                console.warn('No se pudo restaurar el diccionario guardado:', error);
            }
        } catch (error) {
            console.warn('No se pudo leer la ruta del diccionario guardado:', error);
        }
    })();

    if (btnProcesarSeleccionadas) {
        btnProcesarSeleccionadas.addEventListener('click', () => {
            if (estadoApp.autoProcesarActivo) return;
            solicitarProcesamientoHojas({ inmediato: true });
        });
    }

    if (chkAutoProcesar) {
        chkAutoProcesar.addEventListener('change', () => {
            aplicarAutoProcesar(chkAutoProcesar.checked, { persistir: true });
            if (estadoApp.autoProcesarActivo
                && document.querySelectorAll('.chk-sheet:checked').length > 0) {
                solicitarProcesamientoHojas({ inmediato: true, silencioso: true });
            }
        });
    }

    if (btnLimpiarSeleccion) {
        btnLimpiarSeleccion.addEventListener('click', () => {
            document.querySelectorAll('.chk-file, .chk-sheet').forEach(chk => {
                chk.checked = false;
            });
            document.querySelectorAll('.chk-file').forEach(chk => {
                chk.indeterminate = false;
            });
            estadoApp.idSeleccionHojas++;
            procesarHojasDebounced.cancelar();
            desmarcarHojaDebounced.cancelar();
            actualizarBotonEliminarSeleccionados();
            actualizarIndicadorHojasSeleccionadas();

            // La limpieza general también descarta la búsqueda activa de la tabla.
            window.limpiarBusquedaTabla?.();
        });
    }

    cargarArchivosRecientes();
    inicializarAutoProcesar();
}

export {
    aplicarAutoProcesar,
    inicializarAutoProcesar,
    escucharHojasProcesando,
    cargarArchivosRecientes,
    obtenerHojasDeArchivo,
    archivosSeleccionadosParaEliminar,
    actualizarBotonEliminarSeleccionados,
    limpiarDatosDeArchivosEliminados,
    eliminarArchivosSeleccionados,
    eliminarArchivoDeLista,
    pintarDiccionarioCargado,
    pintarDiccionarioVacio
};

Object.assign(window, {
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
});

function delayAutoprocesadoMs() {
    const valor = Number(estadoApp.ajustesProcesamiento?.delayAutoprocesadoMs);
    return Number.isFinite(valor) && valor >= 0
        ? valor
        : window.AJUSTES_POR_DEFECTO.delayAutoprocesadoMs;
}




function solicitarProcesamientoHojas({ inmediato = false, silencioso = false } = {}) {
    // Con el interruptor apagado, solo el botón manual puede disparar.
    if (!inmediato && !estadoApp.autoProcesarActivo) return;

    const idSolicitud = ++estadoApp.idSeleccionHojas;

    if (inmediato) {
        window.procesarHojasDebounced.cancelar();
        window.desmarcarHojaDebounced.cancelar();
        window.ejecutarProcesamientoHojas(idSolicitud, { silencioso });
        return;
    }

    window.desmarcarHojaDebounced.cancelar();
    window.procesarHojasDebounced(idSolicitud);
}




function desmarcarHoja({ inmediato = false, silencioso = true } = {}) {
    if (!inmediato && !estadoApp.autoProcesarActivo) return;

    const idSolicitud = ++estadoApp.idSeleccionHojas;

    if (inmediato) {
        window.desmarcarHojaDebounced.cancelar();
        window.procesarHojasDebounced.cancelar();
        window.ejecutarProcesamientoHojas(idSolicitud, { silencioso });
        return;
    }

    window.procesarHojasDebounced.cancelar();
    window.desmarcarHojaDebounced(idSolicitud);
}




function solicitarProcesamientoPorSeleccion() {
    solicitarProcesamientoHojas({ silencioso: true });
}




function programarRecalculoTabla() {
    if (!estadoApp.autoProcesarActivo) return;

    const idSolicitud = ++estadoApp.idRecalculoTabla;
    window.recalcularTablaDebounced(idSolicitud);
}




function mostrarProcesando(texto = 'Procesando…') {
    estadoApp.tareasProcesando++;

    const indicador = document.getElementById('estadoProcesamiento');
    if (!indicador) return;

    const etiqueta = indicador.querySelector('.processing-text');
    if (etiqueta) etiqueta.textContent = texto;

    indicador.hidden = false;
}




function ocultarProcesando() {
    estadoApp.tareasProcesando = Math.max(0, estadoApp.tareasProcesando - 1);

    if (estadoApp.tareasProcesando > 0) return;

    const indicador = document.getElementById('estadoProcesamiento');
    if (indicador) indicador.hidden = true;
}




function contarHojasSeleccionadas() {
    return document.querySelectorAll('.chk-sheet:checked').length;
}




function actualizarIndicadorHojasSeleccionadas() {
    const indicador = document.getElementById('hojasProcesando');
    if (!indicador) return;

    const total = contarHojasSeleccionadas();

    // Sin hojas marcadas no se reserva espacio: el badge desaparece.
    if (total === 0) {
        indicador.hidden = true;
        return;
    }

    const texto = document.getElementById('hojasProcesandoTexto');
    if (texto) {
        texto.textContent = total === 1 ? '1 hoja' : `${total} hojas`;
    }

    // El spinner refleja el avance real de Rust, no el conteo de selección.
    const spinner = document.getElementById('hojasProcesandoSpinner');
    if (spinner) spinner.hidden = estadoApp.hojasEnLectura === 0;

    indicador.title = estadoApp.hojasEnLectura > 0
        ? `Hojas seleccionadas (${estadoApp.hojasEnLectura} en lectura)`
        : 'Hojas seleccionadas para procesar';

    indicador.hidden = false;
}




function actualizarProgresoHojasRust(cantidad) {
    estadoApp.hojasEnLectura = Math.max(0, Math.trunc(Number(cantidad) || 0));
    actualizarIndicadorHojasSeleccionadas();
}




function iniciarArrastreFilas(evento) {
    if (evento.button !== 0) return;
    if (!(evento.target instanceof Element)) return;

    // No interferir con inputs, botones ni enlaces: la edición manda.
    if (evento.target.closest('input, textarea, select, button, a, label')) {
        return;
    }

    const fila = evento.target.closest('#tablaConsolidadaBody tr[data-id-fila]');
    if (!fila) return;

    const tbody = fila.closest('tbody');
    if (!tbody) return;

    const filasTodas = Array.from(tbody.querySelectorAll('tr[data-id-fila]'));
    const mapa = new Map();
    filasTodas.forEach(filaActual => {
        if (filaActual.dataset.idFila) mapa.set(filaActual.dataset.idFila, filaActual);
    });

    // El filtro por color oculta filas con `hidden`: el rango se calcula solo
    // sobre las visibles para no pintar filas que el usuario no ve.
    const filas = filasTodas.filter(filaActual => !filaActual.hidden);
    const indice = filas.indexOf(fila);
    if (indice < 0) return;

    const conModificador = evento.ctrlKey || evento.metaKey;
    if (!conModificador) window.window.limpiarSeleccionFilas();

    const contenedorScroll = window.window.buscarContenedorDesplazable(tbody);

    estadoApp.estadoArrastreFilas = {
        base: conModificador ? new Set(estadoApp.filasSeleccionadas) : new Set(),
        ancla: indice,
        actual: indice,
        filas,
        indiceFila: new Map(filas.map((filaActual, posicion) => [filaActual, posicion])),
        mapa,
        rangoPrevio: new Set(),
        contenedorScroll,
        rectScroll: contenedorScroll?.getBoundingClientRect() || null,
        tabla: tbody.closest('table'),
        ultimoX: evento.clientX,
        direccionScroll: 0
    };

    document.body.classList.add('arrastrando-filas');
    evento.preventDefault();

    // Evita que quede una selección de texto nativa a medias.
    window.getSelection?.()?.removeAllRanges();

    window.window.aplicarRangoSeleccionFilas();
}




function aplicarVistaCompacta(activa) {
    estadoApp.vistaCompactaActiva = Boolean(activa);

    const fileList = document.getElementById('fileList');
    if (fileList) fileList.classList.toggle('modo-compacto', estadoApp.vistaCompactaActiva);

    // Mantiene el checkbox del modal sincronizado.
    const chk = document.getElementById('ajusteVistaCompacta');
    if (chk) {
        chk.checked = estadoApp.vistaCompactaActiva;
        if (chk.getAttribute('role') === 'switch') {
            chk.setAttribute('aria-checked', String(estadoApp.vistaCompactaActiva));
        }
    }
}




async function inicializarVistaCompacta() {
    try {
        const activa = Boolean(await obtenerVistaCompacta());
        estadoApp.vistaCompactaGuardada = activa;
        aplicarVistaCompacta(activa);
    } catch (error) {
        console.error('No se pudo leer la vista compacta guardada:', error);
    }
}




Object.assign(window, {
    delayAutoprocesadoMs,
    solicitarProcesamientoHojas,
    desmarcarHoja,
    solicitarProcesamientoPorSeleccion,
    programarRecalculoTabla,
    mostrarProcesando,
    ocultarProcesando,
    contarHojasSeleccionadas,
    actualizarIndicadorHojasSeleccionadas,
    actualizarProgresoHojasRust,
    iniciarArrastreFilas,
    aplicarVistaCompacta,
    inicializarVistaCompacta
});

export { delayAutoprocesadoMs, solicitarProcesamientoHojas, desmarcarHoja, solicitarProcesamientoPorSeleccion, programarRecalculoTabla, mostrarProcesando, ocultarProcesando, contarHojasSeleccionadas, actualizarIndicadorHojasSeleccionadas, actualizarProgresoHojasRust, iniciarArrastreFilas, aplicarVistaCompacta, inicializarVistaCompacta };

