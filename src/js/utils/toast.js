// Notificaciones no bloqueantes ("toasts").
// Se apilan en #toast-container y desaparecen solas tras unos segundos.

export function mostrarToast(mensaje, tipo = 'exito') {
    const contenedor = document.getElementById('toast-container');
    if (!contenedor) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${tipo}`;
    toast.textContent = String(mensaje ?? '');
    contenedor.appendChild(toast);

    // Fuerza reflow para activar la transición de entrada.
    void toast.offsetWidth;
    toast.classList.add('toast-visible');

    const ocultar = () => {
        toast.classList.remove('toast-visible');
        toast.classList.add('toast-saliendo');
        setTimeout(() => toast.remove(), 250);
    };

    const temporizador = setTimeout(ocultar, 3000);

    toast.addEventListener('click', () => {
        clearTimeout(temporizador);
        ocultar();
    });
}