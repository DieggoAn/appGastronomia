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

// modalVinculacion

function claveHojaVinculacion(ruta, nombreHoja) {
    return `${ruta}\u001f${nombreHoja}`;
}




function gruposDeHoja(ruta, nombreHoja) {
    if (!ruta || !nombreHoja) return new Set();
    return estadoApp.vinculacionesHojasGrupos.get(ruta)?.get(nombreHoja) || new Set();
}




function hayVinculacionesHojas() {
    for (const hojas of estadoApp.vinculacionesHojasGrupos.values()) {
        for (const grupos of hojas.values()) {
            if (grupos && grupos.size > 0) return true;
        }
    }
    return false;
}




function asegurarGruposHoja(ruta, nombreHoja) {
    if (!ruta || !nombreHoja) return new Set();

    let hojas = estadoApp.vinculacionesHojasGrupos.get(ruta);
    if (!hojas) {
        hojas = new Map();
        estadoApp.vinculacionesHojasGrupos.set(ruta, hojas);
    }

    let grupos = hojas.get(nombreHoja);
    if (!grupos) {
        grupos = new Set();
        hojas.set(nombreHoja, grupos);
    }

    return grupos;
}




function serializarVinculacionesHojas() {
    const datos = {};

    estadoApp.vinculacionesHojasGrupos.forEach((hojas, ruta) => {
        const hojasDatos = {};

        hojas.forEach((grupos, nombreHoja) => {
            if (!grupos || grupos.size === 0) return;
            hojasDatos[nombreHoja] = Array.from(grupos)
                .sort((a, b) => a.localeCompare(b, 'es'));
        });

        if (Object.keys(hojasDatos).length > 0) datos[ruta] = hojasDatos;
    });

    return datos;
}




function normalizarVinculacionesHojas(datos) {
    const mapa = new Map();

    Object.entries(datos || {}).forEach(([ruta, hojas]) => {
        if (!ruta || !hojas || typeof hojas !== 'object' || Array.isArray(hojas)) return;

        const hojasLimpias = new Map();

        Object.entries(hojas).forEach(([nombreHoja, grupos]) => {
            if (!nombreHoja || !Array.isArray(grupos)) return;

            const limpios = grupos.filter(nombre =>
                typeof nombre === 'string' && nombre.trim() !== ''
            );

            if (limpios.length > 0) hojasLimpias.set(nombreHoja, new Set(limpios));
        });

        if (hojasLimpias.size > 0) mapa.set(ruta, hojasLimpias);
    });

    return mapa;
}




async function migrarVinculacionesLegacy(legacyArchivos) {
    const entradas = Object.entries(legacyArchivos || {});
    if (entradas.length === 0) return 0;

    let migradas = 0;

    for (const [ruta, grupos] of entradas) {
        if (!ruta || !Array.isArray(grupos)) continue;

        const limpios = grupos.filter(nombre =>
            typeof nombre === 'string' && nombre.trim() !== ''
        );
        if (limpios.length === 0) continue;

        if (estadoApp.vinculacionesHojasGrupos.has(ruta)) continue;

        try {
            const hojas = await window.window.obtenerHojasDeArchivo(ruta, { refrescar: true });
            if (hojas.length === 0) continue;

            const hojasVinculadas = new Map();
            hojas.forEach(nombreHoja => {
                hojasVinculadas.set(nombreHoja, new Set(limpios));
            });

            estadoApp.vinculacionesHojasGrupos.set(ruta, hojasVinculadas);
            migradas++;
        } catch (error) {
            // Un archivo borrado o inaccesible no impide migrar el resto.
            console.warn(
                `[vinculaciones] No se pudo migrar la vinculación antigua de ${ruta}:`,
                error
            );
        }
    }

    if (migradas > 0) {
        try {
            await guardarVinculaciones({
                vinculaciones: serializarVinculacionesHojas()
            });
            console.log(
                `[vinculaciones] Migradas ${migradas} vinculación(es) de archivo a sus hojas.`
            );
        } catch (error) {
            console.error('No se pudo guardar la migración de vinculaciones:', error);
        }
    }

    // Distribuida o no, la estructura antigua ya no debe volver a aplicarse:
    // de lo contrario reaparecerían grupos que el usuario quitó después.
    try {
        await descartarVinculacionesLegacy();
    } catch (error) {
        console.warn('No se pudo descartar la estructura antigua de vinculaciones:', error);
    }

    return migradas;
}




async function cargarVinculaciones() {
    try {
        const guardadas = await obtenerVinculaciones();
        estadoApp.vinculacionesHojasGrupos.clear();

        if (
            guardadas
            && typeof guardadas === 'object'
            && guardadas.hojas
            && typeof guardadas.hojas === 'object'
            && !Array.isArray(guardadas.hojas)
        ) {
            normalizarVinculacionesHojas(guardadas.hojas).forEach((hojas, ruta) => {
                estadoApp.vinculacionesHojasGrupos.set(ruta, hojas);
            });

            await migrarVinculacionesLegacy(guardadas.legacyArchivos);
        } else if (guardadas && typeof guardadas === 'object') {
            // Compatibilidad con la primera versión del backend, que devolvía
            // directamente el mapa { ruta: [grupos] }.
            await migrarVinculacionesLegacy(guardadas);
        }

        const totalHojas = Array.from(estadoApp.vinculacionesHojasGrupos.values())
            .reduce((total, hojas) => total + hojas.size, 0);

        console.log(
            `[vinculaciones] Cargadas ${totalHojas} vinculación(es) hoja-grupo.`
        );
    } catch (error) {
        console.error('No se pudieron cargar las vinculaciones:', error);
    }

    actualizarPanelVinculaciones();
    return estadoApp.vinculacionesHojasGrupos;
}




function persistirVinculaciones() {
    const guardar = () => {
        return guardarVinculaciones({
            vinculaciones: serializarVinculacionesHojas()
        }).catch(error => {
            console.error('No se pudieron guardar las vinculaciones:', error);
        });
    };

    estadoApp.persistenciaVinculacionesCola = estadoApp.persistenciaVinculacionesCola
        .then(() => estadoApp.vinculacionesCargadasPromise || Promise.resolve())
        .then(guardar);

    // Se devuelve la promesa encadenada para que una acción pueda esperar a que
    // el store tenga el estado definitivo (p. ej. el aviso de "Desvincular
    // todos"). El resto de llamadas siguen ignorándola.
    return estadoApp.persistenciaVinculacionesCola;
}




