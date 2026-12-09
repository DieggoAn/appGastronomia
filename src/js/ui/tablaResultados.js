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
    normalizarBusqueda,
    normalizarTextoSimilitud,
    normalizarUnidadMedida,
    opcionPermitida,
    seccionesDesdeImportacion,
    textoNumeroExportacion
} from '../utils/helpers.js';
import { mostrarToast } from '../utils/toast.js';

// Lógica de la tabla de resultados extraída de main.js.
// Las funciones que siguen en main.js se invocan vía `window.*`.

function abrirMenuColores(x, y, idFila, filaOrigen = null, idsColor = [idFila]) {
    const menu = document.createElement('div');
    menu.id = 'menuColores';
    menu.classList.add('context-menu-colores');

    const grid = document.createElement('div');
    grid.className = 'color-grid';

    window.COLORES_INGREDIENTE.forEach(({ id, valor }) => {
        const swatch = document.createElement('button');
        swatch.type = 'button';
        swatch.className = 'color-swatch';
        swatch.style.background = valor;
        swatch.title = id;
        swatch.setAttribute('aria-label', `Color ${id}`);

        swatch.addEventListener('click', () => {
            cerrarMenuContextual();
            window.guardarColorFilas(idsColor, id);
        });

        grid.appendChild(swatch);
    });

    menu.appendChild(grid);

    const quitar = document.createElement('button');
    quitar.type = 'button';
    quitar.className = 'context-menu-item danger';
    quitar.textContent = 'Quitar color';

    quitar.addEventListener('click', () => {
        cerrarMenuContextual();
        quitarColorFilas(idsColor);
    });

    menu.appendChild(quitar);

    // Restaurar la cantidad leída del Excel (solo si se editó a mano)
    const ingrediente = ingredientePorIdFila(idFila);
    const modificada = Boolean(ingrediente?.modificadoManualmente);

    const separador = document.createElement('div');
    separador.className = 'context-menu-separator';
    menu.appendChild(separador);

    const restaurar = document.createElement('button');
    restaurar.type = 'button';
    restaurar.className = 'context-menu-item';
    restaurar.textContent = 'Restaurar valor original';
    restaurar.title = modificada
        ? `Volver a la cantidad leída del Excel (${formatearCantidad(ingrediente.cantidadOriginal)})`
        : 'La cantidad de esta fila no se ha modificado';

    if (!modificada) {
        restaurar.classList.add('is-disabled');
        restaurar.disabled = true;
    }

    restaurar.addEventListener('click', () => {
        cerrarMenuContextual();
        restaurarCantidadOriginal(idFila);
    });

    menu.appendChild(restaurar);

    // Restaurar el total derivado (solo si se editó a mano)
    const totalModificado = Boolean(ingrediente?.totalModificadoManualmente);

    const restaurarTotal = document.createElement('button');
    restaurarTotal.type = 'button';
    restaurarTotal.className = 'context-menu-item';
    restaurarTotal.textContent = 'Restaurar Total Original';
    restaurarTotal.title = totalModificado
        ? 'Quitar el total manual y recalcularlo con las proporciones'
        : 'El total de esta fila no se ha modificado';

    if (!totalModificado) {
        restaurarTotal.classList.add('is-disabled');
        restaurarTotal.disabled = true;
    }

    restaurarTotal.addEventListener('click', () => {
        cerrarMenuContextual();
        restaurarTotalOriginal(idFila);
    });

    menu.appendChild(restaurarTotal);

    mostrarMenuContextual(menu, x, y, filaOrigen);
}



function abrirMenuContextual(x, y, opciones, targetElement = null) {
    const menu = document.createElement('div');
    menu.id = 'menuContextual';

    opciones.forEach(opcion => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'context-menu-item' + (opcion.danger ? ' danger' : '');

        if (opcion.disabled) {
            item.classList.add('is-disabled');
            item.disabled = true;
            if (opcion.title) item.title = opcion.title;
        }

        if (opcion.icon) {
            const icono = document.createElement('span');
            icono.className = 'context-menu-icon';
            icono.innerHTML = opcion.icon; // marcado SVG

            const texto = document.createElement('span');
            texto.textContent = opcion.label;

            item.append(icono, texto);
        } else {
            item.textContent = opcion.label;
        }

        const submenu = Array.isArray(opcion.submenu) ? opcion.submenu : null;

        if (submenu && submenu.length > 0) {
            item.classList.add('has-submenu');

            const flecha = document.createElement('span');
            flecha.className = 'context-menu-arrow';
            flecha.innerHTML = '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
            item.appendChild(flecha);

            // El panel cuelga del mismo contenedor posicionado, así el layout
            // del menú no se desplaza al abrir/cerrar.
            const fila = document.createElement('div');
            fila.className = 'context-menu-sub';

            const panel = document.createElement('div');
            panel.className = 'context-submenu';

            submenu.forEach(subopcion => {
                const subItem = document.createElement('button');
                subItem.type = 'button';
                subItem.className = 'context-menu-item' + (subopcion.danger ? ' danger' : '');
                subItem.textContent = subopcion.label;

                subItem.addEventListener('click', (eventoSub) => {
                    // Evita que el clic llegue al documento y cierre antes de tiempo
                    eventoSub.stopPropagation();
                    cerrarMenuContextual();
                    if (typeof subopcion.onClick === 'function') subopcion.onClick();
                });

                panel.appendChild(subItem);
            });

            fila.append(item, panel);
            menu.appendChild(fila);
            return;
        }

        item.addEventListener('click', () => {
            cerrarMenuContextual();
            if (typeof opcion.onClick === 'function') opcion.onClick();
        });

        menu.appendChild(item);
    });

    // Apertura del submenú: al pasar el ratón y también con clic (táctil)
    menu.querySelectorAll('.context-menu-sub').forEach(fila => {
        const panel = fila.querySelector('.context-submenu');
        const disparador = fila.querySelector('.context-menu-item');
        if (!panel || !disparador || disparador.disabled) return;

        const abrir = () => {
            fila.classList.add('submenu-open');

            // Si el panel se sale por la derecha, se voltea a la izquierda
            fila.classList.remove('submenu-left');
            if (panel.getBoundingClientRect().right > window.innerWidth - 4) {
                fila.classList.add('submenu-left');
            }
        };

        const cerrar = () => fila.classList.remove('submenu-open');

        fila.addEventListener('mouseenter', abrir);
        fila.addEventListener('mouseleave', cerrar);

        disparador.addEventListener('click', (evento) => {
            evento.stopPropagation(); // no cierra el menú principal
            if (fila.classList.contains('submenu-open')) {
                cerrar();
            } else {
                abrir();
            }
        });
    });

    mostrarMenuContextual(menu, x, y, targetElement);
}



function abrirMenuFiltroColor() {
    // Segundo clic sobre el botón: cierra (comportamiento toggle)
    if (estadoApp.menuFiltroColor) {
        cerrarMenuFiltroColor();
        return;
    }

    const boton = document.getElementById('btnFiltrarColor');
    if (!boton) return;

    const menu = document.createElement('div');
    menu.id = 'colorFilterMenu';
    menu.className = 'color-filter-menu';
    menu.setAttribute('role', 'group');
    menu.setAttribute('aria-label', 'Filtrar filas por color');

    const titulo = document.createElement('div');
    titulo.className = 'color-filter-heading';
    titulo.textContent = 'Mostrar filas de:';
    menu.appendChild(titulo);

    const conteo = contarFilasPorColor(document.getElementById('tablaConsolidadaBody'));

    // Un checkbox por color
    window.COLORES_INGREDIENTE.forEach(({ id, valor }) => {
        menu.appendChild(crearOpcionFiltroColor(id, nombreColor(id), valor, conteo.get(id) || 0));
    });

    // Checkbox extra: filas sin pintar
    menu.appendChild(
        crearOpcionFiltroColor(window.FILTRO_SIN_COLOR, 'Sin color', null, conteo.get(window.FILTRO_SIN_COLOR) || 0)
    );

    const separador = document.createElement('div');
    separador.className = 'color-filter-separator';
    menu.appendChild(separador);

    // Acciones: no cierran el menú, el filtro se aplica al instante
    const acciones = document.createElement('div');
    acciones.className = 'color-filter-actions';

    const seleccionarTodo = document.createElement('button');
    seleccionarTodo.type = 'button';
    seleccionarTodo.className = 'color-filter-action';
    seleccionarTodo.textContent = 'Seleccionar todo';
    seleccionarTodo.addEventListener('click', seleccionarTodoElFiltroColor);

    const limpiar = document.createElement('button');
    limpiar.type = 'button';
    limpiar.className = 'color-filter-action color-filter-clear';
    limpiar.disabled = estadoApp.coloresFiltroActivos.size === 0;
    limpiar.textContent = 'Limpiar';
    limpiar.addEventListener('click', quitarFiltroColor);

    acciones.append(seleccionarTodo, limpiar);
    menu.appendChild(acciones);

    const cerrar = document.createElement('button');
    cerrar.type = 'button';
    cerrar.className = 'color-filter-close';
    cerrar.textContent = 'Cerrar';
    cerrar.addEventListener('click', cerrarMenuFiltroColor);
    menu.appendChild(cerrar);

    document.body.appendChild(menu);
    estadoApp.menuFiltroColor = menu;

    // Posicionado bajo el botón, alineado a su borde derecho y ajustado
    // al viewport (igual que los menús contextuales de la app).
    const margen = 6;
    const rect = boton.getBoundingClientRect();
    const ancho = menu.offsetWidth;
    const alto = menu.offsetHeight;

    const izquierda = Math.max(
        margen,
        Math.min(rect.right - ancho, window.innerWidth - ancho - margen)
    );

    let arriba = rect.bottom + 6;
    if (arriba + alto > window.innerHeight - margen) {
        arriba = Math.max(margen, rect.top - alto - 6);
    }

    menu.style.left = `${izquierda}px`;
    menu.style.top = `${arriba}px`;

    boton.setAttribute('aria-expanded', 'true');
    boton.classList.add('is-open');
}



