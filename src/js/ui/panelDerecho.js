import {
    estadoApp,
    GRUPOS_POR_PAGINA_POR_DEFECTO,
    GRUPOS_POR_PAGINA_MAX
} from '../core/estado.js';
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

// panelDerecho

function renderizarSecciones(secciones, contenedor) {
    // Guardamos copia profunda para trabajar con ella
    estadoApp.seccionesActuales = JSON.parse(JSON.stringify(secciones));
    contenedor.innerHTML = '';

    estadoApp.seccionesActuales.forEach(seccion => {
        const li = document.createElement('li');
        li.innerHTML = `
            <span class="section-name">${seccion.nombre}</span>
            <input class="input-alumnos" type="number" value="${seccion.alumnos}" min="0" data-id="${seccion.id}">
            <div class="proporcion-wrapper">
                <input class="input-proporcion" type="number" value="${seccion.proporcion}" min="0" max="100" data-id="${seccion.id}">
                <span class="proporcion-symbol">%</span>
            </div>
            <button class="btn-delete-section" data-id="${seccion.id}" title="Eliminar sección">
                <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
        `;

        const inputAlumnos = li.querySelector('.input-alumnos');
        const inputProporcion = li.querySelector('.input-proporcion');
        const btnDelete = li.querySelector('.btn-delete-section');

        inputAlumnos.addEventListener('input', (e) => {
            const id = parseInt(e.target.dataset.id);
            const sec = estadoApp.seccionesActuales.find(s => s.id === id);
            if (sec) sec.alumnos = parseInt(e.target.value) || 0;
        });

        inputProporcion.addEventListener('input', (e) => {
            const id = parseInt(e.target.dataset.id);
            const sec = estadoApp.seccionesActuales.find(s => s.id === id);
            if (sec) sec.proporcion = parseFloat(e.target.value) || 0.0;
        });

        // Al confirmar la edición (blur/Enter) se puede reajustar la proporción
        // automáticamente si el interruptor está activo. Se usa `change` y no
        // `input` para no repintar mientras el usuario escribe.
        inputAlumnos.addEventListener('change', () => {
            calcularProporcionesAutomatico();
        });

        inputProporcion.addEventListener('change', () => {
            calcularProporcionesAutomatico();
        });

        // ✅ FIX: listener de eliminar
        btnDelete.addEventListener('click', () => {
            const id = parseInt(btnDelete.dataset.id);
            estadoApp.seccionesActuales = estadoApp.seccionesActuales.filter(s => s.id !== id);
            renderizarSecciones(estadoApp.seccionesActuales, contenedor);
        });

        contenedor.appendChild(li);
    });
}


// Evita que dos `change` seguidos (alumnos y proporción) lancen dos cálculos
// simultáneos y que el segundo pise el resultado del primero.
let calculandoProporcionesAutomatico = false;

// Recalcula las proporciones de las secciones actuales si el interruptor
// "Auto-calcular proporciones" está activo. El botón "Auto" sigue siendo
// manual e independiente de este ajuste.
async function calcularProporcionesAutomatico() {
    if (!estadoApp.ajustesProcesamiento?.autoCalcularProporciones) return false;
    if (calculandoProporcionesAutomatico) return false;
    if (estadoApp.seccionesActuales.length === 0) return false;

    // Sin alumnos no hay proporción que derivar: el cálculo dejaría todas las
    // secciones en 0 % y borraría proporciones escritas a mano. El botón "Auto"
    // manual conserva su comportamiento original.
    const hayAlumnos = estadoApp.seccionesActuales.some(
        seccion => (Number(seccion.alumnos) || 0) > 0
    );
    if (!hayAlumnos) return false;

    const sectionList = document.getElementById('sectionList');
    if (!sectionList) return false;

    calculandoProporcionesAutomatico = true;

    try {
        const seccionesAjustadas = await autoAjustarProporciones({
            secciones: estadoApp.seccionesActuales
        });

        // `renderizarSecciones` no dispara `change`, así que no hay bucle.
        renderizarSecciones(seccionesAjustadas, sectionList);
        return true;
    } catch (error) {
        console.warn('No se pudieron auto-calcular las proporciones:', error);
        return false;
    } finally {
        calculandoProporcionesAutomatico = false;
    }
}