function alternarVinculacionHoja(archivoId, hojaId, grupoId) {
    if (!archivoId || !hojaId || !grupoId) return;

    const grupos = asegurarGruposHoja(archivoId, hojaId);

    if (grupos.has(grupoId)) {
        grupos.delete(grupoId);
    } else {
        grupos.add(grupoId);
    }

    if (grupos.size === 0) {
        const hojas = estadoApp.vinculacionesHojasGrupos.get(archivoId);
        if (hojas) {
            hojas.delete(hojaId);
            if (hojas.size === 0) estadoApp.vinculacionesHojasGrupos.delete(archivoId);
        }
    }

    persistirVinculaciones();
    actualizarPanelVinculaciones();
}




function desvincularHojaDeGrupo(archivoId, hojaId, grupoId) {
    if (!archivoId || !hojaId || !grupoId) return false;

    const hojas = estadoApp.vinculacionesHojasGrupos.get(archivoId);
    const grupos = hojas?.get(hojaId);
    if (!grupos || !grupos.has(grupoId)) return false;

    grupos.delete(grupoId);

    if (grupos.size === 0) hojas.delete(hojaId);
    if (hojas.size === 0) estadoApp.vinculacionesHojasGrupos.delete(archivoId);

    persistirVinculaciones();
    actualizarPanelVinculaciones();

    console.log(
        `[vinculaciones] Hoja «${hojaId}» desvinculada de "${grupoId}": ${archivoId}`
    );
    return true;
}




function quitarGrupoDeVinculaciones(nombreGrupo) {
    if (!nombreGrupo) return;

    let huboCambios = false;

    estadoApp.vinculacionesHojasGrupos.forEach((hojas, ruta) => {
        hojas.forEach((grupos, nombreHoja) => {
            if (grupos.delete(nombreGrupo)) huboCambios = true;
            if (grupos.size === 0) hojas.delete(nombreHoja);
        });

        if (hojas.size === 0) estadoApp.vinculacionesHojasGrupos.delete(ruta);
    });

    if (huboCambios) {
        persistirVinculaciones();
        actualizarPanelVinculaciones();
    }
}




function depurarVinculacionesDeArchivo(ruta, hojasActuales) {
    const hojas = estadoApp.vinculacionesHojasGrupos.get(ruta);
    if (!hojas) return false;

    const vigentes = new Set(hojasActuales || []);
    let cambios = false;

    hojas.forEach((_, nombreHoja) => {
        if (!vigentes.has(nombreHoja)) {
            hojas.delete(nombreHoja);
            cambios = true;
        }
    });

    if (hojas.size === 0) estadoApp.vinculacionesHojasGrupos.delete(ruta);

    if (cambios) {
        persistirVinculaciones();
        console.log(`[vinculaciones] Se quitaron hojas inexistentes de ${ruta}.`);
    }

    return cambios;
}




function multiplicadorSeccionesDeHoja(ruta, nombreHoja) {
    const nombresGrupos = gruposDeHoja(ruta, nombreHoja);
    if (nombresGrupos.size === 0) return null;

    let secciones = 0;
    nombresGrupos.forEach(nombre => {
        const grupo = estadoApp.gruposGuardadosCache.find(g => g?.nombre === nombre);
        if (Array.isArray(grupo?.secciones)) secciones += grupo.secciones.length;
    });

    return secciones > 0 ? secciones : null;
}




function aplicarMultiplicadorHoja(nodo, valor) {
    if (!nodo) return;

    const texto = valor === null ? '—' : String(valor);
    const etiqueta = valor === null
        ? 'Sin grupo vinculado con secciones'
        : `${valor} ${valor === 1 ? 'sección' : 'secciones'} en los grupos vinculados`;

    nodo.textContent = texto;
    nodo.classList.toggle('empty', valor === null);
    nodo.title = etiqueta;
    nodo.setAttribute('aria-label', etiqueta);
}




function actualizarPanelVinculaciones() {
    document.querySelectorAll('#fileList .excel-file-details').forEach(detalles => {
        const ruta = detalles.dataset.ruta;
        if (!ruta) return;

        detalles.querySelectorAll('.sheet-item').forEach(item => {
            const nombreHoja = item.querySelector('.chk-sheet')?.dataset.hoja || '';
            aplicarMultiplicadorHoja(
                item.querySelector('.sheet-sections-count'),
                multiplicadorSeccionesDeHoja(ruta, nombreHoja)
            );
        });
    });
}




function cerrarModalVincular() {
    const overlay = document.getElementById('modalVincularArchivos');
    if (overlay) overlay.remove();

    document.removeEventListener('keydown', cerrarVinculacionPorEscape);
}




function cerrarVinculacionPorEscape(evento) {
    if (evento.key !== 'Escape') return;
    if (!document.getElementById('modalVincularArchivos')) return;

    evento.stopPropagation();
    cerrarModalVincular();
}