function abrirResumenColores() {
    cerrarResumenColores();

    const filasPorColor = obtenerFilasPorColor();

    const overlay = document.createElement('div');
    overlay.className = 'colors-modal-overlay';
    overlay.id = 'modalResumenColores';
    overlay.addEventListener('click', (evento) => {
        if (evento.target === overlay) cerrarResumenColores();
    });

    const modal = document.createElement('div');
    modal.className = 'colors-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'coloresResumenTitulo');

    // Cabecera
    const header = document.createElement('div');
    header.className = 'colors-modal-header';

    const titulo = document.createElement('div');
    titulo.className = 'colors-modal-title';
    titulo.id = 'coloresResumenTitulo';
    titulo.textContent = 'Resumen de colores';

    const subtitulo = document.createElement('span');
    subtitulo.className = 'colors-modal-subtitle';
    subtitulo.textContent = 'Colores asignados';
    titulo.appendChild(subtitulo);

    const cerrarBtn = document.createElement('button');
    cerrarBtn.type = 'button';
    cerrarBtn.className = 'colors-modal-close';
    cerrarBtn.title = 'Cerrar';
    cerrarBtn.setAttribute('aria-label', 'Cerrar resumen de colores');
    cerrarBtn.innerHTML = '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';
    cerrarBtn.addEventListener('click', cerrarResumenColores);

    header.append(titulo, cerrarBtn);

    // Cuerpo en dos columnas
    const body = document.createElement('div');
    body.className = 'colors-modal-body';

    const colIzquierda = document.createElement('div');
    colIzquierda.className = 'colors-picker-column';

    const tituloIzquierda = document.createElement('div');
    tituloIzquierda.className = 'colors-picker-heading';
    tituloIzquierda.textContent = 'Colores';

    const listaColores = document.createElement('ul');
    listaColores.className = 'colors-picker-list';

    const colDerecha = document.createElement('div');
    colDerecha.className = 'colors-picker-column';

    const tituloDerecha = document.createElement('div');
    tituloDerecha.className = 'colors-picker-heading';

    const listaFilas = document.createElement('ul');
    listaFilas.className = 'colors-picker-rows';

    // Botones de color (izquierda)
    const botonesColor = new Map();

    window.COLORES_INGREDIENTE.forEach(color => {
        const filas = filasPorColor.get(color.id);

        const li = document.createElement('li');

        const boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'colors-picker-color';

        const swatch = document.createElement('span');
        swatch.className = 'colors-picker-swatch';
        swatch.style.background = color.valor;

        const nombreColor = document.createElement('span');
        nombreColor.className = 'colors-picker-name';
        nombreColor.textContent = color.id.charAt(0).toUpperCase() + color.id.slice(1);

        const contador = document.createElement('span');
        contador.className = 'colors-picker-count';
        contador.textContent = String(filas.length);

        boton.append(swatch, nombreColor, contador);

        boton.addEventListener('click', () => {
            colorSeleccionado = color.id;
            pintarResumen();
        });

        li.appendChild(boton);
        listaColores.appendChild(li);
        botonesColor.set(color.id, boton);
    });

    // Selección inicial: primer color con filas asignadas
    let colorSeleccionado = window.COLORES_INGREDIENTE
        .map(color => color.id)
        .find(id => filasPorColor.get(id).length > 0) || window.COLORES_INGREDIENTE[0].id;

    function pintarResumen() {
        // Se recalcula en cada refresco para reflejar los cambios del DOM/estado
        const filasActuales = obtenerFilasPorColor();

        botonesColor.forEach((boton, id) => {
            const activo = id === colorSeleccionado;
            boton.classList.toggle('active', activo);
            boton.setAttribute('aria-pressed', activo ? 'true' : 'false');

            const contador = boton.querySelector('.colors-picker-count');
            if (contador) {
                contador.textContent = String((filasActuales.get(id) || []).length);
            }
        });

        const color = window.COLORES_INGREDIENTE.find(c => c.id === colorSeleccionado);
        tituloDerecha.textContent = `Filas con color ${color.id}`;

        listaFilas.innerHTML = '';

        const filas = filasActuales.get(colorSeleccionado) || [];

        if (filas.length === 0) {
            const vacio = document.createElement('li');
            vacio.className = 'colors-picker-empty';
            vacio.textContent = 'Sin filas asignadas a este color.';
            listaFilas.appendChild(vacio);
            return;
        }

        filas.forEach(({ idFila, etiqueta }) => {
            const li = document.createElement('li');
            li.className = 'colors-picker-row';

            const texto = document.createElement('span');
            texto.className = 'colors-picker-row-label';
            texto.textContent = etiqueta;

            // Quitar color: sin confirmación (es reversible volviendo a pintar)
            const quitar = document.createElement('button');
            quitar.type = 'button';
            quitar.className = 'colors-picker-remove';
            quitar.title = 'Quitar color';
            quitar.setAttribute('aria-label', `Quitar color a ${etiqueta}`);
            quitar.innerHTML = '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';

            quitar.addEventListener('click', () => {
                // Memoria + DOM de la tabla central + store
                quitarColorFila(idFila);
                // Refresca contadores y lista (la fila desaparece del panel)
                pintarResumen();
            });

            li.append(texto, quitar);
            listaFilas.appendChild(li);
        });
    }

    // TODO: en una futura iteración, permitir reasignar colores en lote o
    // filtrar la tabla desde este panel.

    colIzquierda.append(tituloIzquierda, listaColores);
    colDerecha.append(tituloDerecha, listaFilas);
    body.append(colIzquierda, colDerecha);
    modal.append(header, body);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    pintarResumen();

    document.addEventListener('keydown', cerrarResumenPorEscape);
    cerrarBtn.focus();
}



function actualizarAvisoFiltroVacio(tbody, hayFiltro, visibles, mensaje) {
    tbody.querySelectorAll('tr.fila-vacia-filtro').forEach(fila => fila.remove());

    if (!hayFiltro || visibles > 0) return;

    const tr = document.createElement('tr');
    tr.className = 'fila-vacia-filtro';

    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'fila-vacia-filtro-celda';
    td.textContent = mensaje || 'Ninguna fila coincide con los colores seleccionados.';

    tr.appendChild(td);
    tbody.appendChild(tr);
}



function actualizarDireccionAutoScroll(estado, clientY) {
    if (!estado.contenedorScroll || !estado.rectScroll) return;

    const margen = 24;
    const rect = estado.rectScroll;

    if (clientY < rect.top + margen) estado.direccionScroll = -1;
    else if (clientY > rect.bottom - margen) estado.direccionScroll = 1;
    else estado.direccionScroll = 0;

    if (estado.direccionScroll && estadoApp.frameAutoScrollFilas === null) {
        estadoApp.frameAutoScrollFilas = requestAnimationFrame(pasoAutoScrollFilas);
    }
}



function actualizarIndicadorFiltroColor() {
    const boton = document.getElementById('btnFiltrarColor');
    const etiqueta = document.getElementById('filtrarColorLabel');
    const badge = document.getElementById('filtrarColorBadge');
    if (!boton || !etiqueta) return;

    const total = estadoApp.coloresFiltroActivos.size;

    boton.classList.toggle('is-active', total > 0);
    boton.title = total > 0
        ? `Mostrando: ${describirFiltroColor()}. Clic para cambiar el filtro.`
        : 'Mostrar las filas de uno o varios colores';
    etiqueta.textContent = total > 0 ? `Filtro (${total})` : 'Filtrar por color';

    if (badge) {
        badge.hidden = total === 0;
        badge.textContent = String(total);
    }
}



function actualizarIndicadorHojasProcesadas(cantidad) {
    const indicador = document.getElementById('hojasProcesadas');
    if (!indicador) return;

    const total = Math.max(0, Math.trunc(Number(cantidad) || 0));
    indicador.textContent = total === 1
        ? '1 hoja procesada'
        : `${total} hojas procesadas`;
    indicador.classList.toggle('destacado', total > 0);
}



function actualizarTotalTrasCambioCantidad(ingrediente) {
    const teniaTotalManual = Boolean(ingrediente?.totalModificadoManualmente);

    if (!ingrediente) return;

    if (teniaTotalManual) {
        ingrediente.totalModificadoManualmente = false;
    }

    // Sin un total previo y sin edición manual no hay nada que recalcular.
    if (!teniaTotalManual && ingrediente.cantidad_total === undefined) return;

    const factor = factorConocido(ingrediente);

    if (factor !== null && Number.isFinite(factor)) {
        ingrediente.cantidad_total = (Number(ingrediente.cantidad) || 0) * factor;
    } else if (teniaTotalManual) {
        delete ingrediente.cantidad_total;
    } else {
        return;
    }

    pintarTotalFila(ingrediente);
}



function actualizarTotalesCalculados(calculados) {
    calculados.forEach(item => {
        const estado = ingredientePorIdFila(pkColorFila(item));
        if (!estado) return;

        const base = Number(item.cantidad) || 0;
        estado.factorTotal = base > 0 ? Number(item.cantidad_total) / base : null;

        // Un total fijado a mano no se sobrescribe.
        if (estado.totalModificadoManualmente) return;

        estado.cantidad_total = item.cantidad_total;
        pintarTotalFila(estado);
    });
}



function agruparEntero(numero, separadorMiles) {
    const signo = numero < 0 ? '-' : '';
    const digitos = String(Math.abs(Math.trunc(numero)));
    return signo + digitos.replace(/\B(?=(\d{3})+(?!\d))/g, separadorMiles);
}



function alternarColorFiltro(colorId, seleccionado) {
    if (seleccionado) {
        estadoApp.coloresFiltroActivos.add(colorId);
    } else {
        estadoApp.coloresFiltroActivos.delete(colorId);
    }

    reaplicarFiltroColor();
    actualizarIndicadorFiltroColor();

    console.log(
        `[filtro-color] ${estadoApp.coloresFiltroActivos.size} color(es) activo(s): ` +
        (describirFiltroColor() || 'todos')
    );
}



function aplicarCantidadManual(input, { confirmar = false } = {}) {
    const fila = input.closest('tr');
    const ingrediente = ingredientePorIdFila(fila?.dataset.idFila);

    if (!ingrediente) return;

    const valor = parsearNumeroTabla(input.value);

    if (!Number.isFinite(valor)) {
        if (confirmar) {
            input.value = formatearCantidad(ingrediente.cantidad);
            input.title = tituloInputCantidad(ingrediente);
        }
        return;
    }

    const valorAnterior = Number(ingrediente.cantidad) || 0;

    // Sin cambio real no se toca nada: la bandera nunca se activa por
    // renderizar la tabla ni por volver a pintar los inputs con su valor.
    if (valor === valorAnterior) return;

    // Red de seguridad: si la fila no pasó por el pintado inicial, el valor
    // anterior a la primera edición es la lectura original del Excel.
    if (ingrediente.cantidadOriginal === undefined) {
        ingrediente.cantidadOriginal = valorAnterior;
    }

    ingrediente.cantidad = valor;

    // Solo cuenta como edición manual una diferencia real frente al dato del
    // Excel: si el usuario vuelve a escribir el valor original, la fila deja
    // de considerarse modificada.
    ingrediente.modificadoManualmente =
        valor !== (Number(ingrediente.cantidadOriginal) || 0);

    // La cantidad base cambió: un total fijado a mano se descarta y se vuelve
    // a derivar (el total es una función de la cantidad, no un valor suelto).
    actualizarTotalTrasCambioCantidad(ingrediente);

    input.classList.toggle('modificada-manualmente', ingrediente.modificadoManualmente);
    input.title = tituloInputCantidad(ingrediente);
}



function aplicarColoresGuardados(tbody) {
    const filas = Array.from(tbody.querySelectorAll('tr[data-id-fila]'));
    if (filas.length === 0) {
        reaplicarFiltroColor();
        return;
    }

    // Índice de claves persistidas por nombre
    const guardadosPorNombre = new Map();
    estadoApp.coloresIngredientes.forEach((colorId, clave) => {
        const corte = clave.lastIndexOf(window.SEPARADOR_PK_COLOR);
        const nombre = corte >= 0 ? clave.slice(0, corte) : clave;
        if (!guardadosPorNombre.has(nombre)) guardadosPorNombre.set(nombre, []);
        guardadosPorNombre.get(nombre).push({ clave, colorId });
    });

    // Filas de la tabla agrupadas por nombre
    const filasPorNombre = new Map();
    filas.forEach(fila => {
        const idFila = fila.dataset.idFila;
        const corte = idFila.lastIndexOf(window.SEPARADOR_PK_COLOR);
        const nombre = corte >= 0 ? idFila.slice(0, corte) : idFila;
        if (!filasPorNombre.has(nombre)) filasPorNombre.set(nombre, []);
        filasPorNombre.get(nombre).push(fila);
    });

    let aplicadas = 0;
    let reasignadas = 0;

    filas.forEach(fila => {
        const idFila = fila.dataset.idFila;
        let colorId = estadoApp.coloresIngredientes.get(idFila);

        if (!colorId) {
            const corte = idFila.lastIndexOf(window.SEPARADOR_PK_COLOR);
            const nombre = corte >= 0 ? idFila.slice(0, corte) : idFila;
            const entradas = guardadosPorNombre.get(nombre) || [];
            const filasMismoNombre = filasPorNombre.get(nombre) || [];

            // Recuperación segura: solo si hay una fila y una entrada
            if (entradas.length === 1 && filasMismoNombre.length === 1) {
                const entrada = entradas[0];
                colorId = entrada.colorId;

                if (entrada.clave !== idFila) {
                    estadoApp.coloresIngredientes.delete(entrada.clave);
                    estadoApp.coloresIngredientes.set(idFila, colorId);
                    reasignadas++;
                    console.log(
                        `[colores] Clave reasignada por unidad distinta: ` +
                        `"${entrada.clave}" -> "${idFila}"`
                    );
                }
            }
        }

        fila.style.backgroundColor = colorId ? (window.COLORES_POR_ID.get(colorId) || '') : '';
        if (colorId) aplicadas++;
    });

    if (reasignadas > 0) {
        console.log(`[colores] Reasignadas ${reasignadas} clave(s); persistiendo...`);
        persistirColoresFilas();
    }

    console.log(
        `[colores] Restaurados ${aplicadas}/${filas.length} colores ` +
        `(mapa: ${estadoApp.coloresIngredientes.size}).`
    );

    // Tras repintar la tabla se vuelve a aplicar el filtro activo, si lo hay
    reaplicarFiltroColor();
}



