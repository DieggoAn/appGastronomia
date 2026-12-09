// Utilidades puras compartidas por la interfaz.
// No acceden al DOM ni llaman a comandos de Tauri: reciben datos y devuelven datos.

// --- AUTOPROCESADO: DEBOUNCE Y CONTROL DE CONCURRENCIA ---
// Retrasa `fn` hasta que pasen `delay` ms sin nuevas llamadas. Si `delay` es
// una función se evalúa en cada llamada, así se respeta el valor actual del
// Store sin recrear el debounce.
export function debounce(fn, delay) {
    let temporizador = null;

    const diferida = (...args) => {
        const espera = typeof delay === 'function' ? delay() : delay;

        if (temporizador !== null) clearTimeout(temporizador);
        temporizador = setTimeout(() => {
            temporizador = null;
            fn(...args);
        }, Math.max(0, Number(espera) || 0));
    };

    diferida.cancelar = () => {
        if (temporizador !== null) clearTimeout(temporizador);
        temporizador = null;
    };

    return diferida;
}

// Normaliza un texto para buscarlo: sin tildes, en minúsculas y con los
// espacios colapsados. Así "azucar" encuentra "Azúcar" y "AZUCAR".
export function normalizarBusqueda(texto) {
    return String(texto ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

export function claveNombreGrupo(nombre) {
    return String(nombre ?? '').trim().toLowerCase();
}

// Reparte las proporciones igual que `auto_ajustar_proporciones` en Rust.
// Uso interno: solo lo llaman `seccionesDesdeImportacion` y `fusionarSecciones`.
function asignarIdsYProporciones(secciones) {
    const alumnoMax = Math.max(
        0,
        ...secciones.map(seccion => Math.max(0, Number(seccion.alumnos) || 0))
    );

    return secciones.map((seccion, indice) => {
        const alumnos = Math.max(0, Math.round(Number(seccion.alumnos) || 0));

        return {
            id: indice + 1,
            nombre: seccion.nombre,
            alumnos,
            proporcion: alumnoMax > 0
                ? Math.round((alumnos / alumnoMax) * 1000) / 10
                : 0
        };
    });
}

// Convierte la respuesta de Rust en secciones con nombre D1..Dn / V1..Vn.
export function seccionesDesdeImportacion(lista) {
    const contadores = { D: 0, V: 0 };
    const secciones = [];

    (Array.isArray(lista) ? lista : []).forEach(seccion => {
        const tipo = String(seccion?.tipo ?? '').trim().toUpperCase().startsWith('V')
            ? 'V'
            : 'D';

        contadores[tipo] += 1;
        secciones.push({
            nombre: `${tipo}${contadores[tipo]}`,
            alumnos: Number(seccion?.alumnos) || 0
        });
    });

    return asignarIdsYProporciones(secciones);
}

// Une las secciones actuales con las importadas y renumera D/V para que no
// queden dos secciones con el mismo nombre tras la fusión.
export function fusionarSecciones(existentes, nuevas) {
    const combinadas = [];

    (Array.isArray(existentes) ? existentes : []).forEach(seccion => {
        combinadas.push({
            nombre: String(seccion?.nombre ?? '').trim() || 'Sección',
            alumnos: Number(seccion?.alumnos) || 0
        });
    });

    (Array.isArray(nuevas) ? nuevas : []).forEach(seccion => combinadas.push(seccion));

    const contadores = { D: 0, V: 0 };
    const renombradas = combinadas.map(seccion => {
        const tipo = /^d/i.test(seccion.nombre)
            ? 'D'
            : (/^v/i.test(seccion.nombre) ? 'V' : null);

        if (!tipo) return seccion;

        contadores[tipo] += 1;
        return { ...seccion, nombre: `${tipo}${contadores[tipo]}` };
    });

    return asignarIdsYProporciones(renombradas);
}

// Acepta número o el texto de un input. Un valor vacío o inválido cae al default.
export function enteroNoNegativo(valor, defecto) {
    const texto = String(valor ?? '').trim();
    if (texto === '') return defecto;

    const numero = Math.trunc(Number(texto));
    return Number.isFinite(numero) && numero >= 0 ? numero : defecto;
}

// "a, b, a" -> ["a", "b"]: sin vacíos ni duplicados (sin distinguir mayúsculas).
export function listaSinonimos(valor) {
    const texto = Array.isArray(valor) ? valor.join(',') : String(valor ?? '');
    const vistos = new Set();
    const lista = [];

    texto.split(',').forEach(parte => {
        const limpio = parte.trim().replace(/\s+/g, ' ');
        if (!limpio) return;

        const clave = limpio.toLowerCase();
        if (vistos.has(clave)) return;

        vistos.add(clave);
        lista.push(limpio);
    });

    return lista;
}

// Un valor booleano guardado como texto ("true"/"false") también es válido.
export function booleano(valor, defecto) {
    if (valor === true || valor === 'true') return true;
    if (valor === false || valor === 'false') return false;
    return defecto;
}

// Devuelve el `valor` estable de una opción o el default si no coincide.
export function opcionPermitida(valor, opciones, defecto) {
    const texto = String(valor ?? '').trim();
    if (!texto) return defecto;

    const encontrada = opciones.find(opcion =>
        opcion.valor.toLowerCase() === texto.toLowerCase()
    );

    return encontrada ? encontrada.valor : defecto;
}

// Clave estable de consolidación, equivalente a la que usa Rust:
// "nombre_normalizado|unidad_recortada_en_minúsculas".
// Se reconstruye aquí para que las filas crudas y las consolidadas coincidan
// aunque la unidad traiga espacios accidentales.
export function claveConsolidada(ing) {
    if (!ing) return '';

    const nombre = ing.clave_ingrediente
        || (ing.clave ? String(ing.clave).split('|')[0] : '');
    if (!nombre) return '';

    const unidad = String(ing.unidad || '').trim().toLowerCase();
    return `${nombre}|${unidad}`;
}

// Mapa: clave consolidada -> Set de rutas que aportaron esa fila.
// Se construye con los resultados crudos de cada archivo, antes de consolidar.
export function construirArchivosPorClave(datosPorArchivo) {
    const archivosPorClave = new Map();

    (datosPorArchivo || []).forEach(({ ruta, datos }) => {
        if (!ruta || !Array.isArray(datos)) return;

        datos.forEach(ing => {
            const clave = claveConsolidada(ing);
            if (!clave) return;

            if (!archivosPorClave.has(clave)) {
                archivosPorClave.set(clave, new Set());
            }
            archivosPorClave.get(clave).add(ruta);
        });
    });

    return archivosPorClave;
}

// Réplica mínima de la condición que valida Rust en calcular_total:
// se puede calcular si hay suma de proporciones o de alumnos > 0.
export function grupoTieneFactorCalculo(secciones) {
    if (!Array.isArray(secciones)) return false;

    let sumaProporciones = 0;
    let sumaAlumnos = 0;

    secciones.forEach(seccion => {
        sumaProporciones += Number(seccion?.proporcion) || 0;
        sumaAlumnos += Number(seccion?.alumnos) || 0;
    });

    return sumaProporciones > 0 || sumaAlumnos > 0;
}

// Panel de 2 columnas: hojas vinculables a la izquierda, grupos a la
// derecha. El guardado es automático al marcar/desmarcar un grupo (igual que
// los colores): no hay trabajo pendiente si se cierra con X, Escape o clic
// fuera.
// Normaliza nombres para compararlos sin tildes, mayúsculas ni puntuación.
export function normalizarTextoSimilitud(texto) {
    return String(texto ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

// Similitud entre dos textos (0-100) usando la distancia de Levenshtein.
export function calcularSimilitud(str1, str2) {
    const a = normalizarTextoSimilitud(str1);
    const b = normalizarTextoSimilitud(str2);

    if (!a || !b) return 0;
    if (a === b) return 100;

    const largoA = a.length;
    const largoB = b.length;

    // Distancia de Levenshtein con dos filas para no reservar una matriz completa.
    let anterior = Array.from({ length: largoB + 1 }, (_, indice) => indice);
    let actual = new Array(largoB + 1);

    for (let i = 1; i <= largoA; i++) {
        actual[0] = i;
        const codigoA = a.charCodeAt(i - 1);

        for (let j = 1; j <= largoB; j++) {
            const costo = codigoA === b.charCodeAt(j - 1) ? 0 : 1;

            actual[j] = Math.min(
                actual[j - 1] + 1,
                anterior[j] + 1,
                anterior[j - 1] + costo
            );
        }

        [anterior, actual] = [actual, anterior];
    }

    const distancia = anterior[largoB];
    const maximo = Math.max(largoA, largoB);

    return Math.round((1 - distancia / maximo) * 100);
}

// Nombre normalizado de la fila. Rust lo expone en `clave_ingrediente`
// para no duplicar aquí la normalización de acentos/espacios.
export function claveNombreIngrediente(item) {
    if (item?.clave_ingrediente) return item.clave_ingrediente;

    // Respaldo defensivo: si la fila trae la clave de consolidación
    // ("nombre_normalizado|unidad"), recuperamos solo el nombre.
    if (item?.clave && item.clave.includes('|')) {
        return item.clave.slice(0, item.clave.indexOf('|'));
    }

    return String(item?.nombre || '')
        .trim()
        .replace(/\s+/g, ' ')
        .toLowerCase();
}

export function normalizarUnidadMedida(unidad) {
    return String(unidad || '')
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/[.,;:]+$/, '')
        .toLowerCase();
}

// Texto numérico para exportar: siempre con punto decimal y sin artefactos de
// coma flotante (p. ej. 12.340000000000002). El formato visual no interviene.
export function textoNumeroExportacion(numero) {
    if (!Number.isFinite(numero)) return '';
    return String(Number(numero.toFixed(6)));
}

// Fecha de hoy en DD/MM/AAAA. `es-CL` separa con guiones ("15-11-2026"),
// así que se normalizan los separadores al formato del reporte.
export function fechaCabeceraImpresion(fecha = new Date()) {
    return fecha
        .toLocaleDateString('es-CL', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        })
        .replace(/[-.]/g, '/');
}

export function escaparHtml(texto) {
    return String(texto ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