async function ejecutarProcesamientoHojas(idSolicitud, { silencioso = false } = {}) {
    const hojasMarcadas = document.querySelectorAll('.chk-sheet:checked');

    if (hojasMarcadas.length === 0) {
        if (idSolicitud === estadoApp.idSeleccionHojas) {
            estadoApp.ingredientesConsolidados = [];
            estadoApp.ingredientesPorArchivo = [];
            estadoApp.ultimoCalculoVinculado = false;
            const tbody = document.getElementById('tablaConsolidadaBody');
            if (tbody) tbody.innerHTML = '';
            window.window.limpiarSeleccionFilas();
            window.window.actualizarIndicadorHojasProcesadas(0);
            if (!silencioso) {
                mostrarToast('No hay hojas seleccionadas.', 'info');
            }
        }
        return false;
    }

    const tbody = document.getElementById('tablaConsolidadaBody');
    if (!tbody) return false;

    // Los ajustes se cargan al arrancar en paralelo: se espera a que terminen
    // para no procesar con los valores por defecto.
    try {
        await (estadoApp.ajustesCargadosPromise || Promise.resolve());
    } catch (error) {
        console.error('No se pudieron cargar los ajustes antes de procesar:', error);
    }

    // Agrupamos las hojas por archivo (ruta), igual que el botón Procesar.
    const hojasPorArchivo = {};
    hojasMarcadas.forEach(chk => {
        const detalles = chk.closest('details');
        const ruta = detalles?.dataset.ruta;
        if (!ruta) return;

        if (!hojasPorArchivo[ruta]) hojasPorArchivo[ruta] = [];
        hojasPorArchivo[ruta].push(chk.dataset.hoja);
    });

    const archivos = Object.entries(hojasPorArchivo);
    if (archivos.length === 0) return false;

    window.mostrarProcesando('Procesando hojas…');

    let todosLosDatos = [];
    const datosPorArchivo = [];
    const datosPorHoja = [];
    // Advertencias y errores por archivo/hoja: se muestran al usuario en vez
    // de quedar solo en la consola.
    const advertencias = [];
    const errores = [];

    // Hojas que aportaron filas válidas en esta solicitud. Alimenta el
    // indicador "X hojas procesadas" de la barra central.
    let hojasProcesadasTotal = 0;

    try {
        for (const [ruta, hojas] of archivos) {
            const nombreArchivo = ruta.split(/[\\/]/).pop() || ruta;

            try {
                const resultado = await procesarHojasExcel({
                    ruta,
                    nombresHojas: hojas,
                    // El backend usa el mapeo segregado en lugar de listas fijas.
                    mapeo: estadoApp.mapeoInsumos
                });

                // Llegó una selección más nueva: no seguir acumulando datos.
                if (idSolicitud !== estadoApp.idSeleccionHojas) return false;

                // Formato actual: { ingredientes, advertencias }. Se tolera el
                // array plano por compatibilidad con una versión anterior.
                const datos = Array.isArray(resultado?.ingredientes)
                    ? resultado.ingredientes
                    : (Array.isArray(resultado) ? resultado : []);

                const advertenciasArchivo = Array.isArray(resultado?.advertencias)
                    ? resultado.advertencias
                    : [];

                advertenciasArchivo.forEach(aviso => {
                    advertencias.push(`${nombreArchivo}: ${aviso}`);
                });

                // Si el backend no enviara el campo (versión anterior), se
                // asume que la solicitud completa se procesó.
                hojasProcesadasTotal += Number(
                    resultado?.hojasProcesadas ?? hojas.length
                ) || 0;

                todosLosDatos = todosLosDatos.concat(datos);
                datosPorArchivo.push({ ruta, datos });

                // Desglose por hoja: es lo que permite aplicar a cada hoja el
                // grupo que tiene vinculado, de forma independiente del resto
                // de hojas del mismo archivo.
                const detalleHojas = Array.isArray(resultado?.detalleHojas)
                    ? resultado.detalleHojas
                    : [];

                detalleHojas.forEach(({ nombre, ingredientes }) => {
                    if (!nombre || !Array.isArray(ingredientes) || ingredientes.length === 0) {
                        return;
                    }
                    datosPorHoja.push({ ruta, hoja: nombre, datos: ingredientes });
                });

                if (detalleHojas.length === 0 && datos.length > 0) {
                    console.warn(
                        `[vinculaciones] ${nombreArchivo}: el backend no devolvió ` +
                        'desglose por hoja; el cálculo vinculado no podrá separarlas.'
                    );
                }
            } catch (error) {
                console.error(`Error procesando archivo ${ruta}:`, error);
                errores.push(`${nombreArchivo}: ${String(error)}`);
            }
        }

        if (idSolicitud !== estadoApp.idSeleccionHojas) return false;

        if (todosLosDatos.length === 0) {
            estadoApp.ingredientesConsolidados = [];
            estadoApp.ingredientesPorArchivo = [];
            estadoApp.ingredientesPorHoja = [];
            estadoApp.ultimoCalculoVinculado = false;

            const detalle = [...errores, ...advertencias].join('\n');
            const mensaje = detalle || 'No se obtuvieron datos de las hojas seleccionadas.';

            window.window.mostrarMensajeEnTabla(tbody, mensaje, { error: true });
            window.window.actualizarIndicadorHojasProcesadas(0);

            // En autoprocesado (silencioso) no se abre un diálogo por cada
            // pulsación; el mensaje ya queda visible en la tabla.
            if (!silencioso) {
                await mensajeDialogo(mensaje, {
                    title: 'No se pudo procesar el Excel',
                    kind: 'error'
                });
            }

            return false;
        }

        // Consolidar entre archivos (suma + orden global).
        let consolidado = await consolidarEntreArchivos({
            ingredientes: todosLosDatos
        });

        if (idSolicitud !== estadoApp.idSeleccionHojas) return false;

        // Asignar códigos del diccionario maestro si está cargado.
        if (estadoApp.diccionarioMaestro.length > 0) {
            consolidado = await asignarCodigos({
                ingredientes: consolidado,
                diccionario: estadoApp.diccionarioMaestro
            });

            if (idSolicitud !== estadoApp.idSeleccionHojas) return false;
        }

        const archivosPorClave = construirArchivosPorClave(datosPorArchivo);

        const nuevosIngredientes = consolidado.map(ing => ({
            ...ing,
            // Se guarda la cantidad tal como salió de Excel para poder
            // restaurarla si el usuario edita la celda manualmente.
            cantidadOriginal: Number(ing.cantidad) || 0,
            modificadoManualmente: false,
            totalModificadoManualmente: false,
            archivos_origen: Array.from(
                archivosPorClave.get(claveConsolidada(ing)) || []
            ),
            codigo_seleccionado: ing.codigo_seleccionado || ''
        }));

        // Última comprobación antes de reemplazar estado y tabla.
        if (idSolicitud !== estadoApp.idSeleccionHojas) return false;

        estadoApp.ingredientesConsolidados = nuevosIngredientes;
        estadoApp.ingredientesPorArchivo = datosPorArchivo;
        estadoApp.ingredientesPorHoja = datosPorHoja;
        estadoApp.ultimoCalculoVinculado = false;

        window.window.pintarTablaConsolidada(estadoApp.ingredientesConsolidados);

        // Hojas que realmente alimentan la tabla visible.
        window.window.actualizarIndicadorHojasProcesadas(hojasProcesadasTotal);

        // Hojas omitidas o columnas no reconocidas: se avisa sin bloquear el
        // resultado que sí se pudo leer.
        const avisos = [...errores, ...advertencias];
        if (avisos.length > 0) {
            console.warn('Advertencias al procesar hojas:\n' + avisos.join('\n'));

            if (!silencioso) {
                await mensajeDialogo(
                    'Se procesaron las hojas con advertencias:\n\n- ' + avisos.join('\n- '),
                    { title: 'Advertencias al procesar', kind: 'warning' }
                );
            }
        }

        // Auto-cálculo opcional de vinculados: se ejecuta después de que la
        // tabla ya está pintada. El helper no hace nada si el interruptor está
        // apagado, si no hay vinculaciones o si ya hay un cálculo en curso.
        try {
            await window.calcularVinculadosAutomatico();
        } catch (error) {
            console.warn('No se pudo auto-calcular los vinculados:', error);
        }

        return true;
    } catch (error) {
        console.error('Error al consolidar los ingredientes:', error);

        if (idSolicitud === estadoApp.idSeleccionHojas) {
            estadoApp.ingredientesConsolidados = [];
            estadoApp.ingredientesPorArchivo = [];
            estadoApp.ingredientesPorHoja = [];
            window.window.mostrarMensajeEnTabla(
                tbody,
                'No se pudieron consolidar los ingredientes: ' + String(error),
                { error: true }
            );
            window.window.actualizarIndicadorHojasProcesadas(0);

            await mensajeDialogo(
                'No se pudo consolidar los ingredientes: ' + error,
                { title: 'Error', kind: 'error' }
            );
        }

        return false;
    } finally {
        window.ocultarProcesando();
    }
}