function aplicarRangoSeleccionFilas() {
    const estado = estadoApp.estadoArrastreFilas;
    if (!estado) return;

    const nuevas = new Set(filasDelRangoSeleccion(estado));

    estado.rangoPrevio.forEach(fila => {
        const id = fila.dataset.idFila;
        if (nuevas.has(fila) || (id && estado.base.has(id))) return;

        fila.classList.remove(window.CLASE_FILA_SELECCIONADA);
        if (id) estadoApp.filasSeleccionadas.delete(id);
    });

    nuevas.forEach(fila => {
        fila.classList.add(window.CLASE_FILA_SELECCIONADA);
        if (fila.dataset.idFila) estadoApp.filasSeleccionadas.add(fila.dataset.idFila);
    });

    // Con Ctrl/Cmd se conservan las filas que ya estaban seleccionadas.
    estado.base.forEach(id => {
        const fila = estado.mapa.get(id);
        if (!fila) return;

        fila.classList.add(window.CLASE_FILA_SELECCIONADA);
        estadoApp.filasSeleccionadas.add(id);
    });

    estado.rangoPrevio = nuevas;
}



function aplicarTotalManual(input, { confirmar = false } = {}) {
    const fila = input.closest('tr');
    const ingrediente = ingredientePorIdFila(fila?.dataset.idFila);

    if (!ingrediente) return;

    const valor = parsearNumeroTabla(input.value);

    if (!Number.isFinite(valor)) {
        if (confirmar) {
            input.value = valorTotalTexto(ingrediente);
            input.title = tituloInputTotal(ingrediente);
        }
        return;
    }

    const anterior = Number(ingrediente.cantidad_total);

    // Sin cambio real no se marca como modificado.
    if (valor === anterior && !ingrediente.totalModificadoManualmente) return;

    ingrediente.cantidad_total = valor;
    ingrediente.totalModificadoManualmente = true;

    input.classList.add('total-modificado-manualmente');
    input.title = tituloInputTotal(ingrediente);
}



function asegurarColoresCargados(tbody, datos = []) {
    if (!estadoApp.coloresCargadosPromise) return;

    estadoApp.coloresCargadosPromise.then(() => {
        if (!tbody.isConnected) return;
        if (datos.length > 0) {
            migrarColoresLegacy(datos);
        }
        aplicarColoresGuardados(tbody);

        // Segundo intento tras el repintado del navegador, por si el DOM
        // todavía estaba siendo actualizado cuando se aplicó el color.
        requestAnimationFrame(() => {
            if (tbody.isConnected) aplicarColoresGuardados(tbody);
        });
    });
}



function avisarSinColumnasExportacion() {
    mostrarToast(
        'No hay columnas seleccionadas para exportar.\n\nElige al menos una en Ajustes → Exportación.',
        'info'
    );
}



function buscarContenedorDesplazable(elemento) {
    let actual = elemento?.parentElement;

    while (actual && actual !== document.body) {
        const estilo = getComputedStyle(actual);
        const desbordaY = /(auto|scroll)/.test(estilo.overflowY);

        if (desbordaY && actual.scrollHeight > actual.clientHeight + 1) return actual;
        actual = actual.parentElement;
    }

    const raiz = document.scrollingElement;
    return raiz && raiz.scrollHeight > raiz.clientHeight + 1 ? raiz : null;
}



async function calcularVinculados(opciones = {}) {
    // El modo silencioso lo usa el auto-cálculo: no debe abrir diálogos si no
    // hay vinculaciones o si la tabla todavía no está lista.
    const silencioso = Boolean(opciones && opciones.silencioso === true);
    const avisar = mensaje => {
        if (!silencioso) {
            const tipo = /error|no se pudo/i.test(mensaje) ? 'error' : 'info';
            mostrarToast(mensaje, tipo);
        }
    };

    // Espera la carga inicial de vinculaciones para no alertar por error
    await (estadoApp.vinculacionesCargadasPromise || Promise.resolve());

    if (estadoApp.vinculacionesHojasGrupos.size === 0) {
        avisar('No hay hojas vinculadas a grupos.');
        return false;
    }

    if (estadoApp.ingredientesConsolidados.length === 0) {
        avisar('Primero procesa algunas hojas para obtener ingredientes.');
        return false;
    }

    if (estadoApp.ingredientesPorHoja.length === 0) {
        avisar('No hay información del origen por hoja. Vuelve a procesar las hojas.');
        return false;
    }

    // Se leen las secciones guardadas de TODOS los grupos: este cálculo no
    // depende del grupo cargado en el panel derecho.
    let guardados = [];
    try {
        guardados = await obtenerGruposGuardados();
    } catch (error) {
        console.error('No se pudieron leer los grupos guardados:', error);
        avisar('No se pudieron leer los grupos guardados: ' + error);
        return false;
    }

    const seccionesPorGrupo = new Map();
    (guardados || []).forEach(grupo => {
        const nombre = grupo?.nombre;
        if (typeof nombre !== 'string' || !nombre.trim()) return;
        seccionesPorGrupo.set(
            nombre,
            Array.isArray(grupo.secciones) ? grupo.secciones : []
        );
    });

    const grupoTieneFactor = nombre => {
        const secciones = seccionesPorGrupo.get(nombre);
        return Boolean(secciones) && grupoTieneFactorCalculo(secciones);
    };

    // Hoja -> TODOS los grupos válidos a los que está vinculada.
    // Si una hoja está en A y B, se calculará una vez con cada grupo y sus
    // resultados se sumarán (regla de negocio: Opción B - sumatoria).
    const hojasPorClave = new Map();

    estadoApp.vinculacionesHojasGrupos.forEach((hojas, ruta) => {
        hojas.forEach((grupos, nombreHoja) => {
            const candidatos = Array.from(grupos)
                .filter(grupoTieneFactor)
                .sort((a, b) => a.localeCompare(b, 'es'));

            hojasPorClave.set(
                window.claveHojaVinculacion(ruta, nombreHoja),
                { ruta, hoja: nombreHoja, grupos: candidatos }
            );
        });
    });

    const hojasCalculables = Array.from(hojasPorClave.values())
        .filter(item => item.grupos.length > 0);

    if (hojasCalculables.length === 0) {
        avisar('Las hojas vinculadas no apuntan a grupos guardados con alumnos o proporciones definidas.');
        return false;
    }

    // Agrupar hojas por grupo: una sola llamada a calcular_total por grupo.
    // Una hoja vinculada a varios grupos aparece en el Set de cada uno.
    const hojasPorGrupo = new Map();
    hojasCalculables.forEach(item => {
        const clave = window.claveHojaVinculacion(item.ruta, item.hoja);

        item.grupos.forEach(nombreGrupo => {
            if (!hojasPorGrupo.has(nombreGrupo)) {
                hojasPorGrupo.set(nombreGrupo, new Set());
            }
            hojasPorGrupo.get(nombreGrupo).add(clave);
        });
    });

    // Datos crudos de cada hoja. Si el mismo id aparece varias veces (por
    // ejemplo, dos lecturas de la misma hoja), sus filas se suman.
    const datosPorClaveHoja = new Map();
    estadoApp.ingredientesPorHoja.forEach(({ ruta, hoja, datos }) => {
        if (!ruta || !hoja || !Array.isArray(datos) || datos.length === 0) return;

        const clave = window.claveHojaVinculacion(ruta, hoja);
        if (!datosPorClaveHoja.has(clave)) datosPorClaveHoja.set(clave, []);
        datosPorClaveHoja.get(clave).push(...datos);
    });

    // Total por clave consolidada: cada aporte de hoja se escala con el factor
    // de CADA grupo al que pertenece y todos los resultados se suman.
    // (Si una hoja está en A y B, suma cantidad×factor(A) + cantidad×factor(B)).
    const totalesPorClave = new Map();
    const clavesCalculadas = new Set();
    const hojasUsadas = new Set();
    let gruposCalculados = 0;

    for (const [nombreGrupo, clavesHojas] of hojasPorGrupo) {
        const ingredientes = [];

        clavesHojas.forEach(clave => {
            const datos = datosPorClaveHoja.get(clave);
            if (datos && datos.length > 0) {
                ingredientes.push(...datos);
                hojasUsadas.add(clave);
            }
        });

        if (ingredientes.length === 0) continue;

        try {
            // Mismo comando y misma fórmula que el botón "Calcular"
            const calculados = await calcularTotal({
                ingredientes,
                secciones: seccionesPorGrupo.get(nombreGrupo) || []
            });

            gruposCalculados++;

            calculados.forEach(ing => {
                const clave = claveConsolidada(ing);
                if (!clave) return;

                clavesCalculadas.add(clave);
                totalesPorClave.set(
                    clave,
                    (totalesPorClave.get(clave) || 0) + ing.cantidad_total
                );
            });
        } catch (error) {
            console.warn(
                `[cálculo] El grupo "${nombreGrupo}" no se pudo calcular ` +
                `(¿sin alumnos o proporciones?):`, error
            );
        }
    }

    if (gruposCalculados === 0) {
        avisar(hojasUsadas.size === 0
            ? 'Las hojas vinculadas no forman parte de la tabla actual. Procesa sus hojas primero.'
            : 'No se pudo calcular ningún grupo vinculado. Revisa que tengan alumnos o proporciones.');
        return false;
    }

    // Hojas sin grupo válido (no vinculadas o vinculadas a grupos sin factor):
    // se mantienen intactas (factor 1) para no perder datos en filas
    // compartidas por hojas vinculadas y no vinculadas.
    estadoApp.ingredientesPorHoja.forEach(({ ruta, hoja, datos }) => {
        if (!ruta || !hoja) return;

        const claveHoja = window.claveHojaVinculacion(ruta, hoja);
        const gruposValidos = hojasPorClave.get(claveHoja)?.grupos || [];
        if (gruposValidos.length > 0) return;

        (datos || []).forEach(ing => {
            const clave = claveConsolidada(ing);
            if (!clave || !clavesCalculadas.has(clave)) return;

            totalesPorClave.set(
                clave,
                (totalesPorClave.get(clave) || 0) + (Number(ing.cantidad) || 0)
            );
        });
    });

    window.aplicarTotalesVinculados(totalesPorClave, clavesCalculadas);
    estadoApp.ultimoCalculoVinculado = true;

    console.log(
        `[cálculo] Vinculados: ${gruposCalculados} grupo(s), ` +
        `${hojasUsadas.size} hoja(s), ` +
        `${clavesCalculadas.size} fila(s) recalculadas.`
    );

    return true;
}


// Auto-cálculo silencioso. Devuelve:
//   true  -> se aplicaron totales vinculados,
//   false -> no había nada que aplicar (el llamador puede seguir su curso),
//   null  -> ya había un cálculo automático en curso (no tocar la tabla).
let calculoVinculadosAutomaticoEnCurso = false;

async function calcularVinculadosAutomatico() {
    if (!estadoApp.ajustesProcesamiento?.autoCalcularVinculados) return false;
    if (estadoApp.vinculacionesHojasGrupos.size === 0) return false;
    if (calculoVinculadosAutomaticoEnCurso) return null;

    calculoVinculadosAutomaticoEnCurso = true;

    try {
        return await calcularVinculados({ silencioso: true }) === true;
    } finally {
        calculoVinculadosAutomaticoEnCurso = false;
    }
}



function cantidadDeFila(fila) {
    const ingrediente = ingredientePorIdFila(fila.dataset.idFila);
    const desdeEstado = Number(ingrediente?.cantidad);
    if (ingrediente && Number.isFinite(desdeEstado)) {
        return textoNumeroExportacion(desdeEstado);
    }

    const input = fila.querySelector('.input-cantidad');
    if (input) {
        const desdeInput = parsearNumeroTabla(input.value);
        if (Number.isFinite(desdeInput)) return textoNumeroExportacion(desdeInput);
    }

    return (fila.children[3]?.innerText || '').trim();
}



function cantidadTotalDeFila(fila) {
    const ingrediente = ingredientePorIdFila(fila.dataset.idFila);
    const desdeEstado = Number(ingrediente?.cantidad_total);
    if (ingrediente && Number.isFinite(desdeEstado)) {
        return textoNumeroExportacion(desdeEstado);
    }

    const input = fila.querySelector('.input-cantidad-total');
    if (input) {
        const desdeInput = parsearNumeroTabla(input.value);
        if (Number.isFinite(desdeInput)) return textoNumeroExportacion(desdeInput);
        return '—';
    }

    return (fila.children[4]?.innerText || '').trim() || '—';
}



function cerrarMenuContextual() {
    document.querySelectorAll('.context-menu').forEach(menu => menu.remove());
    document.querySelectorAll('.context-target').forEach(el => el.classList.remove('context-target'));
}



