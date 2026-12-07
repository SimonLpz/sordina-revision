# SORDINA — Contrato de datos v0

**Versión del esquema:** `0.1`  
**Fecha:** 25 de noviembre de 2026  


## 1. Tipos de entidad

Se adoptan los ocho tipos establecidos en el plan de trabajo:

| Valor       | Descripción                                           |
|-------------|-------------------------------------------------------|
| `NOMBRE`    | Nombres de pacientes, familiares y profesionales.     |
| `EDAD`      | Edad en años.                                         |
| `FECHA`     | Fechas y referencias temporales concretas.            |
| `LOCALIDAD` | Municipios, barrios y direcciones.                    |
| `CENTRO`    | Hospitales, centros de salud, colegios y empresas.    |
| `PROFESION` | Ocupación.                                            |
| `CONTACTO`  | Teléfonos y correos electrónicos.                     |
| `ID`        | Números de historia clínica u otros identificadores.  |

## 2. Contrato de entrada: propuesta de desidentificación

El simulador genera un fichero `<document_id>.propuesta.json` por documento. Su contenido representa únicamente lo que habría detectado el sistema automático, aunque existan omisiones, falsos positivos o errores de límites.

| Campo             | Tipo    | Descripción                                                               |
|-------------------|---------|---------------------------------------------------------------------------|
| `schema_version`  | string  | Versión del contrato. Valor `0.1`.                                        |
| `engine_version`  | string  | Versión del motor que genera la propuesta. Por ejemplo, `simulador-0.1`.  |
| `document_id`     | string  | Identificador del documento original.                                     |
| `spans`           | array   | Lista de fragmentos detectados. Puede estar vacía.                        |

### 2.1. Estructura de cada span

| Campo         | Tipo    | Descripción                                                             |
|---------------|---------|-------------------------------------------------------------------------|
| `id`          | string  | Identificador único del span dentro del documento. Por ejemplo, `s1`.   |
| `start`       | integer | Posición inicial inclusiva en el texto original.                        |
| `end`         | integer | Posición final exclusiva en el texto original.                          |
| `type`        | string  | Uno de los ocho tipos de entidad del apartado 1.                        |
| `confidence`  | number  | Confianza del detector en el intervalo de 0 a 1.                        |
| `strategy`    | string  | Estrategia de sustitución. En el estudio se utiliza `enmascarar`.       |
| `replacement` | string  | Sustituto propuesto para el fragmento. Por ejemplo, `[NOMBRE]`.         |


### 2.2. Ejemplo de entrada

Fichero `v01.txt` (ejemplo sintético abreviado):

```text
Marta Gil Sanz refiere insomnio y reside en Alcobendas. Tiene 34 años.
```

Fichero `v01.propuesta.json`:

```json
{
  "schema_version": "0.1",
  "engine_version": "simulador-0.1",
  "document_id": "v01",
  "spans": [
    {
      "id": "s1",
      "start": 0,
      "end": 5,
      "type": "NOMBRE",
      "confidence": 0.93,
      "strategy": "enmascarar",
      "replacement": "[NOMBRE]"
    },
    {
      "id": "s2",
      "start": 23,
      "end": 31,
      "type": "PROFESION",
      "confidence": 0.81,
      "strategy": "enmascarar",
      "replacement": "[PROFESION]"
    },
    {
      "id": "s3",
      "start": 62,
      "end": 69,
      "type": "EDAD",
      "confidence": 0.97,
      "strategy": "enmascarar",
      "replacement": "[EDAD]"
    }
  ]
}
```

La interfaz obtiene inicialmente la siguiente vista previa a partir del texto original y de los spans:

```text
[NOMBRE] Gil Sanz refiere [PROFESION] y reside en Alcobendas. Tiene [EDAD].
```

En este ejemplo se ilustran tres errores: un límite incorrecto, un falso positivo y una omisión. Ninguno se identifica como error en el JSON de entrada.

## 3. Contrato de salida: resultado de la revisión humana

Se conserva la estructura de entrada sin modificar sus campos ni los spans originales y se incorpora el objeto `review`. 