function normalizarGruposPorPagina(valor) {
    const numero = Math.trunc(Number(valor));
    if (!Number.isFinite(numero) || numero < 1) return GRUPOS_POR_PAGINA_POR_DEFECTO;
    return Math.min(numero, GRUPOS_POR_PAGINA_MAX);
}




function aplicarGruposPorPagina(cantidad) {
    estadoApp.gruposPorPaginaActivo = normalizarGruposPorPagina(cantidad);

    const totalPaginas = Math.max(
        1,
        Math.ceil(estadoApp.gruposGuardadosCache.length / estadoApp.gruposPorPaginaActivo)
    );
    estadoApp.paginaGruposActual = Math.min(estadoApp.paginaGruposActual, totalPaginas - 1);

    const select = document.getElementById('ajusteGruposPorPagina');
    if (select) select.value = String(estadoApp.gruposPorPaginaActivo);

    renderizarGruposGuardados();
}




async function inicializarGruposVista() {
    try {
        const porPagina = await obtenerGruposPorPagina();

        estadoApp.gruposPorPaginaGuardado = normalizarGruposPorPagina(porPagina);
        estadoApp.gruposPorPaginaActivo = estadoApp.gruposPorPaginaGuardado;
    } catch (error) {
        console.error('No se pudo leer la configuración de la lista de grupos:', error);
    }
}




async function cargarGruposGuardados() {
    const savedList = document.getElementById('savedList');
    if (!savedList) return;

    try {
        estadoApp.gruposGuardadosCache = await obtenerGruposGuardados();

        // Una recarga (guardar, eliminar, importar) puede dejar la página actual
        // fuera de rango.
        const totalPaginas = Math.max(
            1,
            Math.ceil(estadoApp.gruposGuardadosCache.length / estadoApp.gruposPorPaginaActivo)
        );
        estadoApp.paginaGruposActual = Math.min(estadoApp.paginaGruposActual, totalPaginas - 1);

        renderizarGruposGuardados();
        // Las secciones de los grupos también definen el multiplicador de
        // cada hoja en el panel izquierdo.
        window.actualizarPanelVinculaciones();
    } catch (error) {
        console.error("Error al cargar grupos guardados:", error);
    }
}




function renderizarGruposGuardados() {
    const savedList = document.getElementById('savedList');
    if (!savedList) return;

    savedList.innerHTML = '';

    // `data-index` es el índice global: "Usar" funciona igual en cualquier página.
    const inicio = estadoApp.paginaGruposActual * estadoApp.gruposPorPaginaActivo;
    const visibles = estadoApp.gruposGuardadosCache.slice(inicio, inicio + estadoApp.gruposPorPaginaActivo);

    visibles.forEach((grupo, offset) => {
        const index = inicio + offset;
        const li = document.createElement('li');
        const nombreSeguro = escaparHtml(grupo.nombre);
        // El `title` permite ver el nombre completo si el ancho lo recorta.
        li.innerHTML = `
            <span class="saved-name" title="${nombreSeguro}">${nombreSeguro}</span>
            <button class="btn-use-group" data-index="${index}" type="button">Usar</button>
            <button class="btn-delete-saved" data-nombre="${nombreSeguro}" title="Eliminar grupo">
                <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
        `;
        savedList.appendChild(li);
    });

    savedList.querySelectorAll('.btn-use-group').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const button = e.target.closest('.btn-use-group');
            const index = parseInt(button.dataset.index, 10);
            const grupo = estadoApp.gruposGuardadosCache[index];
            if (grupo) usarGrupoGuardado(grupo);
        });
    });

    savedList.querySelectorAll('.btn-delete-saved').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const button = e.target.closest('.btn-delete-saved');
            const nombre = button.dataset.nombre;
            if (confirm(`¿Estás seguro de que quieres eliminar el grupo "${nombre}"?`)) {
                try {
                    await eliminarGrupo({ nombreGrupo: nombre });
                    window.quitarGrupoDeVinculaciones(nombre);
                    await cargarGruposGuardados();
                } catch (error) {
                    mostrarToast("Error al eliminar el grupo: " + error, 'error');
                }
            }
        });
    });

    actualizarPaginacionGrupos();
}