function cerrarMenuFiltroColor() {
    if (estadoApp.menuFiltroColor) {
        estadoApp.menuFiltroColor.remove();
        estadoApp.menuFiltroColor = null;
    }

    const boton = document.getElementById('btnFiltrarColor');
    if (boton) {
        boton.setAttribute('aria-expanded', 'false');
        boton.classList.remove('is-open');
    }
}



function cerrarResumenColores() {
    const overlay = document.getElementById('modalResumenColores');
    if (overlay) overlay.remove();

    document.removeEventListener('keydown', cerrarResumenPorEscape);
}



function cerrarResumenPorEscape(evento) {
    if (evento.key === 'Escape') {
        evento.stopPropagation();
        cerrarResumenColores();
    }
}



function codigoDeFila(fila) {
    const celda = fila.children[1];
    if (!celda) return '';

    const select = celda.querySelector('select');
    if (select) {
        const valor = select.value;
        return valor && valor !== window.CODIGO_MANUAL ? valor : '';
    }

    const input = celda.querySelector('input');
    if (input) return input.value.trim();

    return (celda.innerText || '').trim();
}



function colorFilaExportacion(fila) {
    const colorId = estadoApp.coloresIngredientes.get(fila.dataset.idFila);
    return colorId ? (window.COLORES_POR_ID.get(colorId) || null) : null;
}



function columnasExportacionActivas() {
    const seleccionadas = new Set(
        Array.isArray(estadoApp.ajustesProcesamiento?.columnasExportacion)
            ? estadoApp.ajustesProcesamiento.columnasExportacion
            : window.AJUSTES_POR_DEFECTO.columnasExportacion
    );

    return window.COLUMNAS_AJUSTES_EXPORTACION.filter(columna => seleccionadas.has(columna.id));
}



function construirCabeceraImpresion() {
    const cabecera = document.getElementById('print-header');
    if (!cabecera) return null;

    cabecera.textContent = '';

    const titulo = document.createElement('h1');
    titulo.className = 'print-header-title';
    titulo.textContent = tituloExportacion();

    const meta = document.createElement('p');
    meta.className = 'print-header-meta';
    meta.textContent = `Fecha: ${fechaCabeceraImpresion()}`;

    cabecera.append(titulo, meta);

    const copia = cabecera.cloneNode(true);
    copia.removeAttribute('id');
    copia.classList.remove('ocultar-en-pantalla');

    return copia;
}



function construirHojaImpresion(filas, { columnas, incluirColores }) {
    const hoja = document.createElement('section');
    hoja.className = 'solo-impresion';

    const cabecera = construirCabeceraImpresion();
    if (cabecera) hoja.appendChild(cabecera);

    const tabla = document.createElement('table');
    tabla.className = 'print-table';

    // `columnas` es un Set de ids estables (ingrediente, codigo, …).
    const visibles = columnas instanceof Set ? columnas : new Set();

    const thead = document.createElement('thead');
    const filaCabecera = document.createElement('tr');
    window.COLUMNAS_AJUSTES_EXPORTACION.forEach((columna, indice) => {
        const th = document.createElement('th');
        th.textContent = window.COLUMNAS_EXPORTACION[indice];
        if (!visibles.has(columna.id)) {
            th.classList.add('ocultar-en-exportacion');
        }
        filaCabecera.appendChild(th);
    });
    thead.appendChild(filaCabecera);

    const tbody = document.createElement('tbody');
    filas.forEach(fila => {
        const tr = document.createElement('tr');

        if (incluirColores) {
            const color = colorFilaExportacion(fila);
            if (color) tr.style.backgroundColor = color;
        }

        datosFilaTabla(fila).forEach((valor, indice) => {
            const td = document.createElement('td');
            td.textContent = valor;

            const columna = window.COLUMNAS_AJUSTES_EXPORTACION[indice];
            if (!columna || !visibles.has(columna.id)) {
                td.classList.add('ocultar-en-exportacion');
            }

            tr.appendChild(td);
        });

        tbody.appendChild(tr);
    });

    tabla.append(thead, tbody);
    hoja.appendChild(tabla);

    return hoja;
}



function contarFilasPorColor(tbody) {
    const conteo = new Map(window.COLORES_INGREDIENTE.map(c => [c.id, 0]));
    conteo.set(window.FILTRO_SIN_COLOR, 0);
    if (!tbody) return conteo;

    tbody.querySelectorAll('tr[data-id-fila]').forEach(fila => {
        const colorId = estadoApp.coloresIngredientes.get(fila.dataset.idFila);
        const clave = colorId && conteo.has(colorId) ? colorId : window.FILTRO_SIN_COLOR;
        conteo.set(clave, (conteo.get(clave) || 0) + 1);
    });

    return conteo;
}



function crearCeldaCantidad(item) {
    const td = document.createElement('td');
    td.className = 'celda-cantidad';

    // El ítem que llega tras "Calcular" viene de Rust y no trae las banderas
    // de edición: se consulta el estado en memoria por id de fila.
    const estado = ingredientePorIdFila(pkColorFila(item)) || item;

    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'decimal';
    input.autocomplete = 'off';
    input.className = 'input-cantidad';
    input.value = formatearCantidad(estado.cantidad);
    input.title = tituloInputCantidad(estado);

    if (estado.modificadoManualmente) {
        input.classList.add('modificada-manualmente');
    }

    td.appendChild(input);
    return td;
}



function crearCeldaCantidadTotal(item) {
    const td = document.createElement('td');
    td.className = 'celda-cantidad-total';

    const estado = ingredientePorIdFila(pkColorFila(item)) || item;

    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'decimal';
    input.autocomplete = 'off';
    input.className = 'input-cantidad-total';
    input.placeholder = '—';

    input.value = estado.totalModificadoManualmente
        ? valorTotalTexto(estado)
        : (item.cantidad_total !== undefined ? valorTotalTexto(item) : '');
    input.title = tituloInputTotal(estado);

    if (estado.totalModificadoManualmente) {
        input.classList.add('total-modificado-manualmente');
    }

    td.appendChild(input);
    return td;
}



function crearCeldaCodigo(item) {
    const td = document.createElement('td');
    pintarControlCodigo(td, item, item.opciones_codigo || []);
    return td;
}



function crearInputCodigo(item, opciones, td) {
    const contenedor = document.createElement('div');
    contenedor.className = 'codigo-manual-wrapper';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'input-codigo-manual';
    input.placeholder = 'Escribir código...';
    input.value = item.codigo_seleccionado || '';
    input.addEventListener('input', () => sincronizarCodigoSeleccionado(item, input.value));

    contenedor.appendChild(input);

    // Si venía de una lista de opciones, permite volver al desplegable
    if (opciones.length > 0) {
        const volver = document.createElement('button');
        volver.type = 'button';
        volver.className = 'btn-codigo-opciones';
        volver.title = 'Volver a las opciones del diccionario';
        volver.setAttribute('aria-label', 'Volver a las opciones del diccionario');
        volver.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>';
        volver.addEventListener('click', () => {
            // Si el código manual no existe en el diccionario, se limpia
            const coincide = opciones.some(o => o.codigo === item.codigo_seleccionado);
            if (!coincide) sincronizarCodigoSeleccionado(item, '');
            pintarControlCodigo(td, item, opciones);
        });
        contenedor.appendChild(volver);
    }

    return contenedor;
}



function crearOpcionFiltroColor(colorId, etiqueta, colorHex, cantidad) {
    const fila = document.createElement('label');
    fila.className = 'color-filter-item';
    fila.dataset.colorId = colorId;

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'color-filter-check';
    check.dataset.colorId = colorId;
    check.checked = estadoApp.coloresFiltroActivos.has(colorId);

    if (check.checked) fila.classList.add('is-selected');

    const swatch = document.createElement('span');
    swatch.className = 'color-filter-swatch';
    if (colorHex) {
        swatch.style.background = colorHex;
    } else {
        swatch.classList.add('is-none');
    }

    const nombre = document.createElement('span');
    nombre.className = 'color-filter-name';
    nombre.textContent = etiqueta;

    const contador = document.createElement('span');
    contador.className = 'color-filter-count';
    contador.textContent = String(cantidad);
    contador.title = `${cantidad} fila(s)`;

    check.addEventListener('change', () => {
        alternarColorFiltro(colorId, check.checked);
        fila.classList.toggle('is-selected', check.checked);
        const limpiar = estadoApp.menuFiltroColor?.querySelector('.color-filter-clear');
        if (limpiar) limpiar.disabled = estadoApp.coloresFiltroActivos.size === 0;
    });

    fila.append(check, swatch, nombre, contador);
    return fila;
}



function crearSelectCodigo(item, opciones, td) {
    const contenedor = document.createElement('div');
    contenedor.className = 'code-select';

    const etiqueta = document.createElement('span');
    etiqueta.className = 'code-select-label';

    const chevron = document.createElement('span');
    chevron.className = 'code-select-chevron';
    chevron.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

    const select = document.createElement('select');
    select.setAttribute('aria-label', `Código para ${item.nombre}`);

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Elegir código...';
    select.appendChild(placeholder);

    opciones.forEach(opcion => {
        const opt = document.createElement('option');
        opt.value = opcion.codigo;
        opt.dataset.nombre = opcion.descripcion;
        opt.textContent = `${opcion.codigo} - ${opcion.descripcion}`;
        select.appendChild(opt);
    });

    // Opción extra SIEMPRE al final
    const manual = document.createElement('option');
    manual.value = window.CODIGO_MANUAL;
    manual.textContent = '✏️ Escribir manualmente...';
    select.appendChild(manual);

    const describirSeleccion = (codigo) => {
        const opcion = opciones.find(o => o.codigo === codigo);
        return opcion ? `${opcion.codigo} - ${opcion.descripcion}` : '';
    };

    const actualizarEtiqueta = () => {
        const seleccionado = select.value;
        etiqueta.textContent = seleccionado || 'Elegir código...';
        contenedor.classList.toggle('is-empty', !seleccionado);
        contenedor.title = describirSeleccion(seleccionado);
    };

    select.value = item.codigo_seleccionado || '';
    actualizarEtiqueta();

    select.addEventListener('change', () => {
        // Cambio a entrada manual: se reemplaza el select por un input
        if (select.value === window.CODIGO_MANUAL) {
            sincronizarCodigoSeleccionado(item, '');
            td.innerHTML = '';
            td.appendChild(crearInputCodigo(item, opciones, td));

            const input = td.querySelector('.input-codigo-manual');
            if (input) input.focus();
            return;
        }

        sincronizarCodigoSeleccionado(item, select.value);
        actualizarEtiqueta();
    });

    contenedor.appendChild(etiqueta);
    contenedor.appendChild(chevron);
    contenedor.appendChild(select);
    return contenedor;
}



function datosFilaTabla(fila) {
    const comentario = fila.querySelector('.input-comentario');

    return [
        (fila.children[0]?.innerText || '').trim(),
        codigoDeFila(fila),
        (fila.children[2]?.innerText || '').trim(),
        cantidadDeFila(fila),
        cantidadTotalDeFila(fila),
        comentario ? comentario.value.trim() : (fila.children[5]?.innerText || '').trim()
    ];
}



function describirFiltroColor() {
    if (estadoApp.coloresFiltroActivos.size === 0) return '';

    return Array.from(estadoApp.coloresFiltroActivos)
        .map(id => (id === window.FILTRO_SIN_COLOR ? 'Sin color' : nombreColor(id)))
        .join(', ');
}



function detenerAutoScrollFilas() {
    if (estadoApp.frameAutoScrollFilas !== null) {
        cancelAnimationFrame(estadoApp.frameAutoScrollFilas);
        estadoApp.frameAutoScrollFilas = null;
    }

    if (estadoApp.estadoArrastreFilas) estadoApp.estadoArrastreFilas.direccionScroll = 0;
}



