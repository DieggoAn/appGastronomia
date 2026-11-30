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

/**
 * Modal de confirmación personalizado (no bloqueante a nivel de hilo, pero
 * el flujo se detiene con await hasta que el usuario responde).
 * Devuelve una Promesa que se resuelve con true (reiniciar) o false (cancelar).
 */
function confirmarReinicio(version) {
    return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.className = 'colors-modal-overlay';
        overlay.style.zIndex = '10001';

        const modal = document.createElement('div');
        modal.className = 'colors-modal settings-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-labelledby', 'actualizacionTitulo');

        const header = document.createElement('div');
        header.className = 'colors-modal-header';

        const titulo = document.createElement('div');
        titulo.className = 'colors-modal-title';
        titulo.id = 'actualizacionTitulo';
        titulo.textContent = 'Actualización disponible';

        header.appendChild(titulo);

        const body = document.createElement('div');
        body.className = 'settings-body';

        const p = document.createElement('p');
        p.className = 'settings-note';
        p.textContent = `Se ha descargado la versión ${version}. ¿Deseas reiniciar la aplicación ahora para aplicarla?`;
        body.appendChild(p);

        const footer = document.createElement('div');
        footer.className = 'settings-actions';

        const btnCancelar = document.createElement('button');
        btnCancelar.type = 'button';
        btnCancelar.className = 'settings-cancel';
        btnCancelar.textContent = 'Cancelar';

        const btnReiniciar = document.createElement('button');
        btnReiniciar.type = 'button';
        btnReiniciar.className = 'settings-save';
        btnReiniciar.textContent = 'Reiniciar ahora';

        let resuelto = false;
        const cerrar = (valor) => {
            if (resuelto) return;
            resuelto = true;
            document.removeEventListener('keydown', onEscape);
            overlay.remove();
            resolve(valor);
        };

        const onEscape = (evento) => {
            if (evento.key === 'Escape') cerrar(false);
        };
        document.addEventListener('keydown', onEscape);

        btnCancelar.addEventListener('click', () => cerrar(false));
        btnReiniciar.addEventListener('click', () => cerrar(true));

        // Clic fuera del modal = cancelar.
        let clicIniciadoEnFondo = false;
        overlay.addEventListener('mousedown', (evento) => {
            clicIniciadoEnFondo = evento.target === overlay;
        });
        overlay.addEventListener('mouseup', (evento) => {
            if (clicIniciadoEnFondo && evento.target === overlay) cerrar(false);
            clicIniciadoEnFondo = false;
        });

        footer.append(btnCancelar, btnReiniciar);
        modal.append(header, body, footer);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        btnReiniciar.focus();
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