function actualizarPaginacionGrupos() {
    const contenedor = document.getElementById('savedPagination');
    if (!contenedor) return;

    const total = estadoApp.gruposGuardadosCache.length;

    // Si todo cabe en una página, no hay nada que navegar.
    if (total <= estadoApp.gruposPorPaginaActivo) {
        contenedor.hidden = true;
        return;
    }

    const totalPaginas = Math.max(1, Math.ceil(total / estadoApp.gruposPorPaginaActivo));
    const info = document.getElementById('savedPaginationInfo');
    const btnAnterior = document.getElementById('btnGruposAnterior');
    const btnSiguiente = document.getElementById('btnGruposSiguiente');

    contenedor.hidden = false;
    if (info) info.textContent = `Página ${estadoApp.paginaGruposActual + 1} de ${totalPaginas}`;
    if (btnAnterior) btnAnterior.disabled = estadoApp.paginaGruposActual <= 0;
    if (btnSiguiente) btnSiguiente.disabled = estadoApp.paginaGruposActual >= totalPaginas - 1;
}




function irPaginaGrupos(delta) {
    const totalPaginas = Math.max(
        1,
        Math.ceil(estadoApp.gruposGuardadosCache.length / estadoApp.gruposPorPaginaActivo)
    );
    const destino = estadoApp.paginaGruposActual + delta;
    if (destino < 0 || destino >= totalPaginas) return;

    estadoApp.paginaGruposActual = destino;
    renderizarGruposGuardados();
}




async function eliminarTodosLosGrupos() {
    // Primero se pide confirmación y se espera la respuesta del usuario.
    const confirmado = await preguntarDialogo(
        '¿Estás seguro de que deseas eliminar TODOS los grupos guardados? Esta acción no se puede deshacer.',
        {
            title: 'Eliminar todos los grupos',
            kind: 'warning',
            okLabel: 'Eliminar',
            cancelLabel: 'Cancelar'
        }
    );

    if (!confirmado) return;

    // Solo se limpia el panel de edición si estaba mostrando un grupo guardado.
    const inputTitulo = document.getElementById('groupTitle');
    const nombreEnPanel = inputTitulo ? inputTitulo.value : '';
    const grupoSeleccionado = estadoApp.gruposGuardadosCache.some(
        grupo => grupo.nombre === nombreEnPanel
    );

    try {
        // Primero el Store: si el borrado falla, la interfaz no se toca.
        await eliminarTodosLosGruposGuardados();

        // Limpieza del estado en memoria.
        estadoApp.gruposGuardadosCache = [];
        estadoApp.paginaGruposActual = 0;

        // Las hojas no deben quedar vinculadas a grupos que ya no existen.
        estadoApp.vinculacionesHojasGrupos.clear();
        window.persistirVinculaciones();
        window.actualizarPanelVinculaciones();

        if (grupoSeleccionado) {
            if (inputTitulo) inputTitulo.value = 'Nuevo Grupo';

            estadoApp.seccionesActuales = [];
            const sectionList = document.getElementById('sectionList');
            if (sectionList) renderizarSecciones([], sectionList);
        }

        renderizarGruposGuardados();
    } catch (error) {
        mostrarToast('Error al eliminar los grupos: ' + error, 'error');
        await cargarGruposGuardados();
    }
}




function usarGrupoGuardado(grupo) {
    const inputTitulo = document.getElementById('groupTitle');
    if (inputTitulo) inputTitulo.value = grupo.nombre;

    // Reasignar IDs consecutivos al cargar
    const seccionesNormalizadas = grupo.secciones.map((s, i) => ({
        ...s,
        id: i + 1
    }));

    const sectionList = document.getElementById('sectionList');
    if (sectionList) renderizarSecciones(seccionesNormalizadas, sectionList);
}