async function exportarExcel() {
    const filas = filasVisiblesTabla();

    if (filas.length === 0) {
        mostrarToast('No hay filas visibles para exportar.\n\nRevisa el filtro por color.', 'info');
        return;
    }

    const columnas = columnasExportacionActivas();
    if (columnas.length === 0) {
        avisarSinColumnasExportacion();
        return;
    }

    const incluirColores = incluirColoresExportacion();

    // Diálogo nativo "Guardar como".
    let ruta;
    try {
        ruta = await guardarDialogo({
            title: 'Guardar resumen como Excel',
            defaultPath: nombreArchivoExportacion('xlsx'),
            filters: [{ name: 'Libro de Excel', extensions: ['xlsx'] }]
        });
    } catch (error) {
        console.error('No se pudo abrir el diálogo de guardado:', error);
        return;
    }

    // El usuario canceló: no se hace nada.
    if (!ruta) return;

    // El diálogo no añade la extensión por sí solo.
    if (!/\.xlsx$/i.test(ruta)) ruta += '.xlsx';

    // Se envían todas las columnas y Rust descarta las no elegidas. Así el
    // orden de `columnasNumericas` sigue apuntando a los índices originales.
    const datos = [
        window.COLUMNAS_EXPORTACION,
        ...filas.map(datosFilaTabla)
    ];

    // Arreglo alineado con las filas de datos: hex del color o null.
    const coloresFilas = filas.map(fila =>
        incluirColores ? colorFilaExportacion(fila) : null
    );

    try {
        await exportarExcelRust({
            datos,
            columnasNumericas: window.COLUMNAS_NUMERICAS_EXPORTACION,
            incluirColores,
            columnas: columnas.map(columna => columna.id),
            coloresFilas,
            ruta
        });

        console.log(
            `[export] Excel generado con ${filas.length} fila(s) y ` +
            `${columnas.length} columna(s) (colores: ${incluirColores ? 'sí' : 'no'}): ${ruta}`
        );
    } catch (error) {
        console.error('No se pudo generar el Excel:', error);
        await mensajeDialogo(
            `No se pudo guardar el Excel:\n\n${error}`,
            { title: 'Error al exportar', kind: 'error' }
        );
    }
}



function exportarPdf() {
    const filas = filasVisiblesTabla();

    if (filas.length === 0) {
        mostrarToast('No hay filas visibles para exportar.\n\nRevisa el filtro por color.', 'info');
        return;
    }

    const columnas = columnasExportacionActivas();
    if (columnas.length === 0) {
        avisarSinColumnasExportacion();
        return;
    }

    const incluirColores = incluirColoresExportacion();

    // Se elimina cualquier hoja previa (p. ej. si se canceló una impresión)
    document.querySelectorAll('.solo-impresion').forEach(hoja => hoja.remove());

    const hoja = construirHojaImpresion(filas, {
        columnas: new Set(columnas.map(columna => columna.id)),
        incluirColores
    });
    document.body.appendChild(hoja);

    // Con esta clase, @media print oculta toda la app y deja solo la hoja.
    // `imprimiendo-con-color` desactiva el forzado a blanco y negro y activa
    // `print-color-adjust: exact` para que el motor de impresión respete los
    // fondos de fila.
    document.body.classList.add('imprimiendo');
    document.body.classList.toggle('imprimiendo-con-color', incluirColores);

    let temporizador = null;

    const limpiar = () => {
        if (temporizador) clearTimeout(temporizador);
        window.removeEventListener('afterprint', limpiar);
        document.body.classList.remove('imprimiendo', 'imprimiendo-con-color');

        // Restaura la visibilidad de las columnas ocultadas para exportar y
        // retira la hoja temporal (la tabla real nunca se oculta).
        hoja.querySelectorAll('.ocultar-en-exportacion').forEach(celda => {
            celda.classList.remove('ocultar-en-exportacion');
        });
        hoja.remove();

        // La cabecera se vacía para que un Ctrl+P posterior no muestre
        // datos de una exportación anterior.
        const cabecera = document.getElementById('print-header');
        if (cabecera) cabecera.textContent = '';
    };

    window.addEventListener('afterprint', limpiar);

    // Espera un frame para que el navegador aplique estilos y pintado
    requestAnimationFrame(() => {
        window.print();

        // Respaldo por si `afterprint` no se dispara en algún WebView
        temporizador = setTimeout(limpiar, 30000);
    });

    console.log(
        `[export] PDF preparado con ${filas.length} fila(s) y ` +
        `${columnas.length} columna(s) (colores: ${incluirColores ? 'sí' : 'no'}).`
    );
}



function factorCalculoActual() {
    const sumaProporciones = estadoApp.seccionesActuales.reduce(
        (total, seccion) => total + (Number(seccion?.proporcion) || 0),
        0
    );
    const sumaAlumnos = estadoApp.seccionesActuales.reduce(
        (total, seccion) => total + (Number(seccion?.alumnos) || 0),
        0
    );

    if (sumaProporciones > 0) return sumaProporciones / 100;
    if (sumaAlumnos > 0) return sumaAlumnos;
    return null;
}



function factorConocido(ingrediente) {
    const guardado = ingrediente?.factorTotal;

    if (guardado !== undefined && guardado !== null) {
        const numero = Number(guardado);
        if (Number.isFinite(numero)) return numero;
    }

    return factorCalculoActual();
}



function filasDelRangoSeleccion(estado) {
    const desde = Math.min(estado.ancla, estado.actual);
    const hasta = Math.max(estado.ancla, estado.actual);
    return estado.filas.slice(desde, hasta + 1);
}



function filasParaAccionContextual(fila) {
    const idFila = fila?.dataset?.idFila;
    if (!idFila) return [];

    if (estadoApp.filasSeleccionadas.has(idFila)) {
        return Array.from(estadoApp.filasSeleccionadas);
    }

    limpiarSeleccionFilas();
    fila.classList.add(window.CLASE_FILA_SELECCIONADA);
    estadoApp.filasSeleccionadas.add(idFila);
    return [idFila];
}



function filasVisiblesTabla() {
    const tbody = document.getElementById('tablaConsolidadaBody');
    if (!tbody) return [];

    return Array.from(tbody.querySelectorAll('tr[data-id-fila]')).filter(fila => {
        if (fila.hidden) return false;
        return window.getComputedStyle(fila).display !== 'none';
    });
}



async function flushColoresAlCerrar() {
    try {
        // Evita sobrescribir con un mapa vacío si la carga inicial no terminó
        if (estadoApp.coloresCargadosPromise) await estadoApp.coloresCargadosPromise;

        // Si la lectura falló, no pisamos lo que haya en disco con un mapa vacío
        if (estadoApp.cargaColoresFallida) {
            console.error('Se omite el volcado de colores: falló la carga inicial.');
            return;
        }

        // Espera cualquier guardado pendiente antes del volcado final
        await estadoApp.persistenciaColoresCola;

        const colores = Object.fromEntries(estadoApp.coloresIngredientes);

        // Si aún no hubo tabla para migrar, conservamos las claves viejas
        // para no perderlas al cerrar.
        estadoApp.coloresPendientesMigracion.forEach((colorId, claveVieja) => {
            if (!(claveVieja in colores)) colores[claveVieja] = colorId;
        });

        const version = estadoApp.coloresPendientesMigracion.size > 0
            ? (estadoApp.versionColoresCargada || 1)  // todavía no migrado
            : window.SCHEMA_VERSION_COLORES;

        console.log(
            `[colores] Flush al cerrar: ${Object.keys(colores).length} clave(s), ` +
            `versión ${version}.`
        );

        await Promise.all([
            guardarColoresFilas({ colores }),
            guardarVersionColoresFilas({ version })
        ]);

        console.log('[colores] Flush al cerrar completado.');
    } catch (error) {
        // Nunca debe bloquear el cierre de la ventana
        console.error('No se pudieron volcar los colores al cerrar:', error);
    }
}



function formatearCantidad(valor) {
    const texto = formatearNumeroTabla(valor);
    return texto === '' ? '0' : texto;
}



function formatearNumeroTabla(valor) {
    const numero = Number(valor);
    if (!Number.isFinite(numero)) return '';

    const formato = formatoNumerosActivo();

    if (formato === 'sin-decimales') {
        return agruparEntero(Math.round(numero), ',');
    }

    const [entero, decimal] = Math.abs(numero).toFixed(2).split('.');
    const signo = numero < 0 && Number(`${entero}.${decimal}`) !== 0 ? '-' : '';
    const separadorMiles = formato === 'coma' ? '.' : ',';
    const separadorDecimal = formato === 'coma' ? ',' : '.';

    return `${signo}${entero.replace(/\B(?=(\d{3})+(?!\d))/g, separadorMiles)}`
        + `${separadorDecimal}${decimal}`;
}



function formatoNumerosActivo() {
    return estadoApp.formatoNumerosVista
        || estadoApp.ajustesProcesamiento?.formatoNumeros
        || window.AJUSTES_POR_DEFECTO.formatoNumeros;
}



function incluirColoresExportacion() {
    return Boolean(estadoApp.ajustesProcesamiento?.incluirColoresExportacion);
}



function inicializarSeleccionFilas(tbody) {
    if (!tbody) return;

    tbody.addEventListener('mousedown', iniciarArrastreFilas);

    // El movimiento y el cierre se escuchan en document para que el gesto
    // sobreviva a salir de la tabla o del contenedor.
    document.addEventListener('mousemove', moverArrastreFilas);
    document.addEventListener('mouseup', terminarArrastreFilas);
    window.addEventListener('blur', terminarArrastreFilas);

    // Un arrastre nativo (texto/imagen) durante la selección rompería el
    // gesto: se cancela mientras haya una selección de filas activa.
    tbody.addEventListener('dragstart', evento => {
        if (estadoApp.estadoArrastreFilas) evento.preventDefault();
    });

    // Refuerzo del user-select: algunos navegadores inician la selección de
    // texto antes de aplicar la clase en <body>.
    document.addEventListener('selectstart', evento => {
        if (estadoApp.estadoArrastreFilas) evento.preventDefault();
    });
}



function ingredientePorIdFila(idFila) {
    if (!idFila) return null;
    return estadoApp.ingredientesConsolidados.find(ing => pkColorFila(ing) === idFila) || null;
}



function limpiarCodigosTabla() {
    estadoApp.ingredientesConsolidados.forEach(ing => {
        ing.opciones_codigo = [];
        ing.codigo_seleccionado = '';
    });

    const tbody = document.getElementById('tablaConsolidadaBody');
    if (!tbody) return;

    tbody.querySelectorAll('tr').forEach(fila => {
        if (fila.children.length < 2) return;

        const nombre = fila.querySelector('strong')?.textContent.trim();
        const ingrediente = estadoApp.ingredientesConsolidados.find(ing => ing.nombre === nombre);

        fila.children[1].replaceWith(
            crearCeldaCodigo(ingrediente || {
                nombre: nombre || '',
                unidad: '',
                opciones_codigo: [],
                codigo_seleccionado: ''
            })
        );
    });
}



function limpiarColoresHuerfanos(datos) {
    if (!estadoApp.coloresCargados || !Array.isArray(datos) || datos.length === 0) return;

    const nombresValidos = new Set(datos.map(claveNombreIngrediente));
    let eliminadas = 0;

    estadoApp.coloresIngredientes.forEach((_, clave) => {
        const corte = clave.lastIndexOf(window.SEPARADOR_PK_COLOR);
        const nombre = corte >= 0 ? clave.slice(0, corte) : clave;

        if (!nombresValidos.has(nombre)) {
            estadoApp.coloresIngredientes.delete(clave);
            eliminadas++;
        }
    });

    if (eliminadas > 0) {
        console.log(`[colores] Huérfanos eliminados: ${eliminadas}`);
        persistirColoresFilas();
    }
}



function limpiarSeleccionFilas() {
    detenerAutoScrollFilas();
    estadoApp.estadoArrastreFilas = null;

    document
        .querySelectorAll(`#tablaConsolidadaBody tr.${window.CLASE_FILA_SELECCIONADA}`)
        .forEach(fila => fila.classList.remove(window.CLASE_FILA_SELECCIONADA));

    estadoApp.filasSeleccionadas.clear();
    document.body.classList.remove('arrastrando-filas');
}


// Re-aplica la selección persistida en `estadoApp.filasSeleccionadas` sobre las
// filas recién renderizadas y poda los IDs que ya no existen (filas eliminadas
// o filtradas). No toca el estado de arrastre activo.
function reaplicarSeleccionFilas() {
    const tbody = document.getElementById('tablaConsolidadaBody');
    if (!tbody) return;

    const idsActuales = new Set();
    tbody.querySelectorAll('tr[data-id-fila]').forEach(fila => {
        idsActuales.add(fila.dataset.idFila);
    });

    for (const id of Array.from(estadoApp.filasSeleccionadas)) {
        if (!idsActuales.has(id)) estadoApp.filasSeleccionadas.delete(id);
    }

    tbody.querySelectorAll('tr[data-id-fila]').forEach(fila => {
        if (estadoApp.filasSeleccionadas.has(fila.dataset.idFila)) {
            fila.classList.add(window.CLASE_FILA_SELECCIONADA);
        } else {
            fila.classList.remove(window.CLASE_FILA_SELECCIONADA);
        }
    });
}



