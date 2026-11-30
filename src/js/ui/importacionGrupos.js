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

// importacionGrupos

async function importarGruposDesdeExcel() {
    const boton = document.getElementById('btnImportarGruposExcel');
    if (boton?.disabled) return;

    let ruta = '';

    try {
        const seleccion = await abrirDialogo({
            multiple: false,
            filters: [{ name: 'Archivos Excel', extensions: ['xlsx', 'xls'] }]
        });

        ruta = Array.isArray(seleccion) ? seleccion[0] : seleccion;
    } catch (error) {
        console.error('No se pudo abrir el selector de archivos:', error);
        return;
    }

    if (!ruta) return;

    // Asegura que el mapeo de grupos guardado esté cargado antes de importar.
    try {
        await (estadoApp.ajustesCargadosPromise || Promise.resolve());
    } catch (error) {
        console.error('No se pudo cargar el mapeo de grupos antes de importar:', error);
    }

    if (boton) boton.disabled = true;

    try {
        let gruposImportados = [];

        try {
            gruposImportados = await importarGruposExcel({
                ruta,
                sinonimos: estadoApp.mapeoGrupos
            });
        } catch (error) {
            await mensajeDialogo(
                'No se pudieron importar los grupos.\n\n' + String(error),
                { title: 'Importar grupos', kind: 'error' }
            );
            return;
        }

        if (!Array.isArray(gruposImportados) || gruposImportados.length === 0) {
            await mensajeDialogo(
                'El archivo no contiene grupos para importar.',
                { title: 'Importar grupos', kind: 'warning' }
            );
            return;
        }

        let guardados = [];

        try {
            guardados = await obtenerGruposGuardados();
        } catch (error) {
            console.error('No se pudieron leer los grupos existentes:', error);
        }

        const existentes = new Map();

        (Array.isArray(guardados) ? guardados : []).forEach(grupo => {
            const nombre = String(grupo?.nombre ?? '').trim();
            if (!nombre) return;

            existentes.set(claveNombreGrupo(nombre), {
                nombre,
                secciones: Array.isArray(grupo.secciones) ? grupo.secciones : []
            });
        });

        const resumen = {
            creados: 0,
            fusionados: 0,
            reemplazados: 0,
            omitidos: 0,
            fallidos: 0
        };

        for (const grupo of gruposImportados) {
            const nombreImportado = String(grupo?.nombre ?? '').trim();
            if (!nombreImportado) continue;

            const clave = claveNombreGrupo(nombreImportado);
            const existente = existentes.get(clave);
            let secciones = seccionesDesdeImportacion(grupo.secciones);

            if (secciones.length === 0) continue;

            let nombreGuardar = nombreImportado;
            let modo = 'crear';

            if (existente) {
                const decision = await window.preguntarConflictoGrupo(
                    existente.nombre,
                    secciones.length
                );

                if (decision === 'cancelar') {
                    resumen.omitidos++;
                    continue;
                }

                nombreGuardar = existente.nombre;
                modo = decision;

                if (decision === 'fusionar') {
                    secciones = fusionarSecciones(existente.secciones, secciones);
                }
            }

            // Si "Auto-calcular proporciones" está activo, se aplica la misma
            // función del botón "Auto" antes de guardar el grupo. La
            // importación ya calcula proporciones con el mismo algoritmo, así
            // que esto es idempotente y cubre fusiones/reemplazos.
            if (estadoApp.ajustesProcesamiento?.autoCalcularProporciones) {
                try {
                    secciones = await autoAjustarProporciones({ secciones });
                } catch (error) {
                    console.warn(
                        `No se pudieron auto-calcular las proporciones de "${nombreGuardar}":`,
                        error
                    );
                }
            }

            try {
                await guardarGrupo({
                    nombreGrupo: nombreGuardar,
                    secciones
                });

                existentes.set(clave, { nombre: nombreGuardar, secciones });

                if (modo === 'fusionar') resumen.fusionados++;
                else if (modo === 'reemplazar') resumen.reemplazados++;
                else resumen.creados++;
            } catch (error) {
                console.error(`No se pudo guardar el grupo "${nombreGuardar}":`, error);
                resumen.fallidos++;
            }
        }

        await window.cargarGruposGuardados();

        const partes = [];
        if (resumen.creados) {
            partes.push(`${resumen.creados} ${resumen.creados === 1 ? 'grupo creado' : 'grupos creados'}`);
        }
        if (resumen.fusionados) {
            partes.push(`${resumen.fusionados} ${resumen.fusionados === 1 ? 'grupo fusionado' : 'grupos fusionados'}`);
        }
        if (resumen.reemplazados) {
            partes.push(`${resumen.reemplazados} ${resumen.reemplazados === 1 ? 'grupo reemplazado' : 'grupos reemplazados'}`);
        }
        if (resumen.omitidos) {
            partes.push(`${resumen.omitidos} ${resumen.omitidos === 1 ? 'grupo omitido' : 'grupos omitidos'}`);
        }
        if (resumen.fallidos) {
            partes.push(`${resumen.fallidos} ${resumen.fallidos === 1 ? 'grupo con error' : 'grupos con error'}`);
        }

        await mensajeDialogo(
            'Importación completada.\n\n'
                + (partes.length > 0 ? partes.join('\n') : 'No se modificó ningún grupo.'),
            {
                title: 'Importar grupos',
                kind: resumen.fallidos > 0 ? 'warning' : 'info'
            }
        );
    } finally {
        if (boton) boton.disabled = false;
    }
}




Object.assign(window, {
    importarGruposDesdeExcel
});

export {
    importarGruposDesdeExcel
};