async function ejecutarRecalculoTabla(idSolicitud) {
    if (idSolicitud !== estadoApp.idRecalculoTabla) return false;
    if (estadoApp.ingredientesConsolidados.length === 0) return false;

    // Con "Auto-calcular vinculados" activo, una edición de la tabla vuelve a
    // aplicar los grupos vinculados. El helper es silencioso y tiene su propia
    // bandera para evitar cálculos concurrentes.
    if (estadoApp.ajustesProcesamiento?.autoCalcularVinculados
        && estadoApp.vinculacionesHojasGrupos.size > 0) {
        let aplicado = false;

        window.mostrarProcesando('Recalculando vinculados…');

        try {
            aplicado = await window.calcularVinculadosAutomatico();
        } catch (error) {
            console.warn('No se pudieron recalcular los vinculados:', error);
        } finally {
            window.ocultarProcesando();
        }

        // `null` = ya había un cálculo automático en curso: no se toca la tabla.
        if (aplicado === null) return false;

        // Se aplicaron totales vinculados: el factor del panel no debe pisarlos.
        if (aplicado === true) return true;
    }

    // Los totales vinculados se recalculan con el botón "Calcular vinculados".
    // Aplicar aquí el factor del panel los sobrescribiría.
    if (estadoApp.ultimoCalculoVinculado) return false;

    // Sin secciones con alumnos o proporciones no hay factor que aplicar.
    // El cálculo vinculado sigue siendo explícito (botón "Calcular vinculados").
    if (!grupoTieneFactorCalculo(estadoApp.seccionesActuales)) return false;

    window.mostrarProcesando('Recalculando totales…');

    try {
        const conTotales = await calcularTotal({
            ingredientes: estadoApp.ingredientesConsolidados,
            secciones: estadoApp.seccionesActuales
        });

        if (idSolicitud !== estadoApp.idRecalculoTabla) return false;

        window.window.actualizarTotalesCalculados(conTotales);
        return true;
    } catch (error) {
        if (idSolicitud === estadoApp.idRecalculoTabla) {
            console.error('Error al recalcular los totales:', error);
        }
        return false;
    } finally {
        window.ocultarProcesando();
    }
}




function aplicarTotalesVinculados(totalesPorClave, clavesCalculadas) {
    const tbody = document.getElementById('tablaConsolidadaBody');
    const filasPorPk = new Map();

    if (tbody) {
        tbody.querySelectorAll('tr[data-id-fila]').forEach(fila => {
            filasPorPk.set(fila.dataset.idFila, fila);
        });
    }

    let actualizadas = 0;

    estadoApp.ingredientesConsolidados.forEach(ing => {
        const clave = claveConsolidada(ing);
        if (!clavesCalculadas.has(clave)) return; // fila sin vínculos: intacta

        const total = totalesPorClave.get(clave);
        if (typeof total !== 'number' || !Number.isFinite(total)) return;

        // Factor efectivo del cálculo vinculado: se deriva de la cantidad
        // original (lectura del Excel), no de una base editada a mano.
        const baseCalculo = Number(ing.cantidadOriginal ?? ing.cantidad) || 0;
        ing.factorTotal = baseCalculo > 0 ? total / baseCalculo : null;

        // Un total fijado a mano manda: no se sobrescribe ni en estado ni en UI.
        if (ing.totalModificadoManualmente) return;

        ing.cantidad_total = total;

        const fila = filasPorPk.get(window.window.pkColorFila(ing));
        const input = fila?.querySelector('.input-cantidad-total');
        if (!input) return;

        input.value = window.window.valorTotalTexto(ing);
        input.classList.remove('total-modificado-manualmente');
        input.title = window.window.tituloInputTotal(ing);
        actualizadas++;
    });

    console.log(`[cálculo] Totales actualizados en ${actualizadas} fila(s).`);
}




async function obtenerItemsVinculables({ soloRuta = '' } = {}) {
    const detalles = Array.from(document.querySelectorAll('#fileList .excel-file-details'))
        .filter(detalle => detalle.dataset.ruta)
        .filter(detalle => !soloRuta || detalle.dataset.ruta === soloRuta);

    const items = [];

    await Promise.all(detalles.map(async detalle => {
        const ruta = detalle.dataset.ruta;
        const nombreArchivo = ruta.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');

        let hojas = [];
        try {
            hojas = await window.window.obtenerHojasDeArchivo(ruta);
        } catch (error) {
            console.warn(`[vinculaciones] No se pudieron leer las hojas de ${ruta}:`, error);
            return;
        }

        hojas.forEach(nombreHoja => {
            items.push({
                id: claveHojaVinculacion(ruta, nombreHoja),
                archivoId: ruta,
                hojaId: nombreHoja,
                label: nombreHoja,
                type: 'hoja',
                parentLabel: nombreArchivo
            });
        });
    }));

    // Orden estable por archivo y hoja, sin depender del orden de lectura.
    items.sort((a, b) => {
        const porArchivo = a.parentLabel.localeCompare(b.parentLabel, 'es');
        return porArchivo !== 0 ? porArchivo : a.label.localeCompare(b.label, 'es');
    });

    return items;
}




