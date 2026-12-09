# 🍳 Consolidador de Ingredientes (v1.1)

Aplicación de escritorio diseñada para cargar múltiples archivos Excel con recetas o fichas técnicas, consolidar sus ingredientes, cruzarlos automáticamente con un **Diccionario Maestro** (de hasta 26.500 filas), calcular proporciones por grupos/secciones y exportar reportes profesionales en **Excel** o **PDF**.

## 💻 Requisitos e Instalación

* **Sistema Operativo:** Windows 10 o superior (64 bits).
* **Espacio en disco:** Mínimo 50 MB libres.
* **Conexión a internet:** Opcional (solo requerida para buscar e instalar actualizaciones desde la aplicación).

### Pasos de instalación:
1. Dirígete a la sección de [Releases en GitHub](https://github.com/DieggoAn/appGastronomia/releases).
2. Descarga el instalador de la última versión (ej. `Consolidador de Ingredientes_1.0.0_x64-setup.exe`).
3. Ejecuta el archivo y sigue los pasos del asistente en pantalla.

## 🚀 Flujo de Trabajo Recomendado

1. **Cargar insumos:** Haz clic en `+ Agregar Excel` en el panel izquierdo para subir tus archivos (`.xlsx` / `.xlsm`).
2. **Cargar Diccionario Maestro:** Despliega la sección `DICCIONARIO` y sube el archivo maestro con los códigos oficiales de los insumos.
3. **Seleccionar y Procesar:** Despliega los acordeones de cada archivo, marca las casillas (checkboxes) de las hojas que deseas analizar y pulsa **Procesar** (o activa el modo **Auto** para recalcular en tiempo real).
4. **Vincular y Calcular Proporciones:** Crea grupos/secciones en el panel derecho, vincula las hojas correspondientes mediante el botón **Vincular** y ejecuta **Calcular** o **Calcular vinculados**.
5. **Revisar y Exportar:** Edita cantidades manualmente, clasifica filas por colores y exporta el resultado final a **Excel** o **PDF**.

## 🧩 Estructura de la Interfaz

### 1. Panel Izquierdo: Gestión de Archivos y Diccionario
* **Lista de Archivos (Acordeón):** Muestra los libros cargados y permite seleccionar hojas individuales para procesar. Con clic derecho puedes vincular o quitar archivos de la lista.
* **Diccionario:** Cruza automáticamente los ingredientes procesados con el archivo maestro para asignarles código y observaciones.
* **Controles:**
  * `Procesar` / `Auto`: Ejecuta la consolidación manual o automática.
  * `Limpiar`: Desmarca todas las hojas y detiene procesos activos.

### 2. Panel Central: Tabla de Resultados
* **Vista Consolidada:** Muestra *Ingrediente, Código, Unidad, Cantidad, Cantidad Total y Comentarios*.
* **Edición Directa:** Permite modificar cantidades y comentarios en las celdas (soporta copiar/pegar desde Excel con `Ctrl+V`).
* **Selección y Clasificación Visual:** Arrastra el ratón (*drag-to-select*) para seleccionar bloques de filas y usa el **clic derecho** para asignarles colores.
* **Filtro por Color:** Filtra la vista para enfocarte en categorías específicas (las exportaciones respetan este filtro).

### 3. Panel Derecho: Grupos y Secciones
* **Gestión de Grupos:** Divide la producción en bloques lógicos (ej. *Entradas, Fondos, Postres*) definiendo **número de alumnos** y **proporción (%)** (calculable automáticamente con el botón `Auto`).
* **Importar Grupos:** Permite cargar estructuras de grupos directamente desde un archivo Excel.
* **Modos de Cálculo:**
  * `Calcular`: Aplica las proporciones del grupo activo en el panel derecho a toda la tabla.
  * `Calcular vinculados`: Calcula los totales por hoja según los grupos específicos a los que esté vinculada, sumando los resultados.

### 4. Modal de Vinculación (Hoja a Grupo)
* Permite asociar cada hoja de Excel a uno o varios grupos guardados.
* **Auto-vincular:** Utiliza un algoritmo de similitud de texto (Levenshtein, ajustable entre 50% y 100%) para emparejar hojas y grupos con nombres similares automáticamente.

## ⚙️ Ajustes, Exportación y Actualizaciones

* **Ajustes (`General`, `Mapeo de Insumos`, `Exportación`):** Personaliza el tema (claro/oscuro), formato numérico, sinónimos de columnas para adaptar distintos formatos de Excel, equivalencias de unidades y preferencias de reporte.
* **Exportación (`Excel` / `PDF`):** Exporta únicamente las filas visibles y columnas activas, conservando las ediciones manuales, agrupaciones y colores asignados.
* **Sistema de Actualizaciones:** Para actualizar la aplicación, abre el menú **Ajustes**, navega hasta el final y pulsa el botón **"Buscar Actualización"**. Si existe una nueva versión disponible, el sistema te preguntará si deseas instalarla y reiniciará la app automáticamente tras aceptarla (si ya tienes la última versión o no hay conexión, mostrará *"La aplicación está actualizada"*).

## ❓ Preguntas Frecuentes (FAQ)

* **¿Se guardan mis datos si cierro la aplicación?**
  Los grupos, secciones, vinculaciones y ajustes se guardan automáticamente entre sesiones. Las selecciones de hojas deben marcarse nuevamente al abrir.
* **¿Por qué un ingrediente no cruza con el Diccionario?**
  Verifica que el diccionario esté cargado y revisa la pestaña *Ajustes > Mapeo de insumos* para añadir sinónimos o ajustar las reglas de reconocimiento.
* **¿Puedo exportar solo una parte de la tabla?**
  Sí. Pinta las filas que necesitas, usa **Filtrar por color** en la barra superior y luego exporta a Excel o PDF; solo se incluirán las filas visibles.
* **¿Cómo actualizo la aplicación?**
  Ve a **Ajustes** (al final del menú) y haz clic en **Buscar Actualización** para verificar, descargar e instalar la versión más reciente directamente desde la app.
