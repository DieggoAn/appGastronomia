// Lógica manual de actualización de la aplicación.
//
// Se invoca únicamente cuando el usuario pulsa "Buscar actualización" en
// Ajustes > General. No hay verificación automática al arrancar.

import {
    buscarActualizacion,
    descargarActualizacion,
    instalarActualizacion,
    reiniciarAplicacion
} from './tauriApi.js';

let eventosConectados = false;
let resolverConfirmacion = null;

// Conecta los eventos del modal estático en cuanto el módulo se carga
// (el DOM ya está disponible porque el script es type="module" al final del body).
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', conectarEventos, { once: true });
} else {
    conectarEventos();
}

function obtenerModal() {
    return document.getElementById('modalActualizacion');
}

function mostrarModal(version) {
    const modal = obtenerModal();
    if (!modal) return;
    const mensaje = document.getElementById('actualizacionMensaje');
    if (mensaje) {
        mensaje.textContent = `Se ha descargado la versión ${version}. ¿Deseas reiniciar la aplicación ahora para aplicarla?`;
    }
    modal.style.display = 'flex';
}

function ocultarModal() {
    const modal = obtenerModal();
    if (modal) modal.style.display = 'none';
}

function conectarEventos() {
    if (eventosConectados) return;
    const btnCancelar = document.getElementById('btnCancelarActualizacion');
    const btnReiniciar = document.getElementById('btnReiniciarActualizacion');
    if (!btnCancelar || !btnReiniciar) return;

    btnCancelar.addEventListener('click', () => {
        ocultarModal();
        if (resolverConfirmacion) {
            resolverConfirmacion(false);
            resolverConfirmacion = null;
        }
    });

    btnReiniciar.addEventListener('click', () => {
        ocultarModal();
        if (resolverConfirmacion) {
            resolverConfirmacion(true);
            resolverConfirmacion = null;
        }
    });

    // No se cierra al hacer clic fuera ni con Escape, para evitar accidentes.
    eventosConectados = true;
}

/**
 * Muestra el modal de confirmación y espera la respuesta del usuario.
 * Devuelve una Promesa que se resuelve con true (reiniciar) o false (cancelar).
 */
function confirmarReinicio(version) {
    return new Promise((resolve) => {
        conectarEventos();
        resolverConfirmacion = resolve;
        mostrarModal(version);
    });
}

/**
 * Verifica si hay una actualización disponible y la descarga/instala si el
 * usuario lo acepta. Actualiza el texto de `estado` y deshabilita `boton`
 * mientras trabaja.
 *
 * @param {{ boton: HTMLButtonElement, estado: HTMLElement }} opciones
 */
export async function verificarActualizacionManual({ boton, estado }) {
    if (!boton || !estado) return;

    const textoOriginal = boton.textContent;
    boton.disabled = true;
    if (estado.isConnected) estado.textContent = 'Buscando actualizaciones...';

    try {
        const update = await buscarActualizacion();

        if (!update) {
            if (estado.isConnected) estado.textContent = 'La aplicación está actualizada.';
            return;
        }

        const version = update.version || '';
        if (estado.isConnected) estado.textContent = `Descargando versión ${version}...`;

        await descargarActualizacion(update);

        // El flujo se detiene aquí hasta que el usuario responda en el modal.
        const acepta = await confirmarReinicio(version);

        if (acepta) {
            if (estado.isConnected) estado.textContent = 'Instalando actualización...';
            await instalarActualizacion(update);
            await reiniciarAplicacion();
        } else {
            if (estado.isConnected) estado.textContent = 'Actualización descargada. Se aplicará al reiniciar.';
        }
    } catch (error) {
        console.warn('No se pudo verificar la actualización:', error);
        if (estado.isConnected) estado.textContent = 'No se pudo conectar con el servidor de actualizaciones.';
    } finally {
        boton.disabled = false;
        boton.textContent = textoOriginal;
    }
}