async function abrirModalVincular(opciones = {}) {
    // El botón global puede pasar el evento de clic: se ignora.
    if (opciones instanceof Event) opciones = {};

    const {
        ruta: rutaFoco = '',
        hoja: hojaFoco = '',
        // El menú del archivo limita la lista a sus hojas; el botón global
        // muestra todas las hojas de todos los archivos.
        soloRuta = false
    } = opciones || {};

    if (document.getElementById('modalVincularArchivos')) return;

    window.window.cerrarMenuContextual();
    window.window.cerrarResumenColores();

    // Aseguramos tener el estado persistido antes de mostrar los checks
    try {
        await (estadoApp.vinculacionesCargadasPromise || Promise.resolve());
    } catch (error) {
        console.error('No se pudieron cargar las vinculaciones antes de abrir el modal:', error);
    }

    let grupos = [];
    try {
        const guardados = await obtenerGruposGuardados();
        grupos = (guardados || [])
            .map(grupo => grupo?.nombre)
            .filter(nombre => typeof nombre === 'string' && nombre.trim() !== '');
        grupos.sort((a, b) => a.localeCompare(b, 'es'));
    } catch (error) {
        console.error('No se pudieron cargar los grupos para vincular:', error);
    }

    // Si se abrió dos veces mientras esperábamos, no duplicamos el modal
    if (document.getElementById('modalVincularArchivos')) return;

    const itemsVinculables = await obtenerItemsVinculables({
        soloRuta: soloRuta && rutaFoco ? rutaFoco : ''
    });

    // La lectura de hojas puede tardar: si mientras tanto se abrió el modal,
    // no se duplica.
    if (document.getElementById('modalVincularArchivos')) return;

    const overlay = document.createElement('div');
    overlay.className = 'colors-modal-overlay';
    overlay.id = 'modalVincularArchivos';
    overlay.addEventListener('click', evento => {
        if (evento.target === overlay) cerrarModalVincular();
    });

    const modal = document.createElement('div');
    modal.className = 'colors-modal link-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'vincularTitulo');

    // Cabecera
    const header = document.createElement('div');
    header.className = 'colors-modal-header';

    const titulo = document.createElement('div');
    titulo.className = 'colors-modal-title';
    titulo.id = 'vincularTitulo';
    titulo.textContent = 'Vincular Hojas a Grupos';

    const subtitulo = document.createElement('span');
    subtitulo.className = 'colors-modal-subtitle';
    subtitulo.textContent = 'Cada hoja puede pertenecer a varios grupos';
    titulo.appendChild(subtitulo);

    const cerrarBtn = document.createElement('button');
    cerrarBtn.type = 'button';
    cerrarBtn.className = 'colors-modal-close';
    cerrarBtn.title = 'Cerrar';
    cerrarBtn.setAttribute('aria-label', 'Cerrar vinculación');
    cerrarBtn.innerHTML = '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';
    cerrarBtn.addEventListener('click', cerrarModalVincular);

    header.append(titulo, cerrarBtn);

    // Barra de auto-vinculación por similitud de nombres.
    const barraAuto = document.createElement('div');
    barraAuto.className = 'link-autolink';

    const labelUmbral = document.createElement('label');
    labelUmbral.className = 'link-autolink-label';
    labelUmbral.htmlFor = 'vincularUmbralSimilitud';
    labelUmbral.textContent = 'Umbral de similitud (%)';

    const inputUmbral = document.createElement('input');
    inputUmbral.type = 'number';
    inputUmbral.id = 'vincularUmbralSimilitud';
    inputUmbral.className = 'link-autolink-input';
    inputUmbral.min = '50';
    inputUmbral.max = '100';
    inputUmbral.step = '1';
    inputUmbral.value = '80';

    const btnAutoVincular = document.createElement('button');
    btnAutoVincular.type = 'button';
    btnAutoVincular.className = 'btn-auto-vincular';
    btnAutoVincular.textContent = 'Auto-vincular';
    btnAutoVincular.title = 'Vincula los grupos cuyo nombre se parezca al de la hoja';

    const estadoAuto = document.createElement('span');
    estadoAuto.className = 'link-autolink-status';
    estadoAuto.setAttribute('role', 'status');
    estadoAuto.setAttribute('aria-live', 'polite');

    btnAutoVincular.addEventListener('click', () => {
        const umbral = Math.min(
            100,
            Math.max(50, Math.round(Number(inputUmbral.value) || 80))
        );
        inputUmbral.value = String(umbral);

        btnAutoVincular.disabled = true;
        btnAutoVincular.textContent = 'Auto-vinculando…';
        estadoAuto.textContent = '';
        estadoLimpieza.textContent = '';

        // Deja que el navegador pinte el estado de "trabajando" antes del barrido.
        setTimeout(() => {
            let paresNuevos = 0;
            let coincidencias = 0;
            let itemsConCoincidencia = 0;
            const archivosConCambios = new Set();

            itemsVinculables.forEach(item => {
                let coincidenciasItem = 0;

                grupos.forEach(nombreGrupo => {
                    if (calcularSimilitud(item.label, nombreGrupo) < umbral) {
                        return;
                    }

                    coincidenciasItem++;
                    coincidencias++;

                    const vinculados = asegurarGruposHoja(item.archivoId, item.hojaId);

                    if (!vinculados.has(nombreGrupo)) {
                        vinculados.add(nombreGrupo);
                        paresNuevos++;
                        archivosConCambios.add(item.archivoId);
                    }
                });

                if (coincidenciasItem > 0) itemsConCoincidencia++;
            });

            if (paresNuevos > 0) {
                // El resultado queda visible: se despliegan los archivos que
                // recibieron vínculos nuevos dentro del acordeón.
                archivosConCambios.forEach(ruta =>
                    aplicarExpansionArchivo(ruta, true)
                );

                persistirVinculaciones();
                actualizarPanelVinculaciones();
            }

            refrescarSeleccionItem();
            renderizarGrupos();

            btnAutoVincular.disabled = false;
            btnAutoVincular.textContent = 'Auto-vincular';

            if (coincidencias === 0) {
                estadoAuto.textContent = 'Ningún nombre de hoja superó el umbral.';
            } else if (paresNuevos === 0) {
                estadoAuto.textContent = 'Las coincidencias ya estaban vinculadas.';
            } else {
                estadoAuto.textContent =
                    `${paresNuevos} vinculación(es) en ${itemsConCoincidencia} hoja(s).`;
            }
        }, 0);
    });

    barraAuto.append(labelUmbral, inputUmbral, btnAutoVincular, estadoAuto);

    // Cuerpo en dos columnas (reutiliza las clases del panel de colores)
    const body = document.createElement('div');
    body.className = 'colors-modal-body';

    const colIzquierda = document.createElement('div');
    colIzquierda.className = 'colors-picker-column';

    const tituloIzquierda = document.createElement('div');
    tituloIzquierda.className = 'colors-picker-heading';
    tituloIzquierda.textContent = 'Archivos Excel';

    const listaElementos = document.createElement('ul');
    listaElementos.className = 'colors-picker-list';
    listaElementos.id = 'vincularListaHojas';

    const colDerecha = document.createElement('div');
    colDerecha.className = 'colors-picker-column';

    const tituloDerecha = document.createElement('div');
    tituloDerecha.className = 'colors-picker-heading';
    tituloDerecha.id = 'vincularTituloGrupos';
    tituloDerecha.textContent = 'Grupos';

    const listaGrupos = document.createElement('ul');
    listaGrupos.className = 'colors-picker-rows';
    listaGrupos.id = 'vincularListaGrupos';

    // Items seleccionados: la tarjeta central muestra la hoja en foco.
    const itemsActuales = document.createElement('div');
    itemsActuales.className = 'link-current-items';
    itemsActuales.id = 'vincularItemActual';

    let itemSeleccionadoId = null;
    const botonesItem = new Map();
    const itemsPorId = new Map(itemsVinculables.map(item => [item.id, item]));

    // Agrupación para el acordeón: archivo padre → hojas hijas. Se conserva el
    // orden alfabético que ya trae `itemsVinculables`.
    const archivosVinculables = [];
    const archivoPorRuta = new Map();

    itemsVinculables.forEach(item => {
        let archivo = archivoPorRuta.get(item.archivoId);

        if (!archivo) {
            archivo = {
                ruta: item.archivoId,
                label: item.parentLabel || item.archivoId,
                hojas: []
            };
            archivoPorRuta.set(item.archivoId, archivo);
            archivosVinculables.push(archivo);
        }

        archivo.hojas.push(item);
    });

    // Estado de expansión del acordeón. Los nodos se guardan en mapas para
    // alternar `hidden`/clases sin volver a construir la lista.
    const archivosExpandidos = new Set();
    const filasArchivo = new Map();
    const filasHoja = new Map();

    // Estado de la acción destructiva "Desvincular todos".
    let limpiezaEnCurso = false;

    function actualizarResumenArchivo(ruta) {
        const fila = filasArchivo.get(ruta);
        if (!fila) return;

        const total = fila.hojas.length;
        const vinculadas = fila.hojas.filter(item =>
            gruposDeHoja(item.archivoId, item.hojaId).size > 0
        ).length;

        fila.resumen.textContent = `${vinculadas}/${total}`;
        fila.resumen.classList.toggle('has-links', vinculadas > 0);
        fila.resumen.title = `${vinculadas} de ${total} hojas vinculadas`;
        fila.resumen.setAttribute('aria-label', fila.resumen.title);
    }

    function refrescarResumenesArchivo() {
        filasArchivo.forEach((_, ruta) => actualizarResumenArchivo(ruta));
    }

    function aplicarExpansionArchivo(ruta, expandido, { recordar = true } = {}) {
        const fila = filasArchivo.get(ruta);
        if (!fila) return;

        if (recordar) {
            if (expandido) archivosExpandidos.add(ruta);
            else archivosExpandidos.delete(ruta);
        }

        fila.lista.hidden = !expandido;
        fila.boton.classList.toggle('expanded', expandido);
        fila.boton.setAttribute('aria-expanded', String(expandido));
        fila.boton.title = expandido
            ? `Ocultar hojas de ${fila.label}`
            : `Mostrar hojas de ${fila.label}`;
    }

    function alternarExpansionArchivo(ruta) {
        aplicarExpansionArchivo(ruta, !archivosExpandidos.has(ruta));
    }

    // Filtro de hojas: oculta las que no coinciden y muestra/expande solo los
    // archivos con resultados. No altera el estado manual del acordeón.
    function aplicarFiltroHojas(texto, estadoBusqueda) {
        const consulta = normalizarTextoSimilitud(texto);
        let visibles = 0;

        archivosVinculables.forEach(archivo => {
            const fila = filasArchivo.get(archivo.ruta);
            if (!fila) return;

            const coincideArchivo = consulta === ''
                || normalizarTextoSimilitud(archivo.label).includes(consulta);

            let coincidencias = 0;

            archivo.hojas.forEach(item => {
                const filaHoja = filasHoja.get(item.id);
                const coincide = consulta === ''
                    || coincideArchivo
                    || normalizarTextoSimilitud(item.label).includes(consulta);

                if (filaHoja) filaHoja.hidden = !coincide;
                if (coincide) coincidencias++;
            });

            fila.li.hidden = coincidencias === 0;
            if (coincidencias > 0) visibles++;

            if (consulta) {
                aplicarExpansionArchivo(
                    archivo.ruta,
                    coincidencias > 0,
                    { recordar: false }
                );
            } else {
                aplicarExpansionArchivo(
                    archivo.ruta,
                    archivosExpandidos.has(archivo.ruta),
                    { recordar: false }
                );
            }
        });

        estadoBusqueda.textContent = consulta && visibles === 0
            ? 'Ninguna hoja coincide con la búsqueda.'
            : '';
    }

    function refrescarSeleccionItem() {
        botonesItem.forEach((boton, id) => {
            const activo = id === itemSeleccionadoId;
            boton.classList.toggle('active', activo);
            boton.setAttribute('aria-pressed', String(activo));

            const contador = boton.querySelector('.colors-picker-count');
            const item = itemsPorId.get(id);
            if (contador && item) {
                contador.textContent = String(gruposDeHoja(item.archivoId, item.hojaId).size);
            }
        });

        refrescarResumenesArchivo();
        actualizarBotonDesvincularTodo();
    }

    // Refleja si hay algo que borrar: sin vínculos el botón queda deshabilitado
    // y explica por qué en el tooltip.
    function actualizarBotonDesvincularTodo() {
        if (!btnDesvincularTodo || limpiezaEnCurso) return;

        const hay = hayVinculacionesHojas();
        btnDesvincularTodo.disabled = !hay;
        btnDesvincularTodo.setAttribute('aria-disabled', String(!hay));
        btnDesvincularTodo.title = hay
            ? 'Elimina todas las vinculaciones entre hojas y grupos'
            : 'No hay vinculaciones para eliminar';
    }

    // Icono de hoja (distinto del archivo Excel) para la lista y la tarjeta.
    function crearIconoHoja() {
        const icono = document.createElement('span');
        icono.className = 'link-file-icon';
        icono.innerHTML = '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="1.5"/><path d="M3 9h18M9 3v18"/></svg>';
        return icono;
    }

    // Icono del archivo padre en el acordeón.
    function crearIconoArchivo() {
        const icono = document.createElement('span');
        icono.className = 'link-file-icon';
        icono.innerHTML = '<svg class="icon icon-sm xlsx" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
        return icono;
    }

    // Tarjeta de contexto del ítem: nombre con jerarquía alta y subtexto
    // opcional con el padre. No es un botón ni usa relleno de acento para no
    // competir con las acciones principales del modal.
    function crearTarjetaItem(item) {
        const tarjeta = document.createElement('div');
        tarjeta.className = 'link-current-item';

        const icono = crearIconoHoja();

        const texto = document.createElement('span');
        texto.className = 'link-current-item-text';

        const etiqueta = document.createElement('span');
        etiqueta.className = 'link-current-item-label';
        etiqueta.textContent = item.label || item.id;
        etiqueta.title = item.label || item.id;

        texto.appendChild(etiqueta);

        // Sin parentLabel no se crea el nodo: no queda espacio vacío hoy.
        if (item.parentLabel) {
            const padre = document.createElement('span');
            padre.className = 'link-current-item-parent';
            padre.textContent = `Archivo: ${item.parentLabel}`;
            padre.title = item.parentLabel;
            texto.appendChild(padre);
        }

        tarjeta.append(icono, texto);
        return tarjeta;
    }

    function renderizarItemsActuales(items) {
        itemsActuales.innerHTML = '';
        itemsActuales.hidden = !items || items.length === 0;

        (items || []).forEach(item => {
            itemsActuales.appendChild(crearTarjetaItem(item));
        });
    }

    function renderizarGrupos() {
        listaGrupos.innerHTML = '';

        const item = itemsPorId.get(itemSeleccionadoId);

        renderizarItemsActuales(item ? [item] : []);

        if (!item) {
            const vacio = document.createElement('li');
            vacio.className = 'colors-picker-empty';
            vacio.textContent = itemsVinculables.length === 0
                ? 'Agrega archivos con hojas para poder vincularlas.'
                : 'Selecciona una hoja de la izquierda.';
            listaGrupos.appendChild(vacio);
            return;
        }

        if (grupos.length === 0) {
            const vacio = document.createElement('li');
            vacio.className = 'colors-picker-empty';
            vacio.textContent = 'No hay grupos guardados. Crea y guarda un grupo en el panel derecho.';
            listaGrupos.appendChild(vacio);
            return;
        }

        const vinculados = gruposDeHoja(item.archivoId, item.hojaId);

        grupos.forEach(nombreGrupo => {
            const li = document.createElement('li');

            const boton = document.createElement('button');
            boton.type = 'button';
            boton.className = 'link-group-row';
            boton.setAttribute('role', 'checkbox');

            const activo = vinculados.has(nombreGrupo);
            boton.classList.toggle('active', activo);
            boton.setAttribute('aria-checked', String(activo));

            const check = document.createElement('span');
            check.className = 'link-group-check';
            check.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>';

            const etiqueta = document.createElement('span');
            etiqueta.className = 'link-group-name';
            etiqueta.textContent = nombreGrupo;
            etiqueta.title = nombreGrupo;

            boton.append(check, etiqueta);

            boton.addEventListener('click', () => {
                estadoLimpieza.textContent = '';

                // Se vincula la hoja concreta: archivo + hoja + grupo.
                alternarVinculacionHoja(item.archivoId, item.hojaId, nombreGrupo);

                // Actualización en sitio: conserva el foco del teclado
                const ahoraActivo = gruposDeHoja(item.archivoId, item.hojaId)
                    .has(nombreGrupo);
                boton.classList.toggle('active', ahoraActivo);
                boton.setAttribute('aria-checked', String(ahoraActivo));

                refrescarSeleccionItem();
            });

            li.appendChild(boton);
            listaGrupos.appendChild(li);
        });
    }

    // Buscador de hojas/archivos del acordeón.
    const buscador = document.createElement('input');
    buscador.type = 'search';
    buscador.className = 'link-search-input';
    buscador.id = 'vincularBuscarHojas';
    buscador.placeholder = 'Buscar archivo u hoja…';
    buscador.autocomplete = 'off';
    buscador.setAttribute('aria-label', 'Buscar archivo u hoja');

    const estadoBusqueda = document.createElement('span');
    estadoBusqueda.className = 'link-search-status';
    estadoBusqueda.setAttribute('role', 'status');
    estadoBusqueda.setAttribute('aria-live', 'polite');

    buscador.addEventListener('input', () => {
        aplicarFiltroHojas(buscador.value, estadoBusqueda);
    });

    // Columna izquierda: acordeón de archivos Excel → hojas.
    if (itemsVinculables.length === 0) {
        const vacio = document.createElement('li');
        vacio.className = 'colors-picker-empty';
        vacio.textContent = 'No hay hojas cargadas.';
        listaElementos.appendChild(vacio);
    } else {
        archivosVinculables.forEach((archivo, indiceArchivo) => {
            const li = document.createElement('li');
            li.className = 'link-file-group';

            const boton = document.createElement('button');
            boton.type = 'button';
            boton.className = 'link-file-toggle';
            boton.setAttribute('aria-expanded', 'false');

            const chevron = document.createElement('span');
            chevron.className = 'link-file-chevron';
            chevron.setAttribute('aria-hidden', 'true');
            chevron.innerHTML = '<svg class="icon" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';

            const nombre = document.createElement('span');
            nombre.className = 'link-file-name';
            nombre.textContent = archivo.label;
            nombre.title = archivo.label;

            const resumen = document.createElement('span');
            resumen.className = 'link-file-linked';

            boton.append(chevron, crearIconoArchivo(), nombre, resumen);

            const listaHojasArchivo = document.createElement('ul');
            listaHojasArchivo.className = 'sheets-list link-file-sheets';
            listaHojasArchivo.id = `vincularHojasArchivo${indiceArchivo}`;
            listaHojasArchivo.hidden = true;
            boton.setAttribute('aria-controls', listaHojasArchivo.id);

            archivo.hojas.forEach(item => {
                const liHoja = document.createElement('li');
                liHoja.className = 'sheet-item link-sheet-item';

                const botonHoja = document.createElement('button');
                botonHoja.type = 'button';
                botonHoja.className = 'colors-picker-color link-sheet-row';
                botonHoja.title = `${item.label || item.hojaId} — ${archivo.label}`;

                const etiqueta = document.createElement('span');
                etiqueta.className = 'sheet-name';
                etiqueta.textContent = item.label || item.hojaId;

                const contador = document.createElement('span');
                contador.className = 'colors-picker-count';
                contador.textContent = String(
                    gruposDeHoja(item.archivoId, item.hojaId).size
                );
                contador.title = 'Grupos vinculados';

                botonHoja.append(etiqueta, contador);

                botonHoja.addEventListener('click', () => {
                    itemSeleccionadoId = item.id;
                    refrescarSeleccionItem();
                    renderizarGrupos();
                });

                liHoja.appendChild(botonHoja);
                listaHojasArchivo.appendChild(liHoja);
                filasHoja.set(item.id, liHoja);
                botonesItem.set(item.id, botonHoja);
            });

            boton.addEventListener('click', () => {
                alternarExpansionArchivo(archivo.ruta);
            });

            filasArchivo.set(archivo.ruta, {
                li,
                boton,
                lista: listaHojasArchivo,
                resumen,
                label: archivo.label,
                hojas: archivo.hojas
            });

            li.append(boton, listaHojasArchivo);
            listaElementos.appendChild(li);
            actualizarResumenArchivo(archivo.ruta);
        });
    }

    // Preselección: la hoja desde la que se abrió el modal, si existe; si no,
    // la primera que ya tenga grupos o la primera de la lista.
    const itemFoco = rutaFoco
        ? itemsVinculables.find(item =>
            item.archivoId === rutaFoco
            && (!hojaFoco || item.hojaId === hojaFoco)
        )
        : null;

    const itemConGrupos = itemsVinculables.find(item =>
        gruposDeHoja(item.archivoId, item.hojaId).size > 0
    );

    itemSeleccionadoId = (itemFoco || itemConGrupos || itemsVinculables[0])?.id || null;

    // Abre el archivo de la hoja preseleccionada (o el único archivo si solo
    // hay uno) para que la selección no quede escondida dentro del acordeón.
    const itemInicial = itemsPorId.get(itemSeleccionadoId);
    if (itemInicial) {
        aplicarExpansionArchivo(itemInicial.archivoId, true);
    } else if (archivosVinculables.length === 1) {
        aplicarExpansionArchivo(archivosVinculables[0].ruta, true);
    }

    colIzquierda.append(tituloIzquierda, buscador, estadoBusqueda, listaElementos);
    colDerecha.append(itemsActuales, tituloDerecha, listaGrupos);
    body.append(colIzquierda, colDerecha);

    // Pie: guardado automático, sin botón "Guardar" que pueda quedar sin pulsar
    const footer = document.createElement('div');
    footer.className = 'link-modal-footer';

    const infoFooter = document.createElement('div');
    infoFooter.className = 'link-modal-footer-info';

    const pista = document.createElement('span');
    pista.className = 'link-modal-hint';
    pista.textContent = 'Los cambios se guardan automáticamente.';

    const estadoLimpieza = document.createElement('span');
    estadoLimpieza.className = 'link-modal-status';
    estadoLimpieza.id = 'vincularEstadoLimpieza';
    estadoLimpieza.setAttribute('role', 'status');
    estadoLimpieza.setAttribute('aria-live', 'polite');

    infoFooter.append(pista, estadoLimpieza);

    const accionesFooter = document.createElement('div');
    accionesFooter.className = 'link-modal-footer-actions';

    // Acción destructiva: elimina todos los pares hoja → grupo.
    const btnDesvincularTodo = document.createElement('button');
    btnDesvincularTodo.type = 'button';
    btnDesvincularTodo.id = 'btnDesvincularTodo';
    btnDesvincularTodo.className = 'link-danger-btn';
    btnDesvincularTodo.textContent = 'Desvincular todos';

    btnDesvincularTodo.addEventListener('click', async () => {
        if (limpiezaEnCurso || !hayVinculacionesHojas()) return;

        const confirmado = await preguntarDialogo(
            '¿Estás seguro de que deseas desvincular todas las hojas? '
                + 'Esta acción no se puede deshacer.',
            {
                title: 'Desvincular todas las hojas',
                kind: 'warning',
                okLabel: 'Desvincular',
                cancelLabel: 'Cancelar'
            }
        );

        if (!confirmado) return;

        limpiezaEnCurso = true;
        estadoLimpieza.textContent = '';
        btnDesvincularTodo.disabled = true;
        btnDesvincularTodo.textContent = 'Desvinculando…';

        try {
            // Estado en memoria: un solo mapa ruta → hoja → grupos.
            estadoApp.vinculacionesHojasGrupos.clear();

            // Se espera la cola para avisar solo cuando el store ya está vacío.
            await persistirVinculaciones();

            // No queda ninguna hoja en edición: el modal vuelve a su estado
            // vacío y el usuario elige una hoja si quiere volver a vincular.
            itemSeleccionadoId = null;
            actualizarPanelVinculaciones();
            refrescarSeleccionItem();
            renderizarGrupos();

            estadoLimpieza.textContent = 'Todas las vinculaciones han sido eliminadas.';
        } catch (error) {
            console.error('No se pudieron desvincular todas las hojas:', error);
            estadoLimpieza.textContent = 'No se pudieron eliminar todas las vinculaciones.';
        } finally {
            limpiezaEnCurso = false;
            btnDesvincularTodo.textContent = 'Desvincular todos';
            actualizarBotonDesvincularTodo();
        }
    });

    const cerrarFooter = document.createElement('button');
    cerrarFooter.type = 'button';
    cerrarFooter.className = 'btn-secondary';
    cerrarFooter.textContent = 'Cerrar';
    cerrarFooter.addEventListener('click', cerrarModalVincular);

    accionesFooter.append(btnDesvincularTodo, cerrarFooter);
    footer.append(infoFooter, accionesFooter);

    modal.append(header, barraAuto, body, footer);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    refrescarSeleccionItem();
    renderizarGrupos();
    actualizarBotonDesvincularTodo();

    // Al abrir desde una hoja concreta, su fila queda visible en la lista.
    if (itemFoco) {
        botonesItem.get(itemSeleccionadoId)?.scrollIntoView({ block: 'nearest' });
    }

    document.addEventListener('keydown', cerrarVinculacionPorEscape);
    cerrarBtn.focus();
}