function preguntarConflictoGrupo(nombre, cantidadNuevas) {
    return new Promise(resolve => {
        let decidido = false;

        const overlay = document.createElement('div');
        overlay.className = 'colors-modal-overlay';
        overlay.id = 'modalConflictoGrupo';

        const cerrar = (decision) => {
            if (decidido) return;
            decidido = true;
            document.removeEventListener('keydown', alEscape);
            overlay.remove();
            resolve(decision);
        };

        const alEscape = (evento) => {
            if (evento.key !== 'Escape') return;
            evento.preventDefault();
            cerrar('cancelar');
        };

        overlay.addEventListener('mousedown', evento => {
            if (evento.target === overlay) cerrar('cancelar');
        });

        const modal = document.createElement('div');
        modal.className = 'colors-modal import-conflict-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-labelledby', 'conflictoGrupoTitulo');

        const header = document.createElement('div');
        header.className = 'colors-modal-header';

        const titulo = document.createElement('div');
        titulo.className = 'colors-modal-title';
        titulo.id = 'conflictoGrupoTitulo';
        titulo.textContent = 'El grupo ya existe';

        header.appendChild(titulo);

        const body = document.createElement('div');
        body.className = 'import-conflict-body';

        const nombreFuerte = document.createElement('span');
        nombreFuerte.className = 'import-conflict-name';
        nombreFuerte.textContent = `"${nombre}"`;

        const pregunta = document.createElement('p');
        pregunta.append('Ya existe un grupo llamado ', nombreFuerte, '.');

        const detalle = document.createElement('p');
        detalle.className = 'import-conflict-hint';
        detalle.textContent = `El Excel aporta ${cantidadNuevas} `
            + `${cantidadNuevas === 1 ? 'sección' : 'secciones'}. `
            + 'Fusionar las agrega a las actuales; reemplazar borra las que tenía el grupo.';

        body.append(pregunta, detalle);

        const footer = document.createElement('div');
        footer.className = 'import-conflict-footer';

        const btnCancelar = document.createElement('button');
        btnCancelar.type = 'button';
        btnCancelar.className = 'settings-cancel';
        btnCancelar.textContent = 'Cancelar';
        btnCancelar.addEventListener('click', () => cerrar('cancelar'));

        const btnReemplazar = document.createElement('button');
        btnReemplazar.type = 'button';
        btnReemplazar.className = 'settings-danger';
        btnReemplazar.textContent = 'Reemplazar';
        btnReemplazar.addEventListener('click', () => cerrar('reemplazar'));

        const btnFusionar = document.createElement('button');
        btnFusionar.type = 'button';
        btnFusionar.className = 'settings-save';
        btnFusionar.textContent = 'Fusionar secciones';
        btnFusionar.addEventListener('click', () => cerrar('fusionar'));

        footer.append(btnCancelar, btnReemplazar, btnFusionar);
        modal.append(header, body, footer);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        document.addEventListener('keydown', alEscape);
        btnFusionar.focus();
    });
}




Object.assign(window, {
    renderizarSecciones,
    calcularProporcionesAutomatico,
    normalizarGruposPorPagina,
    aplicarGruposPorPagina,
    inicializarGruposVista,
    cargarGruposGuardados,
    renderizarGruposGuardados,
    actualizarPaginacionGrupos,
    irPaginaGrupos,
    eliminarTodosLosGrupos,
    usarGrupoGuardado,
    preguntarConflictoGrupo
});

export {
    renderizarSecciones,
    calcularProporcionesAutomatico,
    normalizarGruposPorPagina,
    aplicarGruposPorPagina,
    inicializarGruposVista,
    cargarGruposGuardados,
    renderizarGruposGuardados,
    actualizarPaginacionGrupos,
    irPaginaGrupos,
    eliminarTodosLosGrupos,
    usarGrupoGuardado,
    preguntarConflictoGrupo
};