| Campos de `review` | Tipo    | Descripción                                                                       |
|--------------------|---------|-----------------------------------------------------------------------------------|
| `decisions`        | array   | Última decisión explícita sobre cada span revisado.                               |
| `added_spans`      | array   | Fragmentos añadidos manualmente que permanecen activos en la revisión.            |
| `approved`         | boolean | `false` mientras la revisión está abierta y `true` tras la aprobación explícita.  |

### 3.1. Decisiones sobre spans propuestos

| Campo         | Tipo   | Condición                      | Descripción                                           |
|---------------|--------|--------------------------------|-------------------------------------------------------|
| `span`        | string | Siempre                        | Identificador de un span de entrada.                  |
| `action`      | string | Siempre                        | `aceptado`, `rechazado` o `editado`.                  |
| `edited_span` | object | Solo si `action` es `editado`  | Estado completo del fragmento después de la edición.  |

El objeto `edited_span` contiene `start` (integer), `end` (integer), `type` (string) y `replacement` (string), todos obligatorios. Conserva el identificador del span original mediante el campo `span` de la decisión.

| Acción                 | Efecto                                                                                                               |
|------------------------|----------------------------------------------------------------------------------------------------------------------|
| `aceptado`             | Se mantiene el intervalo, el tipo y el sustituto iniciales.                                                          |
| `rechazado`            | Se desactiva la sustitución propuesta; se conserva el texto original salvo que otro span activo lo cubra.            |
| `editado`              | Se aplica el nuevo intervalo, tipo y sustituto. Permite corregir límites, cambiar el tipo o modificar el sustituto.  |
| Sin decisión explícita | Se conserva la propuesta inicial. No se registra una aceptación explícita ficticia.                                  |

Cada span puede tener como máximo una decisión final en `decisions`. Se permiten cambios sucesivos antes de aprobar, pero se conservará la última decisión tomada.

### 3.2. Fragmentos no detectados

| Campo         | Tipo    | Descripción                                                               |
|---------------|---------|---------------------------------------------------------------------------|
| `id`          | string  | Identificador único del nuevo span en el documento. Por ejemplo, `r1`.    |
| `start`       | integer | Posición inicial inclusiva en el texto original.                          |
| `end`         | integer | Posición final exclusiva en el texto original.                            |
| `type`        | string  | Tipo elegido por el revisor.                                              |
| `origin`      | string  | Valor fijo `revisor`.                                                     |
| `replacement` | string  | Sustituto que se aplicará.                                                |

### 3.3. Ejemplo de salida

El siguiente JSON corresponde a una revisión del ejemplo anterior. Se amplían los límites del nombre, se rechaza la sustitución de «insomnio», se acepta la edad y se añade la localidad omitida.

```json
{
  "schema_version": "0.1",
  "engine_version": "simulador-0.1",
  "document_id": "v01",
  "spans": [
    {
      "id": "s1",
      "start": 0,
      "end": 5,
      "type": "NOMBRE",
      "confidence": 0.93,
      "strategy": "enmascarar",
      "replacement": "[NOMBRE]"
    },
    {
      "id": "s2",
      "start": 23,
      "end": 31,
      "type": "PROFESION",
      "confidence": 0.81,
      "strategy": "enmascarar",
      "replacement": "[PROFESION]"
    },
    {
      "id": "s3",
      "start": 62,
      "end": 69,
      "type": "EDAD",
      "confidence": 0.97,
      "strategy": "enmascarar",
      "replacement": "[EDAD]"
    }
  ],
  "review": {
    "decisions": [
      {
        "span": "s1",
        "action": "editado",
        "edited_span": {
          "start": 0,
          "end": 14,
          "type": "NOMBRE",
          "replacement": "[NOMBRE]"
        }
      },
      {
        "span": "s2",
        "action": "rechazado"
      },
      {
        "span": "s3",
        "action": "aceptado"
      }
    ],
    "added_spans": [
      {
        "id": "r1",
        "start": 44,
        "end": 54,
        "type": "LOCALIDAD",
        "origin": "revisor",
        "replacement": "[LOCALIDAD]"
      }
    ],
    "approved": true
  }
}
```

Vista previa después de aplicar la revisión:

```text
[NOMBRE] refiere insomnio y reside en [LOCALIDAD]. Tiene [EDAD].
```

El JSON de salida representa un objeto lógico en memoria, no constituye un fichero que deba exportarse durante el estudio.