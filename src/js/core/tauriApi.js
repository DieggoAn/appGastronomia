// Punto único de acceso a Tauri.
//
// Aquí viven todas las llamadas a comandos Rust, diálogos, eventos, ventana y
// plugins (updater/process). El resto de la interfaz importa estas funciones y
// nunca llama a `invoke` ni a `window.__TAURI__` directamente.

import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
    open as abrirDialogoNativo,
    message as mensajeDialogoNativo,
    ask as preguntarDialogoNativo,
    save as guardarDialogoNativo
} from '@tauri-apps/plugin-dialog';
import { check } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';

// --- Autoprocesado -----------------------------------------------------------
export function guardarAutoProcesar({ activo }) {
    return invoke('guardar_auto_procesar', { activo });
}

export function obtenerAutoProcesar() {
    return invoke('obtener_auto_procesar');
}

// --- Cálculo de totales ------------------------------------------------------
export function calcularTotal({ ingredientes, secciones }) {
    return invoke('calcular_total', { ingredientes, secciones });
}

export function autoAjustarProporciones({ secciones }) {
    return invoke('auto_ajustar_proporciones', { secciones });
}

// --- Archivos recientes ------------------------------------------------------
export function guardarArchivosRecientes({ rutas }) {
    return invoke('guardar_archivos_recientes', { rutas });
}

export function obtenerArchivosRecientes() {
    return invoke('obtener_archivos_recientes');
}

export function eliminarArchivoReciente({ ruta }) {
    return invoke('eliminar_archivo_reciente', { ruta });
}

// --- Diccionario maestro -----------------------------------------------------
export function leerDiccionario({ ruta }) {
    return invoke('leer_diccionario', { ruta });
}

export function guardarRutaDiccionario({ ruta }) {
    return invoke('guardar_ruta_diccionario', { ruta });
}

export function obtenerRutaDiccionario() {
    return invoke('obtener_ruta_diccionario');
}

// --- Grupos guardados --------------------------------------------------------
export function guardarGrupo({ nombreGrupo, secciones }) {
    return invoke('guardar_grupo', { nombreGrupo, secciones });
}

export function obtenerGruposGuardados() {
    return invoke('obtener_grupos_guardados');
}

export function eliminarGrupo({ nombreGrupo }) {
    return invoke('eliminar_grupo', { nombreGrupo });
}

export function eliminarTodosLosGruposGuardados() {
    return invoke('eliminar_todos_los_grupos');
}

export function importarGruposExcel({ ruta, sinonimos }) {
    return invoke('importar_grupos_excel', { ruta, sinonimos });
}

export function obtenerGruposPorPagina() {
    return invoke('obtener_grupos_por_pagina');
}

export function guardarGruposPorPagina({ cantidad }) {
    return invoke('guardar_grupos_por_pagina', { cantidad });
}

// --- Ajustes y mapeos --------------------------------------------------------
export function obtenerAjustesProcesamiento() {
    return invoke('obtener_ajustes_procesamiento');
}

export function guardarAjustesProcesamiento({ ajustes }) {
    return invoke('guardar_ajustes_procesamiento', { ajustes });
}

export function obtenerMapeoInsumos() {
    return invoke('obtener_mapeo_insumos');
}

export function guardarMapeoInsumos({ mapeo }) {
    return invoke('guardar_mapeo_insumos', { mapeo });
}

export function obtenerMapeoGrupos() {
    return invoke('obtener_mapeo_grupos');
}

export function guardarMapeoGrupos({ mapeo }) {
    return invoke('guardar_mapeo_grupos', { mapeo });
}

export function obtenerVistaCompacta() {
    return invoke('obtener_vista_compacta');
}

export function guardarVistaCompacta({ activa }) {
    return invoke('guardar_vista_compacta', { activa });
}

export function abrirCarpetaDatos() {
    return invoke('abrir_carpeta_datos');
}

// --- Lectura y consolidación de hojas ---------------------------------------
export function obtenerHojasExcel({ ruta }) {
    return invoke('obtener_hojas_excel', { ruta });
}

export function procesarHojasExcel({ ruta, nombresHojas, mapeo }) {
    return invoke('procesar_hojas_excel', { ruta, nombresHojas, mapeo });
}

export function consolidarEntreArchivos({ ingredientes }) {
    return invoke('consolidar_entre_archivos', { ingredientes });
}

export function asignarCodigos({ ingredientes, diccionario }) {
    return invoke('asignar_codigos', { ingredientes, diccionario });
}

// --- Vinculaciones hoja -> grupo --------------------------------------------
export function guardarVinculaciones({ vinculaciones }) {
    return invoke('guardar_vinculaciones', { vinculaciones });
}

export function obtenerVinculaciones() {
    return invoke('obtener_vinculaciones');
}

export function descartarVinculacionesLegacy() {
    return invoke('descartar_vinculaciones_legacy');
}

// --- Colores de filas --------------------------------------------------------
export function guardarColoresFilas({ colores }) {
    return invoke('guardar_colores_filas', { colores });
}

export function obtenerColoresFilas() {
    return invoke('obtener_colores_filas');
}

export function guardarVersionColoresFilas({ version }) {
    return invoke('guardar_version_colores_filas', { version });
}

export function obtenerVersionColoresFilas() {
    return invoke('obtener_version_colores_filas');
}

// --- Exportación -------------------------------------------------------------
export function exportarExcelRust({
    datos,
    columnasNumericas,
    incluirColores,
    columnas,
    coloresFilas,
    ruta
}) {
    return invoke('exportar_excel', {
        datos,
        columnasNumericas,
        incluirColores,
        columnas,
        coloresFilas,
        ruta
    });
}

// --- Diálogos nativos --------------------------------------------------------
export function abrirDialogo(opciones) {
    return abrirDialogoNativo(opciones);
}

export function mensajeDialogo(texto, opciones) {
    return mensajeDialogoNativo(texto, opciones);
}

export function preguntarDialogo(texto, opciones) {
    return preguntarDialogoNativo(texto, opciones);
}

export function guardarDialogo(opciones) {
    return guardarDialogoNativo(opciones);
}

// --- Ventana y eventos -------------------------------------------------------
export function obtenerVentanaActual() {
    return getCurrentWindow();
}

export async function escucharEvento(nombre, manejador) {
    return listen(nombre, manejador);
}

// --- Actualizaciones ---------------------------------------------------------
export function buscarActualizacion() {
    return check();
}

export async function descargarActualizacion(actualizacion) {
    return actualizacion.download();
}

export async function instalarActualizacion(actualizacion) {
    return actualizacion.install();
}

export function reiniciarAplicacion() {
    return relaunch();
}