Object.assign(window, {
    claveHojaVinculacion,
    gruposDeHoja,
    hayVinculacionesHojas,
    asegurarGruposHoja,
    serializarVinculacionesHojas,
    normalizarVinculacionesHojas,
    migrarVinculacionesLegacy,
    cargarVinculaciones,
    persistirVinculaciones,
    alternarVinculacionHoja,
    desvincularHojaDeGrupo,
    quitarGrupoDeVinculaciones,
    depurarVinculacionesDeArchivo,
    multiplicadorSeccionesDeHoja,
    aplicarMultiplicadorHoja,
    actualizarPanelVinculaciones,
    cerrarModalVincular,
    cerrarVinculacionPorEscape,
    ejecutarProcesamientoHojas,
    ejecutarRecalculoTabla,
    aplicarTotalesVinculados,
    obtenerItemsVinculables,
    abrirModalVincular
});

export {
    claveHojaVinculacion,
    gruposDeHoja,
    hayVinculacionesHojas,
    asegurarGruposHoja,
    serializarVinculacionesHojas,
    normalizarVinculacionesHojas,
    migrarVinculacionesLegacy,
    cargarVinculaciones,
    persistirVinculaciones,
    alternarVinculacionHoja,
    desvincularHojaDeGrupo,
    quitarGrupoDeVinculaciones,
    depurarVinculacionesDeArchivo,
    multiplicadorSeccionesDeHoja,
    aplicarMultiplicadorHoja,
    actualizarPanelVinculaciones,
    cerrarModalVincular,
    cerrarVinculacionPorEscape,
    ejecutarProcesamientoHojas,
    ejecutarRecalculoTabla,
    aplicarTotalesVinculados,
    obtenerItemsVinculables,
    abrirModalVincular
};