function migrarColoresLegacy(datos) {
    // No migrar hasta saber qué había en disco (evita marcar v2 prematuramente)
    if (!estadoApp.coloresCargados || !datos || datos.length === 0) return;

    if (estadoApp.coloresPendientesMigracion.size === 0) {
        if (estadoApp.versionColoresCargada < window.SCHEMA_VERSION_COLORES) {
            estadoApp.versionColoresCargada = window.SCHEMA_VERSION_COLORES;
            persistirVersionColores();
        }
        return;
    }

    const filasPorNombre = new Map();
    const pksValidas = new Set();

    datos.forEach(item => {
        const nombre = claveNombreIngrediente(item);
        if (!filasPorNombre.has(nombre)) filasPorNombre.set(nombre, []);
        filasPorNombre.get(nombre).push(item);
        pksValidas.add(pkColorFila(item));
    });

    estadoApp.coloresPendientesMigracion.forEach((colorId, claveVieja) => {
        const candidatos = filasPorNombre.get(claveVieja) || [];

        // Caso v1: solo nombre y hoy existe una única fila con ese nombre.
        // Si ya hay una entrada con la pk nueva, esa gana.
        if (candidatos.length === 1) {
            const pk = pkColorFila(candidatos[0]);
            if (!estadoApp.coloresIngredientes.has(pk)) {
                estadoApp.coloresIngredientes.set(pk, colorId);
            }
            return;
        }

        // Varias filas con el mismo nombre: no hay forma de saber la unidad.
        // Se descarta la entrada vieja para no pintar la fila equivocada.
        if (candidatos.length > 1) return;

        // Caso intermedio: "nombre|unidad" -> "nombre::unidad"
        if (claveVieja.includes('|')) {
            const corte = claveVieja.indexOf('|');
            const unidadVieja = normalizarUnidadMedida(claveVieja.slice(corte + 1));
            const pk = `${claveVieja.slice(0, corte)}${window.SEPARADOR_PK_COLOR}${unidadVieja}`;

            if (pksValidas.has(pk) && !estadoApp.coloresIngredientes.has(pk)) {
                estadoApp.coloresIngredientes.set(pk, colorId);
            }
        }
    });

    estadoApp.coloresPendientesMigracion.clear();
    estadoApp.versionColoresCargada = window.SCHEMA_VERSION_COLORES;

    // Primero el mapa y después la versión: si algo falla, se reintenta
    // la migración en el próximo arranque.
    persistirColoresFilas();
    persistirVersionColores();
}



function mostrarMensajeEnTabla(tbody, mensaje, { error = false } = {}) {
    if (!tbody) return;

    limpiarSeleccionFilas();
    tbody.innerHTML = '';

    const fila = document.createElement('tr');
    const celda = document.createElement('td');
    celda.colSpan = 6;
    celda.className = error ? 'tabla-mensaje tabla-mensaje-error' : 'tabla-mensaje';
    celda.textContent = mensaje;

    fila.appendChild(celda);
    tbody.appendChild(fila);
}



function mostrarMenuContextual(menu, x, y, targetElement = null) {
    cerrarMenuContextual();

    if (targetElement) {
        targetElement.classList.add('context-target');
    }

    menu.classList.add('context-menu');
    // Evita que el clic derecho sobre el propio menú abra otro menú
    menu.addEventListener('contextmenu', (e) => e.preventDefault());

    document.body.appendChild(menu);

    // Se mide ya insertado para que no se salga de la ventana
    const margen = 4;
    const rect = menu.getBoundingClientRect();
    const posX = Math.min(x, window.innerWidth - rect.width - margen);
    const posY = Math.min(y, window.innerHeight - rect.height - margen);

    menu.style.left = `${Math.max(margen, posX)}px`;
    menu.style.top = `${Math.max(margen, posY)}px`;
}



function moverArrastreFilas(evento) {
    const estado = estadoApp.estadoArrastreFilas;
    if (!estado) return;

    // Si el botón izquierdo ya no está preso (por ejemplo, se soltó fuera de
    // la ventana y no llegó el mouseup), se cierra el arrastre.
    if ((evento.buttons & 1) === 0) {
        terminarArrastreFilas();
        return;
    }

    const fila = filaBajoElPuntero(evento);

    if (fila) {
        const indice = estado.indiceFila.get(fila);
        if (indice !== undefined) {
            evento.preventDefault();
            estado.actual = indice;

            // El diff es a nivel de filas (unas pocas clases por movimiento),
            // así que se aplica al instante sin rAF ni repintado de la tabla.
            aplicarRangoSeleccionFilas();
        }
    }

    // Aunque el puntero esté fuera de las filas, acercarse al borde superior
    // o inferior del contenedor desplaza la tabla para seguir seleccionando.
    estado.ultimoX = evento.clientX;
    actualizarDireccionAutoScroll(estado, evento.clientY);
}



