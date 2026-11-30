import {
    estadoApp,
    GRUPOS_POR_PAGINA_POR_DEFECTO,
    GRUPOS_POR_PAGINA_OPCIONES
} from '../core/estado.js';
import { verificarActualizacionManual } from '../core/updater.js';
import {
    abrirCarpetaDatos,
    abrirDialogo,
    asignarCodigos,
    autoAjustarProporciones,
    calcularTotal,
    consolidarEntreArchivos,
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
    procesarHojasExcel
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

// modalAjustes

function columnasExportacionSeleccionadas(valor) {
    const permitidas = new Set(window.COLUMNAS_AJUSTES_EXPORTACION.map(columna => columna.id));
    const origen = Array.isArray(valor)
        ? valor
        : window.AJUSTES_POR_DEFECTO.columnasExportacion;
    const vistos = new Set();
    const lista = [];

    origen.forEach(id => {
        const limpio = String(id ?? '').trim().toLowerCase();
        if (!permitidas.has(limpio) || vistos.has(limpio)) return;

        vistos.add(limpio);
        lista.push(limpio);
    });

    return lista;
}




function normalizarAjustes(valores) {
    const fuente = valores && typeof valores === 'object' ? valores : {};

    return {
        delayAutoprocesadoMs: enteroNoNegativo(
            fuente.delayAutoprocesadoMs,
            window.AJUSTES_POR_DEFECTO.delayAutoprocesadoMs
        ),
        tema: opcionPermitida(fuente.tema, window.TEMAS_AJUSTES, window.AJUSTES_POR_DEFECTO.tema),
        formatoNumeros: opcionPermitida(
            fuente.formatoNumeros,
            window.FORMATOS_NUMEROS_AJUSTES,
            window.AJUSTES_POR_DEFECTO.formatoNumeros
        ),
        incluirColoresExportacion: booleano(
            fuente.incluirColoresExportacion,
            window.AJUSTES_POR_DEFECTO.incluirColoresExportacion
        ),
        columnasExportacion: columnasExportacionSeleccionadas(
            fuente.columnasExportacion
        ),
        ingredientesNoEncontrados: opcionPermitida(
            fuente.ingredientesNoEncontrados,
            window.INGREDIENTES_NO_ENCONTRADOS_AJUSTES,
            window.AJUSTES_POR_DEFECTO.ingredientesNoEncontrados
        ),
        autoCalcularVinculados: (fuente.autoCalcularVinculados ?? true),
        autoCalcularProporciones: (fuente.autoCalcularProporciones ?? true)
    };
}




function normalizarUnidadesMapeo(valor) {
    const origen = Array.isArray(valor) ? valor : [];

    // Primero se recogen los estándares: ninguna variante puede coincidir con
    // la unidad estándar de OTRA fila (sí puede repetir la suya, que es
    // redundante pero se respeta tal como la escribió el usuario).
    const preparadas = [];
    const estandares = new Set();

    origen.forEach(item => {
        if (!item || typeof item !== 'object') return;

        const estandar = normalizarValorLista(item.estandar);
        if (!estandar) return;

        const claveEstandar = estandar.toLowerCase();
        if (estandares.has(claveEstandar)) return;

        estandares.add(claveEstandar);
        preparadas.push({
            estandar,
            claveEstandar,
            variantesOrigen: Array.isArray(item.variantes) ? item.variantes : []
        });
    });

    const variantesUsadas = new Set();

    return preparadas.map(unidad => {
        const variantes = [];

        unidad.variantesOrigen.forEach(variante => {
            const limpia = normalizarValorLista(variante);
            if (!limpia) return;

            const clave = limpia.toLowerCase();
            if (variantesUsadas.has(clave)) return;
            if (estandares.has(clave) && clave !== unidad.claveEstandar) return;

            variantesUsadas.add(clave);
            variantes.push(limpia);
        });

        return { estandar: unidad.estandar, variantes };
    });
}




function normalizarMapeoInsumos(valores) {
    const fuente = valores && typeof valores === 'object' ? valores : {};

    // Mapeo guardado por una versión anterior a las listas dinámicas: las
    // listas nuevas pueden faltar y las viejas pueden estar vacías.
    const esConfigHeredada = !('sinonimosTotal' in fuente);

    // En un mapeo heredado, una lista vacía se completa con el valor
    // recomendado; en uno nuevo, una lista vacía es una elección del usuario.
    const listaConRecomendados = (valor, recomendados) => {
        const lista = listaSinonimos(valor);

        if (esConfigHeredada && lista.length === 0) {
            return listaSinonimos(recomendados);
        }

        return lista;
    };

    // La tabla de unidades puede faltar en un mapeo guardado antes de esta
    // función; un array vacío explícito sí se respeta.
    const sinUnidades = !('unidades' in fuente);

    return {
        sinonimosIngrediente: listaConRecomendados(
            fuente.sinonimosIngrediente,
            window.MAPEO_POR_DEFECTO.sinonimosIngrediente
        ),
        sinonimosUnidad: listaConRecomendados(
            fuente.sinonimosUnidad,
            window.MAPEO_POR_DEFECTO.sinonimosUnidad
        ),
        sinonimosCantidad: listaConRecomendados(
            fuente.sinonimosCantidad,
            window.MAPEO_POR_DEFECTO.sinonimosCantidad
        ),
        sinonimosTotal: listaConRecomendados(
            fuente.sinonimosTotal,
            window.MAPEO_POR_DEFECTO.sinonimosTotal
        ),
        palabrasFilaIgnorada: listaConRecomendados(
            fuente.palabrasFilaIgnorada,
            window.MAPEO_POR_DEFECTO.palabrasFilaIgnorada
        ),
        unidades: sinUnidades
            ? normalizarUnidadesMapeo(window.MAPEO_POR_DEFECTO.unidades)
            : normalizarUnidadesMapeo(fuente.unidades),
        filasCabeceraIgnoradas: enteroNoNegativo(
            fuente.filasCabeceraIgnoradas,
            window.MAPEO_POR_DEFECTO.filasCabeceraIgnoradas
        ),
        filasEscaneoCabecera: enteroNoNegativo(
            fuente.filasEscaneoCabecera,
            window.MAPEO_POR_DEFECTO.filasEscaneoCabecera
        )
    };
}




function normalizarMapeoGrupos(valores) {
    const fuente = valores && typeof valores === 'object' ? valores : {};

    const lista = (valor, recomendados) => {
        if (valor === undefined || valor === null) {
            return listaSinonimos(recomendados);
        }

        return listaSinonimos(valor);
    };

    return {
        codigo: lista(fuente.codigo, window.MAPEO_GRUPOS_POR_DEFECTO.codigo),
        asignatura: lista(fuente.asignatura, window.MAPEO_GRUPOS_POR_DEFECTO.asignatura),
        secciones: lista(fuente.secciones, window.MAPEO_GRUPOS_POR_DEFECTO.secciones),
        alumnos: lista(fuente.alumnos, window.MAPEO_GRUPOS_POR_DEFECTO.alumnos)
    };
}




function faltantesMapeoGrupos(mapeo) {
    const faltantes = [];

    if (!mapeo.codigo.length) faltantes.push('Código');
    if (!mapeo.asignatura.length) faltantes.push('Asignatura');
    if (!mapeo.secciones.length) faltantes.push('Secciones');
    if (!mapeo.alumnos.length) faltantes.push('Alumnos');

    return faltantes;
}




function faltantesMapeoInsumos(mapeo) {
    const faltantes = [];

    if (!mapeo.sinonimosIngrediente.length) {
        faltantes.push('Sinónimos de ingrediente');
    }
    if (!mapeo.sinonimosUnidad.length) {
        faltantes.push('Sinónimos de unidad');
    }
    if (
        !mapeo.sinonimosCantidad.length
        && !mapeo.sinonimosTotal.length
    ) {
        faltantes.push('Sinónimos de cantidad o de total');
    }
    if (mapeo.filasEscaneoCabecera < 1) {
        faltantes.push('Filas a examinar buscando la cabecera (mínimo 1)');
    }

    return faltantes;
}




function aplicarTema(tema) {
    const oscuro = tema === 'oscuro';

    document.body.classList.toggle('modo-oscuro', oscuro);
    document.body.classList.toggle('modo-claro', !oscuro);
    document.documentElement.style.colorScheme = oscuro ? 'dark' : 'light';
}




async function cargarAjustesProcesamiento() {
    const [resultadoAjustes, resultadoMapeo, resultadoMapeoGrupos] =
        await Promise.allSettled([
            obtenerAjustesProcesamiento(),
            obtenerMapeoInsumos(),
            obtenerMapeoGrupos()
        ]);

    if (resultadoAjustes.status === 'fulfilled') {
        estadoApp.ajustesProcesamiento = normalizarAjustes(resultadoAjustes.value);
    } else {
        console.error(
            'No se pudieron leer los ajustes generales:',
            resultadoAjustes.reason
        );
        estadoApp.ajustesProcesamiento = normalizarAjustes(null);
    }

    if (resultadoMapeo.status === 'fulfilled') {
        estadoApp.mapeoInsumos = normalizarMapeoInsumos(resultadoMapeo.value);
    } else {
        console.error(
            'No se pudo leer el mapeo de insumos:',
            resultadoMapeo.reason
        );
        estadoApp.mapeoInsumos = normalizarMapeoInsumos(null);
    }

    if (resultadoMapeoGrupos.status === 'fulfilled') {
        estadoApp.mapeoGrupos = normalizarMapeoGrupos(resultadoMapeoGrupos.value);
    } else {
        console.error(
            'No se pudo leer el mapeo de grupos:',
            resultadoMapeoGrupos.reason
        );
        estadoApp.mapeoGrupos = normalizarMapeoGrupos(null);
    }

    // El tema guardado se aplica en cuanto se conoce, sin esperar al modal.
    aplicarTema(estadoApp.ajustesProcesamiento.tema);
    window.window.reformatearCantidadesTabla();

    return {
        ajustes: estadoApp.ajustesProcesamiento,
        mapeo: estadoApp.mapeoInsumos,
        mapeoGrupos: estadoApp.mapeoGrupos
    };
}




function cerrarAjustesProcesamiento() {
    const overlay = document.getElementById('modalAjustesProcesamiento');
    if (overlay) overlay.remove();

    document.removeEventListener('keydown', cerrarAjustesPorEscape);

    // Si se previsualizó otro tema, formato o vista compacta y no se guardó,
    // la app vuelve al estado persistido.
    if (overlay) {
        estadoApp.formatoNumerosVista = null;
        aplicarTema(estadoApp.ajustesProcesamiento.tema);
        window.window.reformatearCantidadesTabla();
        window.aplicarVistaCompacta(estadoApp.vistaCompactaGuardada);
        window.aplicarGruposPorPagina(estadoApp.gruposPorPaginaGuardado);
    }
}




function cerrarAjustesPorEscape(evento) {
    if (evento.key !== 'Escape') return;
    if (!document.getElementById('modalAjustesProcesamiento')) return;

    evento.stopPropagation();
    cerrarAjustesProcesamiento();
}




function crearCampoAjuste({ id, etiqueta, tipo = 'text', valor = '', pista = '', min, step, placeholder }) {
    const campo = document.createElement('label');
    campo.className = 'settings-field';
    campo.htmlFor = id;

    const label = document.createElement('span');
    label.className = 'settings-label';
    label.textContent = etiqueta;
    campo.appendChild(label);

    const input = document.createElement('input');
    input.id = id;
    input.className = 'settings-input';
    input.type = tipo;
    input.value = valor;

    if (min !== undefined) input.min = String(min);
    if (step !== undefined) input.step = String(step);
    if (placeholder) input.placeholder = placeholder;

    campo.appendChild(input);

    if (pista) {
        const ayuda = document.createElement('span');
        ayuda.className = 'settings-hint';
        ayuda.textContent = pista;
        campo.appendChild(ayuda);
    }

    return campo;
}




function seccionAjustes(titulo, ...contenido) {
    const seccion = document.createElement('div');
    seccion.className = 'settings-section';

    const heading = document.createElement('div');
    heading.className = 'settings-section-title';
    heading.textContent = titulo;

    seccion.append(heading, ...contenido);
    return seccion;
}




function crearSelectAjuste({ id, etiqueta, valor, opciones, pista, onChange }) {
    const campo = document.createElement('label');
    campo.className = 'settings-field';
    campo.htmlFor = id;

    const label = document.createElement('span');
    label.className = 'settings-label';
    label.textContent = etiqueta;
    campo.appendChild(label);

    const select = document.createElement('select');
    select.id = id;
    select.className = 'settings-input settings-select';

    opciones.forEach(opcion => {
        const option = document.createElement('option');
        option.value = opcion.valor;
        option.textContent = opcion.texto;
        select.appendChild(option);
    });

    const disponible = opciones.some(opcion => opcion.valor === valor);
    select.value = disponible ? valor : (opciones[0]?.valor || '');

    if (typeof onChange === 'function') {
        select.addEventListener('change', () => onChange(select.value, select));
    }

    campo.appendChild(select);

    if (pista) {
        const ayuda = document.createElement('span');
        ayuda.className = 'settings-hint';
        ayuda.textContent = pista;
        campo.appendChild(ayuda);
    }

    return campo;
}




function crearCheckboxAjuste({ id, etiqueta, marcado, pista, onChange }) {
    const campo = document.createElement('label');
    campo.className = 'settings-check';
    campo.htmlFor = id;

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = id;
    input.checked = Boolean(marcado);

    if (typeof onChange === 'function') {
        input.addEventListener('change', () => onChange(input.checked, input));
    }

    const texto = document.createElement('span');
    texto.className = 'settings-check-label';
    texto.textContent = etiqueta;

    campo.append(input, texto);

    if (pista) {
        const ayuda = document.createElement('span');
        ayuda.className = 'settings-hint settings-check-hint';
        ayuda.textContent = pista;
        campo.appendChild(ayuda);
    }

    return campo;
}




function crearToggleAjuste({ id, etiqueta, marcado, texto, pista, onChange }) {
    const campo = document.createElement('div');
    campo.className = 'settings-toggle-field';

    const titulo = document.createElement('span');
    titulo.className = 'settings-label';
    titulo.textContent = etiqueta;

    const control = document.createElement('label');
    control.className = 'settings-toggle';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = id;
    input.setAttribute('role', 'switch');
    input.setAttribute('aria-label', etiqueta);
    input.checked = Boolean(marcado);
    input.setAttribute('aria-checked', String(input.checked));

    const track = document.createElement('span');
    track.className = 'settings-toggle-track';
    track.setAttribute('aria-hidden', 'true');

    const thumb = document.createElement('span');
    thumb.className = 'settings-toggle-thumb';
    track.appendChild(thumb);

    const textoControl = document.createElement('span');
    textoControl.className = 'settings-toggle-text';
    textoControl.textContent = texto;

    input.addEventListener('change', () => {
        input.setAttribute('aria-checked', String(input.checked));
        if (typeof onChange === 'function') onChange(input.checked, input);
    });

    control.append(input, track, textoControl);
    campo.append(titulo, control);

    if (pista) {
        const ayuda = document.createElement('span');
        ayuda.className = 'settings-hint';
        ayuda.textContent = pista;
        campo.appendChild(ayuda);
    }

    return campo;
}




function normalizarValorLista(valor) {
    return String(valor ?? '').trim().replace(/\s+/g, ' ');
}




function crearBotonLista(etiqueta, clase, onClick, titulo = etiqueta) {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = clase;
    boton.title = titulo;
    boton.setAttribute('aria-label', titulo);
    boton.textContent = etiqueta;
    boton.addEventListener('click', onClick);
    return boton;
}




function crearEditorListaAjuste({
    id,
    etiqueta,
    valores = [],
    valoresPorDefecto = [],
    placeholder = 'Nuevo valor',
    pista = '',
    requerida = false,
    sinCabecera = false
}) {
    const campo = document.createElement('div');
    campo.className = sinCabecera
        ? 'settings-field settings-list-field settings-list-field-plain'
        : 'settings-field settings-list-field';

    const cabecera = document.createElement('div');
    cabecera.className = 'settings-label-row';

    if (!sinCabecera) {
        const label = document.createElement('span');
        label.className = 'settings-label';
        label.textContent = etiqueta;
        cabecera.appendChild(label);

        // Botón para volver a los valores que antes estaban fijos en el código.
        if (Array.isArray(valoresPorDefecto) && valoresPorDefecto.length > 0) {
            const btnRecomendados = crearBotonLista(
                'Usar recomendados',
                'settings-list-reset',
                () => restaurar()
            );
            btnRecomendados.title = 'Restaura los valores recomendados de esta lista';
            cabecera.appendChild(btnRecomendados);
        }
    }

    // Fuente de verdad para `leerAjustesDesdeModal`.
    const oculto = document.createElement('input');
    oculto.type = 'hidden';
    oculto.id = id;

    const items = document.createElement('div');
    items.className = 'settings-list-items';

    const error = document.createElement('span');
    error.className = 'settings-list-error';
    error.hidden = true;

    const filaAgregar = document.createElement('div');
    filaAgregar.className = 'settings-list-add';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'settings-input';
    input.placeholder = placeholder;
    input.setAttribute('aria-label', `Nuevo valor para ${etiqueta}`);

    const btnAgregar = crearBotonLista(
        '+ Agregar',
        'settings-list-add-btn',
        () => agregar(),
        'Agregar valor'
    );
    filaAgregar.append(input, btnAgregar);

    let lista = listaSinonimos(valores);
    let indiceEnEdicion = null;

    const sincronizar = () => {
        oculto.value = JSON.stringify(lista);
    };

    const mostrarError = (texto) => {
        error.textContent = texto;
        error.hidden = !texto;
    };

    const agregar = () => {
        const limpio = normalizarValorLista(input.value);

        if (!limpio) {
            mostrarError('Escribe un valor antes de agregarlo.');
            input.focus();
            return;
        }

        if (limpio.includes(',')) {
            mostrarError('Cada valor va en su propia fila: no uses comas.');
            input.focus();
            return;
        }

        const duplicado = lista.some(valor => valor.toLowerCase() === limpio.toLowerCase());
        if (duplicado) {
            mostrarError('Ese valor ya existe en la lista.');
            input.focus();
            return;
        }

        lista.push(limpio);
        input.value = '';
        mostrarError('');
        indiceEnEdicion = null;
        render();
        input.focus();
    };

    const render = () => {
        items.innerHTML = '';

        if (lista.length === 0) {
            const vacio = document.createElement('span');
            vacio.className = 'settings-list-empty';
            vacio.textContent = requerida
                ? 'Lista vacía: agrega al menos un valor.'
                : 'Sin valores.';
            items.appendChild(vacio);
        }

        lista.forEach((valor, indice) => {
            const fila = document.createElement('div');
            fila.className = 'settings-list-item';

            if (indiceEnEdicion === indice) {
                const inputEdicion = document.createElement('input');
                inputEdicion.type = 'text';
                inputEdicion.className = 'settings-input settings-list-edit-input';
                inputEdicion.value = valor;
                inputEdicion.setAttribute('aria-label', `Editar ${etiqueta}`);

                const confirmar = () => {
                    const limpio = normalizarValorLista(inputEdicion.value);

                    if (!limpio) {
                        mostrarError('El valor no puede quedar vacío.');
                        inputEdicion.focus();
                        return;
                    }

                    if (limpio.includes(',')) {
                        mostrarError('Cada valor va en su propia fila: no uses comas.');
                        inputEdicion.focus();
                        return;
                    }

                    const duplicado = lista.some(
                        (otro, otroIndice) =>
                            otroIndice !== indice
                            && otro.toLowerCase() === limpio.toLowerCase()
                    );

                    if (duplicado) {
                        mostrarError('Ese valor ya existe en la lista.');
                        inputEdicion.focus();
                        return;
                    }

                    lista[indice] = limpio;
                    indiceEnEdicion = null;
                    mostrarError('');
                    render();
                };

                const cancelar = () => {
                    indiceEnEdicion = null;
                    mostrarError('');
                    render();
                };

                inputEdicion.addEventListener('keydown', (evento) => {
                    // El modal guarda con Enter; aquí se intercepta para
                    // confirmar solo la edición del valor.
                    if (evento.key === 'Enter') {
                        evento.preventDefault();
                        evento.stopPropagation();
                        confirmar();
                    } else if (evento.key === 'Escape') {
                        evento.preventDefault();
                        evento.stopPropagation();
                        cancelar();
                    }
                });

                fila.append(
                    inputEdicion,
                    crearBotonLista('Guardar', 'settings-list-btn settings-list-btn-ok', confirmar),
                    crearBotonLista('Cancelar', 'settings-list-btn', cancelar)
                );

                items.appendChild(fila);
                // El foco se pone después de insertar en el documento.
                queueMicrotask(() => inputEdicion.focus());
                return;
            }

            const valorTexto = document.createElement('span');
            valorTexto.className = 'settings-list-value';
            valorTexto.textContent = valor;
            valorTexto.title = valor;

            fila.append(
                valorTexto,
                crearBotonLista('Editar', 'settings-list-btn', () => {
                    indiceEnEdicion = indice;
                    mostrarError('');
                    render();
                }),
                crearBotonLista(
                    '×',
                    'settings-list-btn settings-list-btn-x settings-list-btn-danger',
                    () => {
                        lista.splice(indice, 1);
                        indiceEnEdicion = null;
                        mostrarError('');
                        render();
                    },
                    `Eliminar "${valor}"`
                )
            );

            items.appendChild(fila);
        });

        sincronizar();
    };

    // Restaura la lista recomendada; la usan el botón de la cabecera y la
    // tabla de pares del "Mapeo de Insumos".
    const restaurar = () => {
        lista = listaSinonimos(valoresPorDefecto);
        indiceEnEdicion = null;
        mostrarError('');
        render();
    };

    input.addEventListener('keydown', (evento) => {
        if (evento.key !== 'Enter') return;

        // Evita que el Enter del modal guarde y cierre mientras se agrega.
        evento.preventDefault();
        evento.stopPropagation();
        agregar();
    });

    const partes = sinCabecera
        ? [oculto, items, filaAgregar, error]
        : [cabecera, oculto, items, filaAgregar, error];
    campo.append(...partes);

    if (pista && !sinCabecera) {
        const ayuda = document.createElement('span');
        ayuda.className = 'settings-hint';
        ayuda.textContent = pista;
        campo.appendChild(ayuda);
    }

    // Permite que "Restablecer todo" vuelva a dibujar la lista.
    estadoApp.editoresListaAjustes.set(id, {
        establecer: (nuevos) => {
            lista = listaSinonimos(nuevos);
            indiceEnEdicion = null;
            mostrarError('');
            render();
        },
        restaurar
    });

    render();
    return campo;
}




function crearTablaParesAjustes(titulo, filas) {
    const seccion = document.createElement('div');
    seccion.className = 'settings-section';

    const heading = document.createElement('div');
    heading.className = 'settings-section-title';
    heading.textContent = titulo;
    seccion.appendChild(heading);

    const tabla = document.createElement('div');
    tabla.className = 'settings-pair-table';

    const cabecera = document.createElement('div');
    cabecera.className = 'settings-pair-head';
    const conceptoHead = document.createElement('span');
    conceptoHead.textContent = 'Concepto';
    const valoresHead = document.createElement('span');
    valoresHead.textContent = 'Sinónimos / variantes';
    cabecera.append(conceptoHead, valoresHead);
    tabla.appendChild(cabecera);

    filas.forEach(fila => {
        const row = document.createElement('div');
        row.className = 'settings-pair-row';

        const concepto = document.createElement('div');
        concepto.className = 'settings-pair-concept';

        const label = document.createElement('span');
        label.className = 'settings-pair-label';
        label.textContent = fila.concepto;
        concepto.appendChild(label);

        if (fila.requerida) {
            const badge = document.createElement('span');
            badge.className = 'settings-pair-requerido';
            badge.textContent = 'obligatorio';
            concepto.appendChild(badge);
        }

        if (fila.pista) {
            const hint = document.createElement('span');
            hint.className = 'settings-pair-hint';
            hint.textContent = fila.pista;
            concepto.appendChild(hint);
        }

        if (Array.isArray(fila.valoresPorDefecto) && fila.valoresPorDefecto.length > 0) {
            const reset = document.createElement('button');
            reset.type = 'button';
            reset.className = 'settings-list-reset';
            reset.textContent = 'Recomendados';
            reset.title = `Restaura los valores recomendados de ${fila.concepto}`;
            reset.addEventListener('click', () => {
                estadoApp.editoresListaAjustes.get(fila.id)?.restaurar();
            });
            concepto.appendChild(reset);
        }

        const editor = crearEditorListaAjuste({
            id: fila.id,
            etiqueta: fila.concepto,
            valores: fila.valores,
            valoresPorDefecto: fila.valoresPorDefecto || [],
            placeholder: fila.placeholder,
            requerida: Boolean(fila.requerida),
            sinCabecera: true
        });

        row.append(concepto, editor);
        tabla.appendChild(row);
    });

    seccion.appendChild(tabla);
    return seccion;
}




function crearEditorUnidadesAjuste({ id, valores = [], valoresPorDefecto = [], pista = '' }) {
    const campo = document.createElement('div');
    campo.className = 'settings-field settings-list-field';

    const cabecera = document.createElement('div');
    cabecera.className = 'settings-label-row';

    const label = document.createElement('span');
    label.className = 'settings-label';
    label.textContent = 'Unidades de medida';
    cabecera.appendChild(label);

    const btnRecomendados = document.createElement('button');
    btnRecomendados.type = 'button';
    btnRecomendados.className = 'settings-list-reset';
    btnRecomendados.textContent = 'Usar recomendados';
    btnRecomendados.title = 'Restaura las equivalencias recomendadas';
    btnRecomendados.addEventListener('click', () => restaurar());
    cabecera.appendChild(btnRecomendados);

    // Fuente de verdad para `leerMapeoDesdeModal`.
    const oculto = document.createElement('input');
    oculto.type = 'hidden';
    oculto.id = id;

    const tabla = document.createElement('div');
    tabla.className = 'settings-pair-table settings-unidades-table';

    const cabeceraTabla = document.createElement('div');
    cabeceraTabla.className = 'settings-pair-head';
    const headEstandar = document.createElement('span');
    headEstandar.textContent = 'Unidad estándar';
    const headVariantes = document.createElement('span');
    headVariantes.textContent = 'Variantes que se unifican';
    cabeceraTabla.append(headEstandar, headVariantes);
    tabla.appendChild(cabeceraTabla);

    const filasEl = document.createElement('div');
    filasEl.className = 'settings-pair-rows';
    tabla.appendChild(filasEl);

    const error = document.createElement('span');
    error.className = 'settings-list-error';
    error.hidden = true;

    const filaAgregar = document.createElement('div');
    filaAgregar.className = 'settings-map-add';

    const inputEstandarNuevo = document.createElement('input');
    inputEstandarNuevo.type = 'text';
    inputEstandarNuevo.className = 'settings-input';
    inputEstandarNuevo.placeholder = 'Nueva unidad estándar (ej. Litro)';
    inputEstandarNuevo.setAttribute('aria-label', 'Nueva unidad estándar');

    const btnAgregarUnidad = crearBotonLista(
        'Agregar unidad',
        'settings-list-add-btn',
        () => agregarUnidad()
    );
    filaAgregar.append(inputEstandarNuevo, btnAgregarUnidad);

    let unidades = normalizarUnidadesMapeo(valores);
    let estandarEnEdicion = null;
    // { unidad, variante } mientras se edita una variante concreta.
    let varianteEnEdicion = null;

    const sincronizar = () => {
        oculto.value = JSON.stringify(unidades);
    };

    const mostrarError = (texto) => {
        error.textContent = texto;
        error.hidden = !texto;
    };

    const clave = (texto) => normalizarValorLista(texto).toLowerCase();

    // Devuelve la unidad que ya usa ese texto (como estándar o variante),
    // ignorando la entrada que se está editando.
    const unidadQueUsa = (texto, ignorar = null) => {
        const buscada = clave(texto);
        if (!buscada) return null;

        for (let indice = 0; indice < unidades.length; indice++) {
            const unidad = unidades[indice];
            const esMismoEstandar = Boolean(
                ignorar && ignorar.unidad === indice && ignorar.esEstandar
            );

            if (!esMismoEstandar && clave(unidad.estandar) === buscada) {
                return unidad;
            }

            for (let v = 0; v < unidad.variantes.length; v++) {
                const esMismaVariante = Boolean(
                    ignorar && ignorar.unidad === indice && ignorar.variante === v
                );
                if (!esMismaVariante && clave(unidad.variantes[v]) === buscada) {
                    return unidad;
                }
            }
        }

        return null;
    };

    const render = () => {
        filasEl.innerHTML = '';

        if (unidades.length === 0) {
            const vacio = document.createElement('div');
            vacio.className = 'settings-pair-row settings-pair-empty';
            vacio.textContent = 'Sin unidades configuradas: se muestran tal como vienen del Excel.';
            filasEl.appendChild(vacio);
        }

        unidades.forEach((unidad, indice) => {
            const fila = document.createElement('div');
            fila.className = 'settings-pair-row';

            // --- Izquierda: unidad estándar ---
            const concepto = document.createElement('div');
            concepto.className = 'settings-pair-concept';

            if (estandarEnEdicion === indice) {
                const inputEstandar = document.createElement('input');
                inputEstandar.type = 'text';
                inputEstandar.className = 'settings-input settings-map-input';
                inputEstandar.value = unidad.estandar;
                inputEstandar.setAttribute('aria-label', 'Editar unidad estándar');

                const confirmar = () => {
                    const valor = normalizarValorLista(inputEstandar.value);

                    if (!valor) {
                        mostrarError('La unidad estándar no puede quedar vacía.');
                        inputEstandar.focus();
                        return;
                    }

                    const dueno = unidadQueUsa(valor, { unidad: indice, esEstandar: true });
                    if (dueno) {
                        mostrarError(`"${valor}" ya está en uso por "${dueno.estandar}".`);
                        inputEstandar.focus();
                        return;
                    }

                    unidades[indice].estandar = valor;
                    estandarEnEdicion = null;
                    mostrarError('');
                    render();
                };

                const cancelar = () => {
                    estandarEnEdicion = null;
                    mostrarError('');
                    render();
                };

                inputEstandar.addEventListener('keydown', (evento) => {
                    if (evento.key === 'Enter') {
                        evento.preventDefault();
                        evento.stopPropagation();
                        confirmar();
                    } else if (evento.key === 'Escape') {
                        evento.preventDefault();
                        evento.stopPropagation();
                        cancelar();
                    }
                });

                concepto.append(
                    inputEstandar,
                    crearBotonLista('Guardar', 'settings-list-btn settings-list-btn-ok', confirmar),
                    crearBotonLista('Cancelar', 'settings-list-btn', cancelar)
                );
                queueMicrotask(() => inputEstandar.focus());
            } else {
                const estandar = document.createElement('span');
                estandar.className = 'settings-pair-label';
                estandar.textContent = unidad.estandar;
                concepto.appendChild(estandar);
                concepto.append(
                    crearBotonLista('Renombrar', 'settings-list-btn', () => {
                        estandarEnEdicion = indice;
                        mostrarError('');
                        render();
                    }),
                    crearBotonLista('Eliminar', 'settings-list-btn settings-list-btn-danger', () => {
                        unidades.splice(indice, 1);
                        estandarEnEdicion = null;
                        varianteEnEdicion = null;
                        mostrarError('');
                        render();
                    })
                );
            }

            // --- Derecha: variantes ---
            const variantesEl = document.createElement('div');
            variantesEl.className = 'settings-unidad-variantes';

            const chips = document.createElement('div');
            chips.className = 'settings-list-items';

            unidad.variantes.forEach((variante, indiceVariante) => {
                const editando = varianteEnEdicion
                    && varianteEnEdicion.unidad === indice
                    && varianteEnEdicion.variante === indiceVariante;

                const chip = document.createElement('div');
                chip.className = 'settings-list-item';

                if (editando) {
                    const inputVariante = document.createElement('input');
                    inputVariante.type = 'text';
                    inputVariante.className = 'settings-input settings-list-edit-input';
                    inputVariante.value = variante;
                    inputVariante.setAttribute('aria-label', 'Editar variante de unidad');

                    const confirmar = () => {
                        const valor = normalizarValorLista(inputVariante.value);

                        if (!valor) {
                            mostrarError('La variante no puede quedar vacía.');
                            inputVariante.focus();
                            return;
                        }

                        const dueno = unidadQueUsa(valor, {
                            unidad: indice,
                            variante: indiceVariante
                        });
                        if (dueno) {
                            mostrarError(`"${valor}" ya está en uso por "${dueno.estandar}".`);
                            inputVariante.focus();
                            return;
                        }

                        unidades[indice].variantes[indiceVariante] = valor;
                        varianteEnEdicion = null;
                        mostrarError('');
                        render();
                    };

                    const cancelar = () => {
                        varianteEnEdicion = null;
                        mostrarError('');
                        render();
                    };

                    inputVariante.addEventListener('keydown', (evento) => {
                        if (evento.key === 'Enter') {
                            evento.preventDefault();
                            evento.stopPropagation();
                            confirmar();
                        } else if (evento.key === 'Escape') {
                            evento.preventDefault();
                            evento.stopPropagation();
                            cancelar();
                        }
                    });

                    chip.append(
                        inputVariante,
                        crearBotonLista('Guardar', 'settings-list-btn settings-list-btn-ok', confirmar),
                        crearBotonLista('Cancelar', 'settings-list-btn', cancelar)
                    );
                    queueMicrotask(() => inputVariante.focus());
                } else {
                    const texto = document.createElement('span');
                    texto.className = 'settings-list-value';
                    texto.textContent = variante;
                    texto.title = variante;

                    chip.append(
                        texto,
                        crearBotonLista('Editar', 'settings-list-btn', () => {
                            varianteEnEdicion = { unidad: indice, variante: indiceVariante };
                            mostrarError('');
                            render();
                        }),
                        crearBotonLista('Eliminar', 'settings-list-btn settings-list-btn-danger', () => {
                            unidades[indice].variantes.splice(indiceVariante, 1);
                            varianteEnEdicion = null;
                            mostrarError('');
                            render();
                        })
                    );
                }

                chips.appendChild(chip);
            });

            const agregarVarianteEl = document.createElement('div');
            agregarVarianteEl.className = 'settings-list-add';

            const inputVarianteNueva = document.createElement('input');
            inputVarianteNueva.type = 'text';
            inputVarianteNueva.className = 'settings-input';
            inputVarianteNueva.placeholder = 'Nueva variante (ej. LT)';
            inputVarianteNueva.setAttribute('aria-label', `Nueva variante para ${unidad.estandar}`);

            const btnAgregarVariante = crearBotonLista(
                'Agregar',
                'settings-list-add-btn',
                () => {
                    const valor = normalizarValorLista(inputVarianteNueva.value);

                    if (!valor) {
                        mostrarError('Escribe una variante antes de agregarla.');
                        inputVarianteNueva.focus();
                        return;
                    }

                    const dueno = unidadQueUsa(valor);
                    if (dueno) {
                        mostrarError(`"${valor}" ya está en uso por "${dueno.estandar}".`);
                        inputVarianteNueva.focus();
                        return;
                    }

                    unidades[indice].variantes.push(valor);
                    inputVarianteNueva.value = '';
                    mostrarError('');
                    render();
                }
            );

            inputVarianteNueva.addEventListener('keydown', (evento) => {
                if (evento.key !== 'Enter') return;
                evento.preventDefault();
                evento.stopPropagation();
                btnAgregarVariante.click();
            });

            agregarVarianteEl.append(inputVarianteNueva, btnAgregarVariante);
            variantesEl.append(chips, agregarVarianteEl);

            fila.append(concepto, variantesEl);
            filasEl.appendChild(fila);
        });

        sincronizar();
    };

    const agregarUnidad = () => {
        const valor = normalizarValorLista(inputEstandarNuevo.value);

        if (!valor) {
            mostrarError('Escribe la unidad estándar.');
            inputEstandarNuevo.focus();
            return;
        }

        const dueno = unidadQueUsa(valor);
        if (dueno) {
            mostrarError(`"${valor}" ya está en uso por "${dueno.estandar}".`);
            inputEstandarNuevo.focus();
            return;
        }

        unidades.push({ estandar: valor, variantes: [] });
        inputEstandarNuevo.value = '';
        mostrarError('');
        render();
    };

    inputEstandarNuevo.addEventListener('keydown', (evento) => {
        if (evento.key !== 'Enter') return;
        evento.preventDefault();
        evento.stopPropagation();
        agregarUnidad();
    });

    const restaurar = () => {
        unidades = normalizarUnidadesMapeo(valoresPorDefecto);
        estandarEnEdicion = null;
        varianteEnEdicion = null;
        mostrarError('');
        render();
    };

    campo.append(cabecera, oculto, tabla, filaAgregar, error);

    if (pista) {
        const ayuda = document.createElement('span');
        ayuda.className = 'settings-hint';
        ayuda.textContent = pista;
        campo.appendChild(ayuda);
    }

    estadoApp.editoresUnidadesAjustes.set(id, {
        establecer: (nuevos) => {
            unidades = normalizarUnidadesMapeo(nuevos);
            estandarEnEdicion = null;
            varianteEnEdicion = null;
            mostrarError('');
            render();
        },
        restaurar
    });

    render();
    return campo;
}




function crearEditorSinonimosGrupo({
    id,
    titulo,
    valores = [],
    valoresPorDefecto = [],
    placeholder = 'Nuevo sinónimo',
    pista = '',
    requerida = false
}) {
    const campo = document.createElement('div');
    campo.className = 'settings-field';

    const cabecera = document.createElement('div');
    cabecera.className = 'settings-label-row';

    const label = document.createElement('span');
    label.className = 'settings-label';
    label.textContent = titulo;
    cabecera.appendChild(label);

    if (Array.isArray(valoresPorDefecto) && valoresPorDefecto.length > 0) {
        const btnRecomendados = crearBotonLista(
            'Usar recomendados',
            'settings-list-reset',
            () => restaurar()
        );
        btnRecomendados.title = `Restaura los sinónimos recomendados de ${titulo}`;
        cabecera.appendChild(btnRecomendados);
    }

    // Fuente de verdad para `leerMapeoGruposDesdeModal`.
    const oculto = document.createElement('input');
    oculto.type = 'hidden';
    oculto.id = id;

    const listaEl = document.createElement('ul');
    listaEl.className = 'settings-sinonimos-grupo';

    const error = document.createElement('span');
    error.className = 'settings-list-error';
    error.hidden = true;

    const filaAgregar = document.createElement('div');
    filaAgregar.className = 'settings-list-add';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'settings-input';
    input.placeholder = placeholder;
    input.setAttribute('aria-label', `Nuevo sinónimo para ${titulo}`);

    const btnAgregar = crearBotonLista(
        '+',
        'settings-list-add-btn settings-list-add-plus',
        () => agregar()
    );
    btnAgregar.title = 'Agregar sinónimo';
    btnAgregar.setAttribute('aria-label', 'Agregar sinónimo');

    filaAgregar.append(input, btnAgregar);

    let lista = listaSinonimos(valores);
    let indiceEnEdicion = null;

    const sincronizar = () => {
        oculto.value = JSON.stringify(lista);
    };

    const mostrarError = (texto) => {
        error.textContent = texto;
        error.hidden = !texto;
    };

    const validar = (valor, indiceIgnorado = -1) => {
        const limpio = normalizarValorLista(valor);

        if (!limpio) {
            return { error: 'El sinónimo no puede quedar vacío.' };
        }

        if (limpio.includes(',')) {
            return { error: 'Cada sinónimo va por separado: no uses comas.' };
        }

        const duplicado = lista.some(
            (otro, indice) =>
                indice !== indiceIgnorado
                && otro.toLowerCase() === limpio.toLowerCase()
        );

        if (duplicado) {
            return { error: 'Ese sinónimo ya existe en la lista.' };
        }

        return { valor: limpio };
    };

    const agregar = () => {
        const resultado = validar(input.value);

        if (resultado.error) {
            mostrarError(resultado.error);
            input.focus();
            return;
        }

        lista.push(resultado.valor);
        input.value = '';
        mostrarError('');
        indiceEnEdicion = null;
        render();
        input.focus();
    };

    const render = () => {
        listaEl.innerHTML = '';

        if (lista.length === 0) {
            const vacio = document.createElement('li');
            vacio.className = 'settings-sinonimos-vacio';
            vacio.textContent = requerida
                ? 'Lista vacía: agrega al menos un sinónimo.'
                : 'Sin sinónimos.';
            listaEl.appendChild(vacio);
        }

        lista.forEach((valor, indice) => {
            const fila = document.createElement('li');
            fila.className = 'settings-sinonimos-item';

            if (indiceEnEdicion === indice) {
                const inputEdicion = document.createElement('input');
                inputEdicion.type = 'text';
                inputEdicion.className = 'settings-input settings-list-edit-input';
                inputEdicion.value = valor;
                inputEdicion.setAttribute('aria-label', `Editar sinónimo de ${titulo}`);

                const confirmar = () => {
                    const resultado = validar(inputEdicion.value, indice);

                    if (resultado.error) {
                        mostrarError(resultado.error);
                        inputEdicion.focus();
                        return;
                    }

                    lista[indice] = resultado.valor;
                    indiceEnEdicion = null;
                    mostrarError('');
                    render();
                };

                const cancelar = () => {
                    indiceEnEdicion = null;
                    mostrarError('');
                    render();
                };

                inputEdicion.addEventListener('keydown', (evento) => {
                    if (evento.key === 'Enter') {
                        evento.preventDefault();
                        evento.stopPropagation();
                        confirmar();
                    } else if (evento.key === 'Escape') {
                        evento.preventDefault();
                        evento.stopPropagation();
                        cancelar();
                    }
                });

                fila.append(
                    inputEdicion,
                    crearBotonLista('Guardar', 'settings-list-btn settings-list-btn-ok', confirmar),
                    crearBotonLista('Cancelar', 'settings-list-btn', cancelar)
                );

                listaEl.appendChild(fila);
                queueMicrotask(() => inputEdicion.focus());
                return;
            }

            const texto = document.createElement('span');
            texto.className = 'settings-sinonimos-texto';
            texto.textContent = valor;
            texto.title = valor;

            const editar = crearBotonLista('Editar', 'settings-sinonimos-editar', () => {
                indiceEnEdicion = indice;
                mostrarError('');
                render();
            });

            const eliminar = document.createElement('button');
            eliminar.type = 'button';
            eliminar.className = 'settings-sinonimos-eliminar';
            eliminar.textContent = '×';
            eliminar.title = 'Eliminar sinónimo';
            eliminar.setAttribute('aria-label', `Eliminar ${valor}`);
            eliminar.addEventListener('click', () => {
                lista.splice(indice, 1);
                indiceEnEdicion = null;
                mostrarError('');
                render();
            });

            fila.append(texto, editar, eliminar);
            listaEl.appendChild(fila);
        });

        sincronizar();
    };

    input.addEventListener('keydown', (evento) => {
        if (evento.key !== 'Enter') return;
        evento.preventDefault();
        evento.stopPropagation();
        agregar();
    });

    const restaurar = () => {
        lista = listaSinonimos(valoresPorDefecto);
        indiceEnEdicion = null;
        mostrarError('');
        render();
    };

    campo.append(cabecera, oculto, listaEl, filaAgregar, error);

    if (pista) {
        const ayuda = document.createElement('span');
        ayuda.className = 'settings-hint';
        ayuda.textContent = pista;
        campo.appendChild(ayuda);
    }

    estadoApp.editoresListaAjustes.set(id, {
        establecer: (nuevos) => {
            lista = listaSinonimos(nuevos);
            indiceEnEdicion = null;
            mostrarError('');
            render();
        },
        restaurar
    });

    render();
    return campo;
}




function valorListaDesdeModal(id) {
    const input = document.getElementById(id);
    if (!input) return [];

    try {
        const valor = JSON.parse(input.value);
        return Array.isArray(valor) ? valor : [];
    } catch (error) {
        console.error(`Lista de ajustes ilegible (${id}):`, error);
        return [];
    }
}




function valorUnidadesDesdeModal(id) {
    const input = document.getElementById(id);
    if (!input) return [];

    try {
        const valor = JSON.parse(input.value);
        return Array.isArray(valor) ? valor : [];
    } catch (error) {
        console.error(`Tabla de unidades ilegible (${id}):`, error);
        return [];
    }
}




function leerAjustesDesdeModal() {
    const columnas = {};

    window.COLUMNAS_AJUSTES_EXPORTACION.forEach(columna => {
        const check = document.getElementById(`ajusteColumna-${columna.id}`);
        columnas[columna.id] = Boolean(check && check.checked);
    });

    return normalizarAjustes({
        delayAutoprocesadoMs: document.getElementById('ajusteDelayMs')?.value,
        tema: document.getElementById('ajusteTema')?.checked ? 'oscuro' : 'claro',
        formatoNumeros: document.getElementById('ajusteFormatoNumeros')?.value,
        incluirColoresExportacion: document.getElementById('ajusteIncluirColores')?.checked,
        columnasExportacion: window.COLUMNAS_AJUSTES_EXPORTACION
            .filter(columna => columnas[columna.id])
            .map(columna => columna.id),
        ingredientesNoEncontrados: document.getElementById('ajusteIngredientesNoEncontrados')?.value,
        autoCalcularVinculados: document.getElementById('ajusteAutoCalcularVinculados')?.checked,
        autoCalcularProporciones: document.getElementById('ajusteAutoCalcularProporciones')?.checked
    });
}




function leerMapeoDesdeModal() {
    return normalizarMapeoInsumos({
        sinonimosIngrediente: valorListaDesdeModal('mapeoSinonimosIngrediente'),
        sinonimosUnidad: valorListaDesdeModal('mapeoSinonimosUnidad'),
        sinonimosCantidad: valorListaDesdeModal('mapeoSinonimosCantidad'),
        sinonimosTotal: valorListaDesdeModal('mapeoSinonimosTotal'),
        palabrasFilaIgnorada: valorListaDesdeModal('mapeoPalabrasFilaIgnorada'),
        unidades: valorUnidadesDesdeModal('mapeoUnidades'),
        filasCabeceraIgnoradas: document.getElementById('mapeoFilasCabecera')?.value,
        filasEscaneoCabecera: document.getElementById('mapeoFilasEscaneo')?.value
    });
}




function leerMapeoGruposDesdeModal() {
    return normalizarMapeoGrupos({
        codigo: valorListaDesdeModal('mapeoGruposCodigo'),
        asignatura: valorListaDesdeModal('mapeoGruposAsignatura'),
        secciones: valorListaDesdeModal('mapeoGruposSecciones'),
        alumnos: valorListaDesdeModal('mapeoGruposAlumnos')
    });
}




function volcarAjustesEnModal() {
    const asignarValor = (id, valor) => {
        const control = document.getElementById(id);
        if (control) control.value = valor;
    };

    const asignarCheck = (id, valor) => {
        const control = document.getElementById(id);
        if (!control) return;

        control.checked = Boolean(valor);
        if (control.getAttribute('role') === 'switch') {
            control.setAttribute('aria-checked', String(Boolean(valor)));
        }
    };

    asignarValor('ajusteDelayMs', String(estadoApp.ajustesProcesamiento.delayAutoprocesadoMs));
    asignarCheck('ajusteTema', estadoApp.ajustesProcesamiento.tema === 'oscuro');
    asignarValor('ajusteFormatoNumeros', estadoApp.ajustesProcesamiento.formatoNumeros);
    asignarCheck('ajusteVistaCompacta', estadoApp.vistaCompactaGuardada);
    asignarValor('ajusteGruposPorPagina', String(estadoApp.gruposPorPaginaGuardado));
    asignarCheck('ajusteIncluirColores', estadoApp.ajustesProcesamiento.incluirColoresExportacion);
    asignarValor(
        'ajusteIngredientesNoEncontrados',
        estadoApp.ajustesProcesamiento.ingredientesNoEncontrados
    );
    asignarCheck(
        'ajusteAutoCalcularVinculados',
        estadoApp.ajustesProcesamiento.autoCalcularVinculados
    );
    asignarCheck(
        'ajusteAutoCalcularProporciones',
        estadoApp.ajustesProcesamiento.autoCalcularProporciones
    );

    window.COLUMNAS_AJUSTES_EXPORTACION.forEach(columna => {
        asignarCheck(
            `ajusteColumna-${columna.id}`,
            estadoApp.ajustesProcesamiento.columnasExportacion.includes(columna.id)
        );
    });
}




function volcarMapeoEnModal() {
    const asignarValor = (id, valor) => {
        const control = document.getElementById(id);
        if (control) control.value = valor;
    };

    const asignarLista = (id, valores) => {
        const editor = estadoApp.editoresListaAjustes.get(id);
        if (editor) editor.establecer(valores);
        else asignarValor(id, JSON.stringify(valores));
    };

    const asignarUnidades = (id, valores) => {
        const editor = estadoApp.editoresUnidadesAjustes.get(id);
        if (editor) editor.establecer(valores);
        else asignarValor(id, JSON.stringify(valores));
    };

    asignarLista('mapeoSinonimosIngrediente', estadoApp.mapeoInsumos.sinonimosIngrediente);
    asignarLista('mapeoSinonimosUnidad', estadoApp.mapeoInsumos.sinonimosUnidad);
    asignarLista('mapeoSinonimosCantidad', estadoApp.mapeoInsumos.sinonimosCantidad);
    asignarLista('mapeoSinonimosTotal', estadoApp.mapeoInsumos.sinonimosTotal);
    asignarLista('mapeoPalabrasFilaIgnorada', estadoApp.mapeoInsumos.palabrasFilaIgnorada);
    asignarUnidades('mapeoUnidades', estadoApp.mapeoInsumos.unidades);
    asignarValor('mapeoFilasCabecera', String(estadoApp.mapeoInsumos.filasCabeceraIgnoradas));
    asignarValor('mapeoFilasEscaneo', String(estadoApp.mapeoInsumos.filasEscaneoCabecera));
}




function volcarMapeoGruposEnModal() {
    const asignarValor = (id, valor) => {
        const control = document.getElementById(id);
        if (control) control.value = valor;
    };

    const asignarLista = (id, valores) => {
        const editor = estadoApp.editoresListaAjustes.get(id);
        if (editor) editor.establecer(valores);
        else asignarValor(id, JSON.stringify(valores));
    };

    asignarLista('mapeoGruposCodigo', estadoApp.mapeoGrupos.codigo);
    asignarLista('mapeoGruposAsignatura', estadoApp.mapeoGrupos.asignatura);
    asignarLista('mapeoGruposSecciones', estadoApp.mapeoGrupos.secciones);
    asignarLista('mapeoGruposAlumnos', estadoApp.mapeoGrupos.alumnos);
}




function crearPestanasAjustes(pestanas) {
    const contenedor = document.createElement('div');
    contenedor.className = 'settings-tabs';

    const barra = document.createElement('div');
    barra.className = 'settings-tabbar';
    barra.setAttribute('role', 'tablist');
    barra.setAttribute('aria-label', 'Secciones de ajustes');

    const cuerpo = document.createElement('div');
    cuerpo.className = 'settings-tabpanels';

    const botones = new Map();
    const paneles = new Map();

    const activar = (id) => {
        botones.forEach((boton, botonId) => {
            const activo = botonId === id;
            boton.classList.toggle('active', activo);
            boton.setAttribute('aria-selected', activo ? 'true' : 'false');
            boton.tabIndex = activo ? 0 : -1;
        });

        paneles.forEach((panel, panelId) => {
            panel.classList.toggle('active', panelId === id);
        });
    };

    pestanas.forEach((pestana, indice) => {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'settings-tab';
        boton.id = `settingsTab-${pestana.id}`;
        boton.setAttribute('role', 'tab');
        boton.setAttribute('aria-controls', `settingsPanel-${pestana.id}`);
        boton.textContent = pestana.etiqueta;

        boton.addEventListener('click', () => activar(pestana.id));

        // Navegación con flechas, como una tablist nativa.
        boton.addEventListener('keydown', (evento) => {
            if (evento.key !== 'ArrowRight' && evento.key !== 'ArrowLeft') return;

            evento.preventDefault();
            const paso = evento.key === 'ArrowRight' ? 1 : -1;
            const destino = (indice + paso + pestanas.length) % pestanas.length;

            activar(pestanas[destino].id);
            botones.get(pestanas[destino].id)?.focus();
        });

        botones.set(pestana.id, boton);
        barra.appendChild(boton);
    });

    pestanas.forEach(pestana => {
        const panel = document.createElement('div');
        panel.className = 'settings-panel';
        panel.id = `settingsPanel-${pestana.id}`;
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', `settingsTab-${pestana.id}`);
        panel.append(...pestana.contenido);

        paneles.set(pestana.id, panel);
        cuerpo.appendChild(panel);
    });

    contenedor.append(barra, cuerpo);

    if (pestanas.length > 0) activar(pestanas[0].id);
    return contenedor;
}




async function abrirCarpetaDatosDesdeModal() {
    try {
        await abrirCarpetaDatos();
    } catch (error) {
        console.error('No se pudo abrir la carpeta de datos:', error);
        await mensajeDialogo(
            'No se pudo abrir la carpeta de datos: ' + error,
            { title: 'Error', kind: 'error' }
        );
    }
}




async function restablecerAjustesDesdeModal() {
    const confirmar = await preguntarDialogo(
        'Se restablecerán todos los ajustes a sus valores por defecto. ¿Continuar?',
        {
            title: 'Restablecer ajustes',
            kind: 'warning',
            okLabel: 'Restablecer',
            cancelLabel: 'Cancelar'
        }
    );

    if (!confirmar) return;

    const ajustesPorDefecto = normalizarAjustes(window.AJUSTES_POR_DEFECTO);
    const mapeoPorDefecto = normalizarMapeoInsumos(window.MAPEO_POR_DEFECTO);
    const mapeoGruposPorDefecto = normalizarMapeoGrupos(window.MAPEO_GRUPOS_POR_DEFECTO);

    try {
        await Promise.all([
            guardarAjustesProcesamiento({ ajustes: ajustesPorDefecto }),
            guardarMapeoInsumos({ mapeo: mapeoPorDefecto }),
            guardarMapeoGrupos({ mapeo: mapeoGruposPorDefecto }),
            guardarVistaCompacta({ activa: false }),
            guardarGruposPorPagina({ cantidad: GRUPOS_POR_PAGINA_POR_DEFECTO })
        ]);

        estadoApp.ajustesProcesamiento = ajustesPorDefecto;
        estadoApp.mapeoInsumos = mapeoPorDefecto;
        estadoApp.mapeoGrupos = mapeoGruposPorDefecto;
        estadoApp.vistaCompactaGuardada = false;
        estadoApp.gruposPorPaginaGuardado = GRUPOS_POR_PAGINA_POR_DEFECTO;
        volcarAjustesEnModal();
        volcarMapeoEnModal();
        volcarMapeoGruposEnModal();

        // El tema, el formato y la vista compacta vuelven con el resto.
        estadoApp.formatoNumerosVista = null;
        aplicarTema(estadoApp.ajustesProcesamiento.tema);
        window.window.reformatearCantidadesTabla();
        window.aplicarVistaCompacta(false);
        window.aplicarGruposPorPagina(GRUPOS_POR_PAGINA_POR_DEFECTO);

        await mensajeDialogo(
            'Los ajustes generales y los mapeos de insumos y grupos volvieron a sus valores por defecto.',
            { title: 'Ajustes restablecidos', kind: 'info' }
        );
    } catch (error) {
        console.error('No se pudieron restablecer los ajustes:', error);
        await mensajeDialogo(
            'No se pudieron restablecer los ajustes: ' + error,
            { title: 'Error', kind: 'error' }
        );
    }
}




async function guardarAjustesDesdeModal() {
    const guardarBtn = document.getElementById('btnGuardarAjustes');
    const nuevosAjustes = leerAjustesDesdeModal();
    const nuevoMapeo = leerMapeoDesdeModal();
    const nuevoMapeoGrupos = leerMapeoGruposDesdeModal();
    const nuevaVistaCompacta = Boolean(
        document.getElementById('ajusteVistaCompacta')?.checked
    );
    const nuevosGruposPorPagina = window.normalizarGruposPorPagina(
        document.getElementById('ajusteGruposPorPagina')?.value
    );

    // Validación en la interfaz con el mismo criterio que el backend, para no
    // guardar un mapeo que luego rompa la lectura de los Excel.
    const faltantes = faltantesMapeoInsumos(nuevoMapeo);
    if (faltantes.length > 0) {
        await mensajeDialogo(
            'No se puede guardar el Mapeo de Insumos porque falta configuración obligatoria:\n\n- '
                + faltantes.join('\n- ')
                + '\n\nAgrega al menos un valor en cada lista.',
            { title: 'Revisa el Mapeo de Insumos', kind: 'warning' }
        );
        return;
    }

    const faltantesGrupos = faltantesMapeoGrupos(nuevoMapeoGrupos);
    if (faltantesGrupos.length > 0) {
        await mensajeDialogo(
            'No se puede guardar el Mapeo de Grupos porque falta configuración obligatoria:\n\n- '
                + faltantesGrupos.join('\n- ')
                + '\n\nAgrega al menos un sinónimo en cada columna.',
            { title: 'Revisa el Mapeo de Grupos', kind: 'warning' }
        );
        return;
    }

    if (guardarBtn) guardarBtn.disabled = true;

    try {
        // Cada configuración se persiste en su propia clave de config.json.
        await Promise.all([
            guardarAjustesProcesamiento({ ajustes: nuevosAjustes }),
            guardarMapeoInsumos({ mapeo: nuevoMapeo }),
            guardarMapeoGrupos({ mapeo: nuevoMapeoGrupos }),
            guardarVistaCompacta({ activa: nuevaVistaCompacta }),
            guardarGruposPorPagina({ cantidad: nuevosGruposPorPagina })
        ]);

        estadoApp.ajustesProcesamiento = nuevosAjustes;
        estadoApp.mapeoInsumos = nuevoMapeo;
        estadoApp.mapeoGrupos = nuevoMapeoGrupos;
        estadoApp.vistaCompactaGuardada = nuevaVistaCompacta;
        estadoApp.gruposPorPaginaGuardado = nuevosGruposPorPagina;

        // Lo previsualizado pasa a ser el estado persistido.
        estadoApp.formatoNumerosVista = null;
        aplicarTema(estadoApp.ajustesProcesamiento.tema);
        window.window.reformatearCantidadesTabla();
        window.aplicarVistaCompacta(estadoApp.vistaCompactaGuardada);

        cerrarAjustesProcesamiento();

        // Las reglas nuevas se aplican de inmediato a lo ya seleccionado.
        if (document.querySelector('.chk-sheet:checked')) {
            window.solicitarProcesamientoHojas({ inmediato: true, silencioso: true });
        }
    } catch (error) {
        console.error('No se pudieron guardar los ajustes o el mapeo:', error);
        if (guardarBtn) guardarBtn.disabled = false;

        await mensajeDialogo(
            'No se pudieron guardar los ajustes: ' + error,
            { title: 'Error', kind: 'error' }
        );
    }
}




async function abrirAjustesProcesamiento() {
    if (document.getElementById('modalAjustesProcesamiento')) return;

    window.window.cerrarMenuContextual();
    window.window.cerrarResumenColores();

    // Espera la carga inicial para mostrar los valores persistidos.
    try {
        await Promise.all([
            estadoApp.ajustesCargadosPromise || Promise.resolve(),
            estadoApp.vistaCompactaCargadaPromise || Promise.resolve(),
            estadoApp.gruposVistaCargadaPromise || Promise.resolve()
        ]);
    } catch (error) {
        console.error('No se pudieron cargar los ajustes antes de abrir el modal:', error);
    }

    if (document.getElementById('modalAjustesProcesamiento')) return;

    const overlay = document.createElement('div');
    overlay.className = 'colors-modal-overlay';
    overlay.id = 'modalAjustesProcesamiento';

    // El cierre por clic fuera solo se dispara si el gesto empezó y terminó
    // sobre el fondo. Así, seleccionar texto dentro de un input y soltar el
    // mouse fuera del modal ya no lo cierra.
    let clicIniciadoEnFondo = false;
    overlay.addEventListener('mousedown', (evento) => {
        clicIniciadoEnFondo = evento.target === overlay;
    });
    overlay.addEventListener('mouseup', (evento) => {
        const cerrar = clicIniciadoEnFondo && evento.target === overlay;
        clicIniciadoEnFondo = false;
        if (cerrar) cerrarAjustesProcesamiento();
    });
    overlay.addEventListener('mouseleave', () => {
        clicIniciadoEnFondo = false;
    });

    const modal = document.createElement('div');
    modal.className = 'colors-modal settings-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'ajustesTitulo');

    // Cabecera
    const header = document.createElement('div');
    header.className = 'colors-modal-header';

    const titulo = document.createElement('div');
    titulo.className = 'colors-modal-title';
    titulo.id = 'ajustesTitulo';
    titulo.textContent = 'Ajustes';

    const subtitulo = document.createElement('span');
    subtitulo.className = 'colors-modal-subtitle';
    subtitulo.textContent = 'Configuración general de la aplicación';
    titulo.appendChild(subtitulo);

    const cerrarBtn = document.createElement('button');
    cerrarBtn.type = 'button';
    cerrarBtn.className = 'colors-modal-close';
    cerrarBtn.title = 'Cerrar';
    cerrarBtn.setAttribute('aria-label', 'Cerrar ajustes');
    cerrarBtn.innerHTML = '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';
    cerrarBtn.addEventListener('click', cerrarAjustesProcesamiento);

    header.append(titulo, cerrarBtn);

    // --- Pestaña "General" (procesamiento + apariencia + datos) ---
    const gridGeneral = document.createElement('div');
    gridGeneral.className = 'settings-grid';
    gridGeneral.append(
        crearCampoAjuste({
            id: 'ajusteDelayMs',
            etiqueta: 'Delay de autoprocesado (ms)',
            tipo: 'number',
            valor: String(estadoApp.ajustesProcesamiento.delayAutoprocesadoMs),
            min: 0,
            step: 100,
            pista: 'Espera antes de procesar automáticamente. Ej: 500.'
        }),
        crearSelectAjuste({
            id: 'ajusteFormatoNumeros',
            etiqueta: 'Formato de números',
            valor: estadoApp.ajustesProcesamiento.formatoNumeros,
            opciones: window.FORMATOS_NUMEROS_AJUSTES,
            pista: 'Solo cambia cómo se ven las cantidades: los cálculos y el Excel siguen usando punto decimal.',
            onChange: (valor) => {
                estadoApp.formatoNumerosVista = valor;
                window.window.reformatearCantidadesTabla();
            }
        })
    );

    // Automatizaciones opcionales: mismo estilo de interruptor que Apariencia.
    const gridAutomatizacion = document.createElement('div');
    gridAutomatizacion.className = 'settings-grid';
    gridAutomatizacion.append(
        crearToggleAjuste({
            id: 'ajusteAutoCalcularVinculados',
            etiqueta: 'Auto-calcular vinculados',
            marcado: estadoApp.ajustesProcesamiento.autoCalcularVinculados,
            texto: 'Activado',
            pista: 'Calcula los totales usando los grupos vinculados a cada hoja de forma automática.'
        }),
        crearToggleAjuste({
            id: 'ajusteAutoCalcularProporciones',
            etiqueta: 'Auto-calcular proporciones',
            marcado: estadoApp.ajustesProcesamiento.autoCalcularProporciones,
            texto: 'Activado',
            pista: 'Aplica automáticamente las proporciones al crear o editar secciones.'
        })
    );

    // Apariencia: interruptores lado a lado.
    const gridApariencia = document.createElement('div');
    gridApariencia.className = 'settings-grid';
    gridApariencia.append(
        crearToggleAjuste({
            id: 'ajusteTema',
            etiqueta: 'Tema',
            marcado: estadoApp.ajustesProcesamiento.tema === 'oscuro',
            texto: 'Modo Oscuro',
            pista: 'Cambia la apariencia general de la aplicación.',
            // Previsualización inmediata; al cerrar sin guardar se revierte.
            onChange: (oscuro) => aplicarTema(oscuro ? 'oscuro' : 'claro')
        }),
        crearToggleAjuste({
            id: 'ajusteVistaCompacta',
            etiqueta: 'Vista compacta de archivos',
            marcado: estadoApp.vistaCompactaActiva,
            texto: 'Activada',
            pista: 'Muestra la lista de archivos en una sola línea, con el nombre truncado.',
            // Previsualización inmediata; al cerrar sin guardar se revierte.
            onChange: (marcado) => window.aplicarVistaCompacta(marcado)
        })
    );

    // Paginación de la lista de grupos. Se ofrece un select porque los tamaños
    // útiles son pocos y así se evita validar números escritos a mano.
    const opcionesGruposPorPagina = GRUPOS_POR_PAGINA_OPCIONES.map(cantidad => ({
        valor: String(cantidad),
        texto: String(cantidad)
    }));

    // Si el store trae un valor fuera de la lista (editado a mano, versión
    // anterior), se añade para no mostrarle al usuario una cantidad distinta
    // de la que realmente usa la lista.
    if (!GRUPOS_POR_PAGINA_OPCIONES.includes(estadoApp.gruposPorPaginaActivo)) {
        opcionesGruposPorPagina.push({
            valor: String(estadoApp.gruposPorPaginaActivo),
            texto: String(estadoApp.gruposPorPaginaActivo)
        });
        opcionesGruposPorPagina.sort((a, b) => Number(a.valor) - Number(b.valor));
    }

    const gridPaginacion = document.createElement('div');
    gridPaginacion.className = 'settings-grid';
    gridPaginacion.append(
        crearSelectAjuste({
            id: 'ajusteGruposPorPagina',
            etiqueta: 'Elementos por página en grupos',
            valor: String(estadoApp.gruposPorPaginaActivo),
            opciones: opcionesGruposPorPagina,
            pista: 'Si hay más grupos que este límite, la lista muestra botones para pasar de página.',
            // Previsualización inmediata; al cerrar sin guardar se revierte.
            onChange: (valor) => window.aplicarGruposPorPagina(valor)
        })
    );

    const accionesActualizacion = document.createElement('div');
    accionesActualizacion.className = 'settings-system-actions';
    accionesActualizacion.style.alignItems = 'center';
    accionesActualizacion.style.gap = '10px';

    const btnBuscarActualizacion = document.createElement('button');
    btnBuscarActualizacion.type = 'button';
    btnBuscarActualizacion.className = 'settings-cancel';
    btnBuscarActualizacion.textContent = 'Buscar actualización';
    btnBuscarActualizacion.title = 'Comprueba si hay una versión nueva de la aplicación';

    btnBuscarActualizacion.addEventListener('click', () => {
        verificarActualizacionManual({
            boton: btnBuscarActualizacion,
            estado: estadoActualizacion
        });
    });

    const estadoActualizacion = document.createElement('span');
    estadoActualizacion.className = 'settings-note';
    estadoActualizacion.style.margin = '0';
    estadoActualizacion.textContent = '';

    accionesActualizacion.append(btnBuscarActualizacion, estadoActualizacion);

    const seccionActualizacion = seccionAjustes(
        'Actualizaciones',
        accionesActualizacion
    );

    const notaGeneral = document.createElement('p');
    notaGeneral.className = 'settings-note';
    notaGeneral.textContent = 'Las reglas de columnas, filtros, cabeceras y unidades están en la pestaña "Mapeo de Insumos".';

    // --- Pestaña "Mapeo de Insumos" ---
    const notaMapeo = document.createElement('p');
    notaMapeo.className = 'settings-note';
    notaMapeo.textContent = 'Estas reglas son las que usa el lector de Excel: definen qué columnas se reconocen, qué filas se descartan y cómo se normalizan los nombres y las unidades de los insumos.';

    const seccionColumnasMapeo = crearTablaParesAjustes(
        'Sinónimos de columnas',
        [
            {
                concepto: 'Ingrediente',
                id: 'mapeoSinonimosIngrediente',
                valores: estadoApp.mapeoInsumos.sinonimosIngrediente,
                valoresPorDefecto: window.MAPEO_POR_DEFECTO.sinonimosIngrediente,
                placeholder: 'ej. producto',
                pista: 'La columna se reconoce si la cabecera contiene alguno de estos valores.',
                requerida: true
            },
            {
                concepto: 'Unidad',
                id: 'mapeoSinonimosUnidad',
                valores: estadoApp.mapeoInsumos.sinonimosUnidad,
                valoresPorDefecto: window.MAPEO_POR_DEFECTO.sinonimosUnidad,
                placeholder: 'ej. medida',
                pista: 'Sinónimos aceptados para la columna de unidad de medida.',
                requerida: true
            },
            {
                concepto: 'Cantidad',
                id: 'mapeoSinonimosCantidad',
                valores: estadoApp.mapeoInsumos.sinonimosCantidad,
                valoresPorDefecto: window.MAPEO_POR_DEFECTO.sinonimosCantidad,
                placeholder: 'ej. cant. / peso / q',
                pista: 'Única lista de cantidad: acepta nombres, prefijos y abreviaturas de la columna.'
            },
            {
                concepto: 'Total',
                id: 'mapeoSinonimosTotal',
                valores: estadoApp.mapeoInsumos.sinonimosTotal,
                valoresPorDefecto: window.MAPEO_POR_DEFECTO.sinonimosTotal,
                placeholder: 'ej. total final',
                pista: 'Columna autoritativa de cantidad total; se compara por igualdad exacta.'
            }
        ]
    );

    const seccionFiltrosMapeo = crearTablaParesAjustes(
        'Filtros de lectura',
        [
            {
                concepto: 'Palabras que descartan filas',
                id: 'mapeoPalabrasFilaIgnorada',
                valores: estadoApp.mapeoInsumos.palabrasFilaIgnorada,
                valoresPorDefecto: window.MAPEO_POR_DEFECTO.palabrasFilaIgnorada,
                placeholder: 'ej. nota',
                pista: 'Filas cuyo nombre contenga estas palabras se omiten (cabeceras repetidas).'
            }
        ]
    );

    const seccionUnidadesMapeo = seccionAjustes(
        'Unificación de unidades de medida',
        crearEditorUnidadesAjuste({
            id: 'mapeoUnidades',
            valores: estadoApp.mapeoInsumos.unidades,
            valoresPorDefecto: window.MAPEO_POR_DEFECTO.unidades,
            pista: 'Cada variante se reemplaza por su unidad estándar antes de consolidar. Solo unifica escrituras: no convierte gramos en kilos.'
        })
    );

    const gridLecturaMapeo = document.createElement('div');
    gridLecturaMapeo.className = 'settings-grid';
    gridLecturaMapeo.append(
        crearCampoAjuste({
            id: 'mapeoFilasCabecera',
            etiqueta: 'Ignorar las primeras N filas',
            tipo: 'number',
            valor: String(estadoApp.mapeoInsumos.filasCabeceraIgnoradas),
            min: 0,
            step: 1,
            pista: 'Filas que se saltean antes de buscar la cabecera.'
        }),
        crearCampoAjuste({
            id: 'mapeoFilasEscaneo',
            etiqueta: 'Filas a examinar buscando la cabecera',
            tipo: 'number',
            valor: String(estadoApp.mapeoInsumos.filasEscaneoCabecera),
            min: 1,
            step: 1,
            pista: 'Cuántas filas se revisan desde el inicio (por defecto 15).'
        })
    );

    const seccionLecturaMapeo = seccionAjustes(
        'Lectura de la cabecera',
        gridLecturaMapeo
    );

    // --- Pestaña "Mapeo de Grupos" ---
    const notaMapeoGrupos = document.createElement('p');
    notaMapeoGrupos.className = 'settings-note';
    notaMapeoGrupos.textContent = 'Estos sinónimos definen qué encabezados del Excel se usan al importar grupos. Se comparan sin distinguir mayúsculas ni tildes.';

    const seccionMapeoGrupos = seccionAjustes(
        'Columnas de importación de grupos',
        crearEditorSinonimosGrupo({
            id: 'mapeoGruposCodigo',
            titulo: 'Columna de Código',
            valores: estadoApp.mapeoGrupos.codigo,
            valoresPorDefecto: window.MAPEO_GRUPOS_POR_DEFECTO.codigo,
            placeholder: 'ej. cod',
            pista: 'Encabezados que identifican la columna del código del grupo.',
            requerida: true
        }),
        crearEditorSinonimosGrupo({
            id: 'mapeoGruposAsignatura',
            titulo: 'Columna de Asignatura',
            valores: estadoApp.mapeoGrupos.asignatura,
            valoresPorDefecto: window.MAPEO_GRUPOS_POR_DEFECTO.asignatura,
            placeholder: 'ej. materia',
            pista: 'Encabezados que identifican la asignatura o materia.',
            requerida: true
        }),
        crearEditorSinonimosGrupo({
            id: 'mapeoGruposSecciones',
            titulo: 'Columna de Secciones',
            valores: estadoApp.mapeoGrupos.secciones,
            valoresPorDefecto: window.MAPEO_GRUPOS_POR_DEFECTO.secciones,
            placeholder: 'ej. seccion',
            pista: 'Encabezados de la cantidad de secciones (por ejemplo "5D / 2V").',
            requerida: true
        }),
        crearEditorSinonimosGrupo({
            id: 'mapeoGruposAlumnos',
            titulo: 'Columna de Alumnos',
            valores: estadoApp.mapeoGrupos.alumnos,
            valoresPorDefecto: window.MAPEO_GRUPOS_POR_DEFECTO.alumnos,
            placeholder: 'ej. estudiantes',
            pista: 'Encabezados de la cantidad de alumnos por sección.',
            requerida: true
        })
    );

    // --- Pestaña "Exportación" ---
    const gridColumnas = document.createElement('div');
    gridColumnas.className = 'settings-check-grid';

    window.COLUMNAS_AJUSTES_EXPORTACION.forEach(columna => {
        gridColumnas.appendChild(crearCheckboxAjuste({
            id: `ajusteColumna-${columna.id}`,
            etiqueta: columna.etiqueta,
            marcado: estadoApp.ajustesProcesamiento.columnasExportacion.includes(columna.id)
        }));
    });

    const seccionColumnas = seccionAjustes(
        'Columnas a exportar',
        gridColumnas
    );

    // --- Pestaña "Sistema" (ahora dentro de General) ---
    const seccionIngredientes = seccionAjustes(
        'Ingredientes no encontrados',
        crearSelectAjuste({
            id: 'ajusteIngredientesNoEncontrados',
            etiqueta: 'Cuando un ingrediente no está en el diccionario',
            valor: estadoApp.ajustesProcesamiento.ingredientesNoEncontrados,
            opciones: window.INGREDIENTES_NO_ENCONTRADOS_AJUSTES,
            pista: 'Define cómo se resuelve un ingrediente sin coincidencia.'
        })
    );

    const accionesSistema = document.createElement('div');
    accionesSistema.className = 'settings-system-actions';

    const btnCarpetaDatos = document.createElement('button');
    btnCarpetaDatos.type = 'button';
    btnCarpetaDatos.className = 'settings-cancel';
    btnCarpetaDatos.textContent = 'Abrir carpeta de datos';
    btnCarpetaDatos.title = 'Abre en el explorador la carpeta donde se guardan los datos de la aplicación';
    btnCarpetaDatos.addEventListener('click', abrirCarpetaDatosDesdeModal);

    const btnRestablecer = document.createElement('button');
    btnRestablecer.type = 'button';
    btnRestablecer.className = 'settings-danger';
    btnRestablecer.textContent = 'Restablecer todo';
    btnRestablecer.title = 'Vuelve todos los ajustes a sus valores por defecto';
    btnRestablecer.addEventListener('click', restablecerAjustesDesdeModal);

    accionesSistema.append(btnCarpetaDatos, btnRestablecer);

    const seccionDatos = seccionAjustes(
        'Datos de la aplicación',
        accionesSistema
    );

    // Cuerpo: aviso global + pestañas con scroll interno propio.
    const body = document.createElement('div');
    body.className = 'settings-body';

    const aviso = document.createElement('p');
    aviso.className = 'settings-note';
    aviso.textContent = 'Los ajustes generales, el mapeo de insumos y el mapeo de grupos se guardan de forma independiente.';

    const pestanas = crearPestanasAjustes([
        {
            id: 'general',
            etiqueta: 'General',
            contenido: [gridGeneral, gridAutomatizacion, gridApariencia, gridPaginacion, seccionIngredientes, seccionDatos, seccionActualizacion, notaGeneral]
        },
        {
            id: 'mapeo',
            etiqueta: 'Mapeo de Insumos',
            contenido: [
                notaMapeo,
                seccionColumnasMapeo,
                seccionFiltrosMapeo,
                seccionUnidadesMapeo,
                seccionLecturaMapeo
            ]
        },
        {
            id: 'mapeoGrupos',
            etiqueta: 'Mapeo de Grupos',
            contenido: [notaMapeoGrupos, seccionMapeoGrupos]
        },
        {
            id: 'exportacion',
            etiqueta: 'Exportación',
            contenido: [
                crearCheckboxAjuste({
                    id: 'ajusteIncluirColores',
                    etiqueta: 'Incluir colores en exportación',
                    marcado: estadoApp.ajustesProcesamiento.incluirColoresExportacion,
                    pista: 'Mantiene el color de cada fila en el Excel y en el PDF.'
                }),
                seccionColumnas
            ]
        }
    ]);

    body.append(aviso, pestanas);

    // Pie con la pista de persistencia y las acciones
    const footer = document.createElement('div');
    footer.className = 'link-modal-footer';

    const pista = document.createElement('span');
    pista.className = 'link-modal-hint';
    pista.textContent = 'Los cambios se guardarán al confirmar.';

    const acciones = document.createElement('div');
    acciones.className = 'settings-actions';

    const cancelar = document.createElement('button');
    cancelar.type = 'button';
    cancelar.className = 'settings-cancel';
    cancelar.textContent = 'Cancelar';
    cancelar.addEventListener('click', cerrarAjustesProcesamiento);

    const guardar = document.createElement('button');
    guardar.type = 'button';
    guardar.className = 'settings-save';
    guardar.id = 'btnGuardarAjustes';
    guardar.textContent = 'Guardar';
    guardar.addEventListener('click', guardarAjustesDesdeModal);

    acciones.append(cancelar, guardar);
    footer.append(pista, acciones);

    // Enter en cualquiera de los campos también guarda.
    modal.addEventListener('keydown', (evento) => {
        if (evento.key !== 'Enter' || !(evento.target instanceof HTMLInputElement)) return;
        evento.preventDefault();
        guardarAjustesDesdeModal();
    });

    modal.append(header, body, footer);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    document.addEventListener('keydown', cerrarAjustesPorEscape);
    cerrarBtn.focus();
}




Object.assign(window, {
    columnasExportacionSeleccionadas,
    normalizarAjustes,
    normalizarUnidadesMapeo,
    normalizarMapeoInsumos,
    normalizarMapeoGrupos,
    faltantesMapeoGrupos,
    faltantesMapeoInsumos,
    aplicarTema,
    cargarAjustesProcesamiento,
    cerrarAjustesProcesamiento,
    cerrarAjustesPorEscape,
    crearCampoAjuste,
    seccionAjustes,
    crearSelectAjuste,
    crearCheckboxAjuste,
    crearToggleAjuste,
    normalizarValorLista,
    crearBotonLista,
    crearEditorListaAjuste,
    crearTablaParesAjustes,
    crearEditorUnidadesAjuste,
    crearEditorSinonimosGrupo,
    valorListaDesdeModal,
    valorUnidadesDesdeModal,
    leerAjustesDesdeModal,
    leerMapeoDesdeModal,
    leerMapeoGruposDesdeModal,
    volcarAjustesEnModal,
    volcarMapeoEnModal,
    volcarMapeoGruposEnModal,
    crearPestanasAjustes,
    abrirCarpetaDatosDesdeModal,
    restablecerAjustesDesdeModal,
    guardarAjustesDesdeModal,
    abrirAjustesProcesamiento
});

export {
    columnasExportacionSeleccionadas,
    normalizarAjustes,
    normalizarUnidadesMapeo,
    normalizarMapeoInsumos,
    normalizarMapeoGrupos,
    faltantesMapeoGrupos,
    faltantesMapeoInsumos,
    aplicarTema,
    cargarAjustesProcesamiento,
    cerrarAjustesProcesamiento,
    cerrarAjustesPorEscape,
    crearCampoAjuste,
    seccionAjustes,
    crearSelectAjuste,
    crearCheckboxAjuste,
    crearToggleAjuste,
    normalizarValorLista,
    crearBotonLista,
    crearEditorListaAjuste,
    crearTablaParesAjustes,
    crearEditorUnidadesAjuste,
    crearEditorSinonimosGrupo,
    valorListaDesdeModal,
    valorUnidadesDesdeModal,
    leerAjustesDesdeModal,
    leerMapeoDesdeModal,
    leerMapeoGruposDesdeModal,
    volcarAjustesEnModal,
    volcarMapeoEnModal,
    volcarMapeoGruposEnModal,
    crearPestanasAjustes,
    abrirCarpetaDatosDesdeModal,
    restablecerAjustesDesdeModal,
    guardarAjustesDesdeModal,
    abrirAjustesProcesamiento
};
