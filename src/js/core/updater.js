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
    estado.textContent = 'Buscando actualizaciones...';

    try {
        const update = await buscarActualizacion();

        if (!update) {
            estado.textContent = 'La aplicación está actualizada.';
            return;
        }

        const version = update.version || '';
        estado.textContent = `Descargando versión ${version}...`;

        await descargarActualizacion(update);

        const acepta = window.confirm(
            `¡Nueva versión ${version} lista!\n\nSe ha descargado en segundo plano. ¿Deseas reiniciar la aplicación ahora para aplicarla?\n\n(Si eliges Cancelar, se aplicará la próxima vez que abras la app).`
        );

        if (acepta) {
            estado.textContent = 'Instalando actualización...';
            await instalarActualizacion(update);
            await reiniciarAplicacion();
        } else {
            estado.textContent = 'Actualización descargada. Se aplicará al reiniciar.';
        }
    } catch (error) {
        console.warn('No se pudo verificar la actualización:', error);
        estado.textContent = 'No se pudo conectar con el servidor de actualizaciones.';
    } finally {
        boton.disabled = false;
        boton.textContent = textoOriginal;
    }
}