function nombreArchivoExportacion(extension) {
    const base = tituloExportacion()
        .replace(/[\\/:*?"<>|]+/g, '-')
        .replace(/\s+/g, ' ')
        .trim() || 'consolidado';

    const hoy = new Date();
    const marca = [
        hoy.getFullYear(),
        String(hoy.getMonth() + 1).padStart(2, '0'),
        String(hoy.getDate()).padStart(2, '0')
    ].join('-');

    return `${base} ${marca}.${extension}`;
}



function nombreColor(colorId) {
    if (!colorId) return '';
    return colorId.charAt(0).toUpperCase() + colorId.slice(1);
}



function obtenerFilasPorColor() {
    const filasPorColor = new Map();
    window.COLORES_INGREDIENTE.forEach(color => filasPorColor.set(color.id, []));

    document.querySelectorAll('#tablaConsolidadaBody tr').forEach(fila => {
        const idFila = fila.dataset.idFila;
        if (!idFila) return;

        const colorId = estadoApp.coloresIngredientes.get(idFila);
        if (!colorId || !filasPorColor.has(colorId)) return;

        const nombre = fila.querySelector('strong')?.textContent.trim() || idFila;
        const unidad = fila.children[2]?.textContent.trim() || '';
        const etiqueta = unidad ? `${nombre} (${unidad})` : nombre;

        filasPorColor.get(colorId).push({ idFila, etiqueta });
    });

    filasPorColor.forEach(filas => {
        filas.sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es'));
    });

    return filasPorColor;
}



function parsearNumeroTabla(valor) {
    const texto = String(valor ?? '').trim();
    if (texto === '') return NaN;

    const limpio = texto.replace(/[^\d.,+-]/g, '');
    if (!limpio) return NaN;

    const tieneComa = limpio.includes(',');
    const tienePunto = limpio.includes('.');
    let normalizado = limpio;

    if (tieneComa && tienePunto) {
        // Con ambos separadores, el último es el decimal.
        normalizado = limpio.lastIndexOf(',') > limpio.lastIndexOf('.')
            ? limpio.replace(/\./g, '').replace(',', '.')
            : limpio.replace(/,/g, '');
    } else if (tieneComa) {
        // La coma es decimal en "coma"; en los demás formatos separa miles.
        normalizado = formatoNumerosActivo() === 'coma'
            ? limpio.replace(',', '.')
            : limpio.replace(/,/g, '');
    } else if (tienePunto && formatoNumerosActivo() === 'coma') {
        // En "coma" el punto solo puede ser separador de miles, salvo que
        // parezca un decimal tecleado a la inglesa ("1.5").
        const partes = limpio.split('.');
        const pareceMiles = partes.length > 2
            || (partes.length === 2 && partes[1].length === 3 && partes[0].length > 0);
        normalizado = pareceMiles ? limpio.replace(/\./g, '') : limpio;
    }

    const numero = Number.parseFloat(normalizado);
    return Number.isFinite(numero) ? numero : NaN;
}



function pasoAutoScrollFilas() {
    estadoApp.frameAutoScrollFilas = null;

    const estado = estadoApp.estadoArrastreFilas;
    if (!estado || !estado.direccionScroll || !estado.contenedorScroll) return;

    const contenedor = estado.contenedorScroll;
    const antes = contenedor.scrollTop;
    contenedor.scrollTop = antes + estado.direccionScroll * 14;

    if (contenedor.scrollTop === antes) {
        estado.direccionScroll = 0;
        return;
    }

    if (!estado.tabla) {
        estado.direccionScroll = 0;
        return;
    }

    // Se toma la fila que quedó en el borde visible (no la siguiente del
    // array), para que la selección siga exactamente lo que el usuario ve.
    const rectContenedor = contenedor.getBoundingClientRect();
    const rectTabla = estado.tabla.getBoundingClientRect();
    const arriba = Math.max(rectContenedor.top, rectTabla.top) + 4;
    const abajo = Math.min(rectContenedor.bottom, rectTabla.bottom) - 4;
    const y = estado.direccionScroll > 0 ? abajo : arriba;
    const x = Math.min(
        Math.max(estado.ultimoX, rectContenedor.left + 8),
        rectContenedor.right - 8
    );
    const enPunto = document.elementFromPoint(x, y);
    const fila = enPunto instanceof Element
        ? enPunto.closest('#tablaConsolidadaBody tr[data-id-fila]')
        : null;
    const indice = fila ? estado.indiceFila.get(fila) : undefined;

    if (indice !== undefined) {
        estado.actual = indice;
        aplicarRangoSeleccionFilas();
    }

    estadoApp.frameAutoScrollFilas = requestAnimationFrame(pasoAutoScrollFilas);
}



function persistirColoresFilas() {
    const guardar = () => {
        const colores = Object.fromEntries(estadoApp.coloresIngredientes);
        const total = Object.keys(colores).length;

        console.log(`[colores] Persistiendo ${total} color(es) en el store...`);

        return guardarColoresFilas({ colores })
            .then(() => console.log(`[colores] Store OK: ${total} color(es) guardados.`));
    };

    estadoApp.persistenciaColoresCola = estadoApp.persistenciaColoresCola
        .then(() => estadoApp.coloresCargadosPromise || Promise.resolve())
        .then(guardar)
        .catch((error) => {
            console.error('No se pudieron guardar los colores de las filas:', error);
        });
}



function persistirVersionColores() {
    const version = estadoApp.versionColoresCargada || window.SCHEMA_VERSION_COLORES;

    estadoApp.persistenciaColoresCola = estadoApp.persistenciaColoresCola
        .then(() => estadoApp.coloresCargadosPromise || Promise.resolve())
        .then(() => guardarVersionColoresFilas({ version }))
        .catch((error) => {
            console.error('No se pudo guardar la versión del esquema de colores:', error);
        });
}



function pintarControlCodigo(td, item, opciones) {
    td.innerHTML = '';

    const codigo = item.codigo_seleccionado || '';
    const coincide = opciones.some(o => o.codigo === codigo);

    if (opciones.length === 0 || (codigo && !coincide)) {
        td.appendChild(crearInputCodigo(item, opciones, td));
    } else {
        td.appendChild(crearSelectCodigo(item, opciones, td));
    }
}



function pintarFilaPorId(idFila, colorId) {
    pintarFilasPorIds([idFila], colorId);
}



function pintarFilasPorIds(idsFilas, colorId) {
    const ids = new Set(idsFilas || []);
    if (ids.size === 0) return;

    const color = colorId ? (window.COLORES_POR_ID.get(colorId) || '') : '';

    document.querySelectorAll('#tablaConsolidadaBody tr[data-id-fila]').forEach(fila => {
        if (ids.has(fila.dataset.idFila)) {
            fila.style.backgroundColor = color;
        }
    });

    // Si hay un filtro activo, pintar o quitar color puede cambiar la
    // visibilidad de esas filas: se recalcula sin repintar la tabla.
    reaplicarFiltroColor();
}



function pintarTablaConsolidada(datos) {
    const tbody = document.getElementById('tablaConsolidadaBody');
    if (!tbody) return;

    // Se conserva `estadoApp.filasSeleccionadas` (Set de idFila) para
    // re-aplicarla tras el render; solo se cancela un arrastre en curso.
    estadoApp.estadoArrastreFilas = null;
    document.body.classList.remove('arrastrando-filas');

    tbody.innerHTML = '';

    datos.forEach(item => {
        const tr = document.createElement('tr');
        tr.dataset.idFila = pkColorFila(item);
        tr.innerHTML = `
            <td><strong>${item.nombre}</strong></td>
            <td></td>
            <td>${item.unidad}</td>
            <td class="celda-cantidad"></td>
            <td class="celda-cantidad-total"></td>
            <td>
                <input type="text" class="input-comentario" placeholder="Escribe un comentario..." style="width: 100%; border: 1px solid #ccc; border-radius: 4px; padding: 4px; font-size: 12px;">
            </td>
        `;
        tr.children[1].replaceWith(crearCeldaCodigo(item));
        tr.children[3].replaceWith(crearCeldaCantidad(item));
        tr.children[4].replaceWith(crearCeldaCantidadTotal(item));
        tbody.appendChild(tr);
    });

    // Migra claves persistidas con esquemas viejos antes de aplicar colores.
    // No se limpian huérfanos aquí: la tabla puede ser un subconjunto y se
    // borrarían colores de otros ingredientes (ver limpiarColoresHuerfanos).
    migrarColoresLegacy(datos);

    aplicarColoresGuardados(tbody);
    asegurarColoresCargados(tbody, datos);

    reaplicarSeleccionFilas();
    aplicarFiltrosVisibilidad();
}


function pintarTablaConsolidadaConTotal(datos) {
    const tbody = document.getElementById('tablaConsolidadaBody');
    if (!tbody) return;

    estadoApp.estadoArrastreFilas = null;
    document.body.classList.remove('arrastrando-filas');

    tbody.innerHTML = '';

    datos.forEach(item => {
        const estado = ingredientePorIdFila(pkColorFila(item));

        if (estado) {
            const base = Number(item.cantidad) || 0;

            // Factor efectivo del cálculo (cantidad -> total). Sirve para
            // recalcular el total si después cambia la cantidad base.
            estado.factorTotal = base > 0 ? item.cantidad_total / base : null;

            // Solo se sincroniza el total derivado si el usuario no lo fijó.
            if (!estado.totalModificadoManualmente) {
                estado.cantidad_total = item.cantidad_total;
            }
        }

        const tr = document.createElement('tr');
        tr.dataset.idFila = pkColorFila(item);
        tr.innerHTML = `
            <td><strong>${item.nombre}</strong></td>
            <td></td>
            <td>${item.unidad}</td>
            <td class="celda-cantidad"></td>
            <td class="celda-cantidad-total"></td>
            <td>
                <input type="text" class="input-comentario" placeholder="Escribe un comentario..." style="width: 100%; border: 1px solid #ccc; border-radius: 4px; padding: 4px; font-size: 12px;">
            </td>
        `;
        tr.children[1].replaceWith(crearCeldaCodigo(item));
        tr.children[3].replaceWith(crearCeldaCantidad(item));
        tr.children[4].replaceWith(crearCeldaCantidadTotal(item));
        tbody.appendChild(tr);
    });

    migrarColoresLegacy(datos);
    aplicarColoresGuardados(tbody);
    asegurarColoresCargados(tbody, datos);

    reaplicarSeleccionFilas();
    aplicarFiltrosVisibilidad();
}



function pintarTotalFila(ingrediente) {
    if (!ingrediente) return;

    const idFila = pkColorFila(ingrediente);

    document.querySelectorAll('#tablaConsolidadaBody tr[data-id-fila]').forEach(fila => {
        if (fila.dataset.idFila !== idFila) return;

        const input = fila.querySelector('.input-cantidad-total');
        if (!input) return;

        input.value = valorTotalTexto(ingrediente);
        input.classList.toggle(
            'total-modificado-manualmente',
            Boolean(ingrediente.totalModificadoManualmente)
        );
        input.title = tituloInputTotal(ingrediente);
    });
}



function pkColorFila(fila) {
    const nombre = claveNombreIngrediente(fila);
    const unidad = normalizarUnidadMedida(fila?.unidad);
    return `${nombre}${window.SEPARADOR_PK_COLOR}${unidad}`;
}



function quitarColorFila(idFila) {
    quitarColorFilas([idFila]);
}



function quitarColorFilas(idsFilas) {
    const ids = Array.from(idsFilas || []).filter(Boolean);
    if (ids.length === 0) return;

    console.log(`[colores] quitarColorFilas: ${ids.length} fila(s)`);

    ids.forEach(id => estadoApp.coloresIngredientes.delete(id));
    pintarFilasPorIds(ids, null);
    persistirColoresFilas();
}



function quitarFiltroColor() {
    estadoApp.coloresFiltroActivos.clear();
    sincronizarCheckboxesFiltro();
    reaplicarFiltroColor();
    actualizarIndicadorFiltroColor();

    console.log('[filtro-color] Filtro limpiado: se muestran todas las filas.');
}



// --- BÚSQUEDA EN LA TABLA CONSOLIDADA ---
// La búsqueda resalta coincidencias en vivo y, de forma opcional, aísla las
// filas que coinciden. Convive con el filtro por color: una fila se ve solo si
// pasa ambos filtros.

const RETRASO_BUSQUEDA_MS = 150;

// Instancia de debounce creada en `initTablaResultados` (el input ya existe).
let busquedaDebounced = null;

function textoCodigoFila(fila) {
    const celda = fila.children[1];
    if (!celda) return '';

    // El código puede estar en un <select> del diccionario o en un input manual.
    const control = celda.querySelector('select, input');
    return control ? (control.value || '') : (celda.textContent || '');
}

function filaCoincideBusqueda(fila, terminoNormalizado) {
    if (!terminoNormalizado) return true;

    const nombre = normalizarBusqueda(fila.children[0]?.textContent || '');
    if (nombre.includes(terminoNormalizado)) return true;

    return normalizarBusqueda(textoCodigoFila(fila)).includes(terminoNormalizado);
}

function filaPasaFiltroColor(fila) {
    if (estadoApp.coloresFiltroActivos.size === 0) return true;

    const colorId = estadoApp.coloresIngredientes.get(fila.dataset.idFila) || null;
    return colorId
        ? estadoApp.coloresFiltroActivos.has(colorId)
        : estadoApp.coloresFiltroActivos.has(window.FILTRO_SIN_COLOR);
}

function desplazarAPrimeraCoincidencia(fila) {
    const contenedor = buscarContenedorDesplazable(fila);
    if (!contenedor) return;

    const rectFila = fila.getBoundingClientRect();
    const rectContenedor = contenedor.getBoundingClientRect();

    // Solo se mueve si la fila quedó fuera de la zona visible.
    if (rectFila.top >= rectContenedor.top && rectFila.bottom <= rectContenedor.bottom) return;

    contenedor.scrollTop += (rectFila.top - rectContenedor.top)
        - (rectContenedor.height / 2)
        + (rectFila.height / 2);
}

// Limpieza explícita del resaltado de búsqueda en el DOM. Al vaciar el término
// se recorre la tabla y se quita la clase de todas las filas (no solo de las
// que ya no coinciden) para que no queden restos visuales del estado anterior.
function limpiarResaltadoBusqueda(tbody = document.getElementById('tablaConsolidadaBody')) {
    if (!tbody) return;

    tbody.querySelectorAll('tr.fila-coincide-busqueda').forEach(fila => {
        fila.classList.remove('fila-coincide-busqueda');
    });
}

function actualizarEstadoBusqueda(termino, coincidencias) {
    const contador = document.getElementById('busquedaContador');
    const boton = document.getElementById('btnAislarBusqueda');
    const etiquetaBoton = document.getElementById('aislarBusquedaLabel');
    const limpiar = document.getElementById('btnLimpiarBusqueda');

    if (limpiar) limpiar.hidden = !termino;

    if (contador) {
        if (!termino) {
            contador.hidden = true;
            contador.textContent = '';
        } else {
            contador.hidden = false;
            contador.textContent = coincidencias === 0
                ? 'Sin coincidencias'
                : `${coincidencias} ${coincidencias === 1 ? 'coincidencia' : 'coincidencias'}`;
        }
    }

    if (boton) {
        // Solo se ofrece aislar cuando hay algo que aislar.
        const mostrar = Boolean(termino) && coincidencias > 0;
        const textoBoton = estadoApp.modoAislado ? 'Mostrar todas' : 'Mostrar solo coincidencias';

        boton.hidden = !mostrar;
        boton.classList.toggle('is-active', estadoApp.modoAislado && mostrar);
        boton.setAttribute('aria-pressed', String(estadoApp.modoAislado && mostrar));
        boton.title = textoBoton;
        boton.setAttribute('aria-label', textoBoton);

        if (etiquetaBoton) etiquetaBoton.textContent = textoBoton;
    }
}

// Punto único de verdad de la visibilidad de filas: aplica el filtro por color,
// el resaltado de búsqueda y el aislamiento de coincidencias.
function aplicarFiltrosVisibilidad({ desplazar = false } = {}) {
    const tbody = document.getElementById('tablaConsolidadaBody');
    if (!tbody) return;

    const termino = normalizarBusqueda(estadoApp.terminoBusqueda);
    estadoApp.filtroColorActivo = estadoApp.coloresFiltroActivos.size > 0;
    const hayFiltroColor = estadoApp.filtroColorActivo;

    // Sin término no debe quedar ningún resaltado de búsqueda: se limpia
    // explícitamente antes de recalcular la visibilidad de las filas.
    if (!termino) limpiarResaltadoBusqueda(tbody);

    let visibles = 0;
    let coincidencias = 0;
    let primeraCoincidencia = null;

    tbody.querySelectorAll('tr[data-id-fila]').forEach(fila => {
        // Cascada: primero el color, luego la búsqueda sobre lo que ya pasó.
        const pasaColor = filaPasaFiltroColor(fila);
        const coincide = pasaColor && filaCoincideBusqueda(fila, termino);

        fila.classList.toggle('fila-coincide-busqueda', Boolean(termino) && coincide);

        if (coincide) {
            coincidencias++;
            if (!primeraCoincidencia) primeraCoincidencia = fila;
        }

        const visible = estadoApp.modoAislado ? coincide : pasaColor;

        fila.hidden = !visible;
        if (visible) visibles++;
    });

    const hayFiltroEfectivo = hayFiltroColor
        || (estadoApp.modoAislado && Boolean(termino));

    let mensajeVacio = 'Ninguna fila coincide con los colores seleccionados.';
    if (hayFiltroColor && estadoApp.modoAislado && termino) {
        mensajeVacio = 'Ninguna fila coincide con los filtros activos.';
    } else if (estadoApp.modoAislado && termino) {
        mensajeVacio = 'Ninguna fila coincide con la búsqueda.';
    }

    actualizarAvisoFiltroVacio(tbody, hayFiltroEfectivo, visibles, mensajeVacio);
    actualizarEstadoBusqueda(termino, coincidencias);

    if (desplazar && primeraCoincidencia) {
        desplazarAPrimeraCoincidencia(primeraCoincidencia);
    }
}

function contarCoincidenciasBusqueda() {
    const tbody = document.getElementById('tablaConsolidadaBody');
    const termino = normalizarBusqueda(estadoApp.terminoBusqueda);
    if (!tbody || !termino) return 0;

    let total = 0;
    tbody.querySelectorAll('tr[data-id-fila]').forEach(fila => {
        if (filaPasaFiltroColor(fila) && filaCoincideBusqueda(fila, termino)) total++;
    });
    return total;
}

function aplicarBusquedaTabla({ desplazar = true } = {}) {
    aplicarFiltrosVisibilidad({ desplazar });
}

function alternarAislamientoBusqueda() {
    if (!normalizarBusqueda(estadoApp.terminoBusqueda)) return;
    if (contarCoincidenciasBusqueda() === 0) return;

    estadoApp.modoAislado = !estadoApp.modoAislado;
    aplicarFiltrosVisibilidad();
}

function limpiarBusquedaTabla({ mantenerFoco = false } = {}) {
    estadoApp.terminoBusqueda = '';
    estadoApp.modoAislado = false;

    const input = document.getElementById('busquedaTabla');
    if (input && input.value !== '') input.value = '';

    if (busquedaDebounced) busquedaDebounced.cancelar();

    // Limpieza inmediata del DOM: no se espera al debounce ni al re-render.
    limpiarResaltadoBusqueda();

    aplicarFiltrosVisibilidad();

    if (mantenerFoco && input) input.focus();
}

function inicializarBusquedaTabla() {
    const input = document.getElementById('busquedaTabla');
    if (!input) return;

    busquedaDebounced = debounce(() => {
        estadoApp.terminoBusqueda = input.value;
        if (!normalizarBusqueda(input.value)) estadoApp.modoAislado = false;
        aplicarBusquedaTabla({ desplazar: true });
    }, RETRASO_BUSQUEDA_MS);

    input.addEventListener('input', () => {
        const limpiar = document.getElementById('btnLimpiarBusqueda');
        if (limpiar) limpiar.hidden = input.value.trim() === '';

        busquedaDebounced();
    });

    input.addEventListener('keydown', evento => {
        if (evento.key === 'Escape') {
            evento.preventDefault();
            limpiarBusquedaTabla({ mantenerFoco: true });
            return;
        }

        if (evento.key === 'Enter') {
            evento.preventDefault();
            // Enter aplica lo escrito sin esperar al debounce y alterna el aislamiento.
            busquedaDebounced.cancelar();
            estadoApp.terminoBusqueda = input.value;

            if (normalizarBusqueda(input.value) && contarCoincidenciasBusqueda() > 0) {
                estadoApp.modoAislado = !estadoApp.modoAislado;
            }

            aplicarFiltrosVisibilidad({ desplazar: true });
        }
    });

    const btnAislar = document.getElementById('btnAislarBusqueda');
    if (btnAislar) {
        btnAislar.addEventListener('click', alternarAislamientoBusqueda);
    }

    const btnLimpiar = document.getElementById('btnLimpiarBusqueda');
    if (btnLimpiar) {
        btnLimpiar.addEventListener('click', () => {
            limpiarBusquedaTabla({ mantenerFoco: true });
        });
    }
}

function reaplicarFiltroColor() {
    aplicarFiltrosVisibilidad();
}



function reformatearCantidadesTabla() {
    const tbody = document.getElementById('tablaConsolidadaBody');
    if (!tbody) return;

    tbody.querySelectorAll('tr[data-id-fila]').forEach(fila => {
        const ingrediente = ingredientePorIdFila(fila.dataset.idFila);
        if (!ingrediente) return;

        const inputCantidad = fila.querySelector('.input-cantidad');
        if (inputCantidad) {
            inputCantidad.value = formatearCantidad(ingrediente.cantidad);
        }

        const inputTotal = fila.querySelector('.input-cantidad-total');
        if (inputTotal) {
            inputTotal.value = valorTotalTexto(ingrediente);
        }
    });
}



function restaurarCantidadOriginal(idFila) {
    const ingrediente = ingredientePorIdFila(idFila);
    if (!ingrediente || !ingrediente.modificadoManualmente) return;

    ingrediente.cantidad = Number(ingrediente.cantidadOriginal) || 0;
    ingrediente.modificadoManualmente = false;

    // Restaurar la cantidad también devuelve el total a su valor derivado.
    actualizarTotalTrasCambioCantidad(ingrediente);

    // La tabla puede tener más de una fila con la misma pk.
    document.querySelectorAll('#tablaConsolidadaBody tr[data-id-fila]').forEach(fila => {
        if (fila.dataset.idFila !== idFila) return;

        const input = fila.querySelector('.input-cantidad');
        if (!input) return;

        input.value = formatearCantidad(ingrediente.cantidad);
        input.classList.remove('modificada-manualmente');
        input.title = tituloInputCantidad(ingrediente);
    });
}



function restaurarTotalOriginal(idFila) {
    const ingrediente = ingredientePorIdFila(idFila);
    if (!ingrediente || !ingrediente.totalModificadoManualmente) return;

    ingrediente.totalModificadoManualmente = false;

    const factor = factorConocido(ingrediente);

    if (factor !== null && Number.isFinite(factor)) {
        ingrediente.cantidad_total = (Number(ingrediente.cantidad) || 0) * factor;
    } else {
        delete ingrediente.cantidad_total;
    }

    pintarTotalFila(ingrediente);
}



function seleccionarTodoElFiltroColor() {
    window.COLORES_INGREDIENTE.forEach(color => estadoApp.coloresFiltroActivos.add(color.id));
    estadoApp.coloresFiltroActivos.add(window.FILTRO_SIN_COLOR);

    sincronizarCheckboxesFiltro();
    reaplicarFiltroColor();
    actualizarIndicadorFiltroColor();

    console.log('[filtro-color] Seleccionados todos los colores.');
}



function sincronizarCheckboxesFiltro() {
    if (!estadoApp.menuFiltroColor) return;

    estadoApp.menuFiltroColor.querySelectorAll('input.color-filter-check').forEach(check => {
        const activo = estadoApp.coloresFiltroActivos.has(check.dataset.colorId);
        check.checked = activo;

        const fila = check.closest('.color-filter-item');
        if (fila) fila.classList.toggle('is-selected', activo);
    });

    const limpiar = estadoApp.menuFiltroColor.querySelector('.color-filter-clear');
    if (limpiar) limpiar.disabled = estadoApp.coloresFiltroActivos.size === 0;
}



function sincronizarCodigoSeleccionado(item, valor) {
    item.codigo_seleccionado = valor;

    const original = estadoApp.ingredientesConsolidados.find(
        ing => ing.nombre === item.nombre && ing.unidad === item.unidad
    );
    if (original) {
        original.codigo_seleccionado = valor;
        if (item.opciones_codigo) original.opciones_codigo = item.opciones_codigo;
    }
}



function terminarArrastreFilas() {
    if (!estadoApp.estadoArrastreFilas) return;

    detenerAutoScrollFilas();

    // El rango se aplica en cada movimiento; se reaplica por si el scroll
    // automático dejó una fila a medio actualizar.
    aplicarRangoSeleccionFilas();

    estadoApp.estadoArrastreFilas = null;
    document.body.classList.remove('arrastrando-filas');
}



function tituloExportacion() {
    const input = document.getElementById('tituloConsolidado');
    const titulo = (input?.value || '').trim();
    return titulo || 'Consolidado de ingredientes';
}



function tituloInputCantidad(ingrediente) {
    if (ingrediente?.modificadoManualmente) {
        return `Cantidad modificada manualmente (original: ${formatearCantidad(ingrediente.cantidadOriginal)}). ` +
            'Clic derecho en la fila para restaurar.';
    }

    return 'Cantidad editable. Clic derecho en la fila para restaurar el valor original.';
}



function tituloInputTotal(ingrediente) {
    return ingrediente?.totalModificadoManualmente
        ? 'Modificado manualmente'
        : 'Cantidad total editable. Clic derecho en la fila para restaurarla.';
}



function valorTotalTexto(ingrediente) {
    const valor = ingrediente?.cantidad_total;
    if (valor === undefined || valor === null) return '';

    return formatearNumeroTabla(valor);
}



function filaBajoElPuntero(evento) {
    const objetivo = evento.target instanceof Element ? evento.target : null;
    const directa = objetivo?.closest('#tablaConsolidadaBody tr[data-id-fila]');
    if (directa) return directa;

    // El puntero puede estar fuera del tbody (borde o fuera de la tabla):
    // se resuelve por coordenadas para no perder el gesto.
    const enPunto = document.elementFromPoint(evento.clientX, evento.clientY);
    return enPunto instanceof Element
        ? enPunto.closest('#tablaConsolidadaBody tr[data-id-fila]')
        : null;
}



export function initTablaResultados() {
    const tablaConsolidadaBody = document.getElementById('tablaConsolidadaBody');
    if (tablaConsolidadaBody) {
        inicializarSeleccionFilas(tablaConsolidadaBody);
    }

    inicializarBusquedaTabla();
}

export {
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
    alternarAislamientoBusqueda,
    alternarColorFiltro,
    aplicarBusquedaTabla,
    aplicarCantidadManual,
    aplicarColoresGuardados,
    aplicarFiltrosVisibilidad,
    aplicarRangoSeleccionFilas,
    aplicarTotalManual,
    asegurarColoresCargados,
    avisarSinColumnasExportacion,
    buscarContenedorDesplazable,
    calcularVinculados,
    calcularVinculadosAutomatico,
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
    filasDelRangoSeleccion,
    filasParaAccionContextual,
    filasVisiblesTabla,
    flushColoresAlCerrar,
    formatearCantidad,
    formatearNumeroTabla,
    formatoNumerosActivo,
    incluirColoresExportacion,
    inicializarBusquedaTabla,
    inicializarSeleccionFilas,
    ingredientePorIdFila,
    limpiarBusquedaTabla,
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
    valorTotalTexto,
    filaBajoElPuntero
};

Object.assign(window, {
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
    alternarAislamientoBusqueda,
    alternarColorFiltro,
    aplicarBusquedaTabla,
    aplicarCantidadManual,
    aplicarColoresGuardados,
    aplicarFiltrosVisibilidad,
    aplicarRangoSeleccionFilas,
    aplicarTotalManual,
    asegurarColoresCargados,
    avisarSinColumnasExportacion,
    buscarContenedorDesplazable,
    calcularVinculados,
    calcularVinculadosAutomatico,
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
    inicializarBusquedaTabla,
    inicializarSeleccionFilas,
    initTablaResultados,
    limpiarBusquedaTabla,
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
});

function guardarColorFilas(idsFilas, colorId) {
    const ids = Array.from(idsFilas || []).filter(Boolean);
    if (ids.length === 0 || !window.COLORES_POR_ID.has(colorId)) return;

    console.log(`[colores] guardarColorFilas: ${ids.length} fila(s) -> ${colorId}`);

    ids.forEach(id => estadoApp.coloresIngredientes.set(id, colorId));
    window.window.pintarFilasPorIds(ids, colorId);
    window.window.persistirColoresFilas();
}




function guardarColorFila(idFila, colorId) {
    guardarColorFilas([idFila], colorId);
}




async function cargarColoresFilas() {
    try {
        const guardados = await obtenerColoresFilas();
        const claves = Object.keys(guardados || {});
        console.log(`[colores] Store leído: ${claves.length} clave(s).`, claves);

        // La versión es secundaria: si falla, la migración se apoya en el
        // formato de las claves y sigue siendo segura.
        try {
            const version = await obtenerVersionColoresFilas();
            estadoApp.versionColoresCargada = Number(version) || 0;
            console.log(`[colores] Versión del esquema en store: ${estadoApp.versionColoresCargada}`);
        } catch (error) {
            console.error('No se pudo leer la versión del esquema de colores:', error);
            estadoApp.versionColoresCargada = 0;
        }

        Object.entries(guardados || {}).forEach(([clave, colorId]) => {
            // Ignora ids de color desconocidos (paleta cambiada)
            if (!window.COLORES_POR_ID.has(colorId)) {
                console.warn(`[colores] Color desconocido "${colorId}" para "${clave}"; se ignora.`);
                return;
            }

            if (clave.includes(window.SEPARADOR_PK_COLOR)) {
                estadoApp.coloresIngredientes.set(clave, colorId);       // esquema actual
            } else {
                estadoApp.coloresPendientesMigracion.set(clave, colorId); // esquema viejo
            }
        });

        console.log(
            `[colores] En memoria: ${estadoApp.coloresIngredientes.size} actuales, ` +
            `${estadoApp.coloresPendientesMigracion.size} pendientes de migrar.`
        );

        // Sin entradas viejas: solo nos aseguramos de marcar el esquema actual.
        if (estadoApp.coloresPendientesMigracion.size === 0
            && estadoApp.versionColoresCargada < window.SCHEMA_VERSION_COLORES) {
            estadoApp.versionColoresCargada = window.SCHEMA_VERSION_COLORES;
            window.window.persistirVersionColores();
        }

        // Si la tabla ya está pintada, aplicamos los colores ahora mismo.
        const tbody = document.getElementById('tablaConsolidadaBody');
        if (tbody && tbody.querySelector('tr[data-id-fila]')) {
            window.window.aplicarColoresGuardados(tbody);
        }
    } catch (error) {
        estadoApp.cargaColoresFallida = true;
        console.error('No se pudieron cargar los colores de las filas:', error);
    } finally {
        estadoApp.coloresCargados = true;
    }

    return estadoApp.coloresIngredientes;
}





Object.assign(window, {
    guardarColorFilas,
    guardarColorFila,
    cargarColoresFilas
});

export { guardarColorFilas, guardarColorFila, cargarColoresFilas };
