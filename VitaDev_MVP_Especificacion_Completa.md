# VitaDev — Especificación del MVP recomendado

**Proyecto:** VitaDev — Plataforma de coordinación de cuidados domiciliarios después del alta hospitalaria  
**Curso:** 1ASI0722 — Agile Project Management · UPC · 2026-2  
**Documento:** Especificación funcional, pantallas, flujos, escenarios de aceptación y plan de verificación del MVP  
**Estado del documento:** Propuesta de alcance y plan de pruebas; **no** constituye evidencia de funcionalidades implementadas ni de pruebas ejecutadas.

---

## 1. Objetivo y alcance del MVP

El MVP permitirá demostrar la coordinación de cuidados domiciliarios posteriores al alta hospitalaria, desde el registro de un paciente hasta la consulta del historial de una atención, incluyendo reprogramaciones y reemplazos. Se centra en el valor diferencial de VitaDev: **coordinar varios participantes alrededor de un plan domiciliario y mantener la trazabilidad de los cambios en las atenciones**.

### 1.1 Resumen

| Indicador del alcance propuesto | Cantidad |
|---|---:|
| Flujos principales | 6 |
| Historias de usuario incluidas | 15 de 20 |
| Pantallas base | 21 |
| Escenarios Given/When/Then a comprobar | 30 (2 por historia) |
| Roles representados | 4: Paciente, Familiar, Profesional/Prestador y Coordinador |

### 1.2 Funcionalidades incluidas

| Módulo | Historias | Descripción |
|---|---|---|
| Registro y autorización | HU01, HU02, HU03 | Selección de rol, registro de paciente adulto, autorización y revocación de acceso familiar. |
| Plan domiciliario | HU04, HU05 | Registro y confirmación por profesional autorizado; consulta por familiar autorizado. |
| Prestadores | HU06, HU07, HU08 | Registro, verificación y disponibilidad de profesionales/proveedores. |
| Programación | HU09, HU10, HU11 | Solicitud, asignación y aceptación/rechazo de visitas. |
| Seguimiento | HU12, HU13 | Registro de atención por profesional asignado e historial consultable por familiar. |
| Cambios de visita | HU15, HU16 | Reprogramación y reemplazo, conservando la trazabilidad. |

### 1.3 Funcionalidades complementarias fuera de esta versión

Estas historias **permanecen en el Product Backlog**; se proponen para una versión posterior o para representarse de manera secundaria si el equipo ya las desarrolló:

| HU | Funcionalidad | Tratamiento propuesto |
|---|---|---|
| HU14 | Registro y seguimiento de incidencias | Versión posterior, o incorporar si ya existe y funciona. |
| HU17 | Coordinación de toma de muestras de laboratorio | Simulación complementaria. |
| HU18 | Entrega de medicamentos prescritos | Simulación complementaria sin modificar recetas. |
| HU19 | Pago de servicios | Solo pagos ficticios, sin datos bancarios reales. |
| HU20 | Liquidación del prestador | Cálculo y estados simulados, sin transacciones. |

> **Control de cambios:** El TF1 original planeaba HU17–HU20 durante el Sprint 4. Si el equipo adopta formalmente el alcance de 15 historias, debe registrar el cambio en la sección 2.2.4 e indicar cuáles historias no se implementaron y por qué. La propuesta no modifica retroactivamente lo ejecutado.

### 1.4 Restricciones

- **Población:** pacientes mayores o iguales a 18 años.
- **Cobertura inicial:** Santiago de Surco, San Borja, Surquillo y Miraflores (Lima, Perú).
- **Información:** datos clínicos y personales ficticios en la demostración.
- **Prestación:** no se brindan servicios de salud reales.
- **Integraciones:** no se requiere conexión productiva con hospitales, laboratorios, farmacias ni pasarelas de pago.
- **Seguridad:** representar permisos por rol y por autorización; **un prototipo que simula permisos no prueba seguridad informática real**.
- **Evaluación:** diferenciar funcionalidad implementada, recorrido navegable simulado y prueba ejecutada.

---

## 2. Roles y permisos

| Rol | Puede realizar | No debe poder realizar |
|---|---|---|
| **Paciente** | Registrarse, consultar su perfil, autorizar y revocar acceso familiar. | Aprobar prestadores, confirmar planes clínicos o asignar visitas. |
| **Familiar autorizado** | Consultar el plan y el historial de su paciente; solicitar servicios vinculados al plan. | Autorizarse a sí mismo, confirmar planes clínicos o ver pacientes no autorizados. |
| **Profesional/Prestador** | Solicitar registro, configurar disponibilidad si está aprobado, aceptar/rechazar visitas, registrar sus atenciones; confirmar plan cuando cuenta con la autorización profesional correspondiente. | Registrar la atención de un colega, aprobarse a sí mismo o acceder a pacientes sin asignación. |
| **Coordinador VitaDev** | Revisar prestadores, asignar visitas, reprogramar y buscar reemplazos. | Emitir o modificar indicaciones clínicas que correspondan al profesional autorizado. |

**Importante:** el prototipo puede incluir selección de rol para la demo, pero no se debe describir como autenticación real si esta no fue implementada.

---

## 3. Flujo principal de extremo a extremo

1. El paciente se registra y autoriza expresamente a un familiar.
2. Un profesional autorizado registra y confirma el plan de cuidados domiciliarios.
3. El familiar consulta una actividad pendiente del plan y solicita una visita.
4. El coordinador selecciona un prestador aprobado, compatible y disponible.
5. El prestador acepta la visita; su horario queda ocupado.
6. El profesional asignado registra la atención efectivamente realizada dentro del escenario simulado.
7. El familiar consulta el plan y el historial, ahora con la actividad en estado **Realizada**.
8. Para una segunda visita, se simula una ausencia; el coordinador la reprograma o propone un reemplazo.
9. Los cambios conservan la relación con la visita original y aparecen en las vistas pertinentes.

### 3.1 Reglas de consistencia entre módulos

- Cuando P18 registra una atención, P09 (plan) y P19 (historial) deben reflejar el mismo estado.
- Al aceptar una visita en P16, su franja horaria deja de estar libre en P12.
- Un prestador rechazado o pendiente en P11 no aparece como elegible en P15.
- La revocación de P07 impide consultar P09/P19 al familiar afectado.
- En P20/P21 debe conservarse identificador, fecha y prestador de la visita original, además de registrar el cambio.
- Ningún rol no autorizado confirma el plan clínico ni registra atenciones de otro prestador.

---

## 4. Inventario exacto de pantallas (21)

**Convención:** Pxx = identificador de pantalla; HUxx = historia relacionada. Un mensaje o un modal no requiere necesariamente una pantalla adicional.

### 4.1 Acceso y paneles por rol

| ID | Pantalla | Componentes y acciones | HU |
|---|---|---|---|
| **P01** | Inicio y selección de rol | Logo VitaDev; acceso demostrativo como Paciente, Familiar, Profesional/Prestador o Coordinador. | HU01 |
| **P02** | Panel del paciente | Perfil, familiares autorizados, estado general del plan; navegación solo a funciones del paciente. | HU01, HU02, HU03 |
| **P03** | Panel del familiar | Plan, solicitud de servicio, próximas visitas, historial; solo para pacientes autorizados. | HU01, HU05, HU09, HU13 |
| **P04** | Panel profesional/prestador | Solicitud de registro, disponibilidad, visitas, registro de atención y, cuando corresponda, confirmación de plan. | HU01, HU04, HU06, HU08, HU11, HU12 |
| **P05** | Panel coordinador | Prestadores por revisar, solicitudes, asignaciones y cambios de visita. | HU01, HU07, HU10, HU15, HU16 |

### 4.2 Registro y plan domiciliario

| ID | Pantalla | Campos | Acciones y validaciones | HU |
|---|---|---|---|---|
| **P06** | Registro de paciente | Nombres, apellidos, fecha de nacimiento, teléfono, dirección y distrito. | **Registrar / Cancelar**. Requeridos, edad >=18 y distrito permitido. | HU02 |
| **P07** | Autorización familiar | Identificación del familiar, parentesco, alcance del permiso. | **Autorizar / Ver autorización / Revocar**. Revocar bloquea consultas posteriores. | HU03 |
| **P08** | Crear y confirmar plan | Paciente, actividad, frecuencia, duración, responsable, observaciones. | **Añadir actividad / Guardar borrador / Confirmar plan**. Solo confirma profesional autorizado; registrar nombre y fecha. | HU04 |
| **P09** | Consultar plan | Actividades, frecuencia, responsable, estado pendiente/realizada. | **Ver actividad / Solicitar atención**. Mensaje claro si no hay plan. | HU05 |

### 4.3 Gestión de prestadores

| ID | Pantalla | Componentes y acciones | HU |
|---|---|---|---|
| **P10** | Registro de prestador | Identificación, servicio, especialidad/competencias, distritos, documentos; **Enviar solicitud**. Estado inicial: Pendiente de revisión. | HU06 |
| **P11** | Verificación | Bandeja del coordinador; documentos; **Aprobar / Observar / Rechazar**; motivo obligatorio si observa o rechaza. | HU07 |
| **P12** | Disponibilidad | Días, horarios, distritos; **Guardar disponibilidad**. Evitar publicar como libre un horario ocupado. | HU08 |

### 4.4 Solicitudes y programación

| ID | Pantalla | Componentes y acciones | HU |
|---|---|---|---|
| **P13** | Solicitud de atención | Paciente, actividad del plan, domicilio, fecha y preferencia horaria; **Revisar resumen / Confirmar solicitud**. | HU09 |
| **P14** | Solicitudes pendientes | Bandeja con servicio, distrito, fecha y estado; filtro por pendientes. | HU10 |
| **P15** | Asignar prestador | Profesionales aprobados y compatibles; **Asignar prestador**; estado: Pendiente de aceptación. | HU10 |
| **P16** | Aceptar/rechazar visita | Servicio, horario, ubicación; **Aceptar / Rechazar**; rechazo requiere motivo. | HU11 |

### 4.5 Seguimiento y cambios

| ID | Pantalla | Componentes y acciones | HU |
|---|---|---|---|
| **P17** | Próximas visitas | Calendario/lista: fecha, servicio, prestador, estado; vista según permisos. | HU11, HU12, HU15 |
| **P18** | Registro de atención | Fecha, actividad y observaciones; **Registrar atención**. Permitido solo al profesional asignado. | HU12 |
| **P19** | Historial de atenciones | Fecha, servicio, responsable, estado; distinguir Pendiente / Realizada / Cancelada. | HU13 |
| **P20** | Reprogramar visita | Motivo, fecha original, fecha propuesta, disponibilidad y confirmación. | HU15 |
| **P21** | Reemplazar prestador | Prestador ausente, motivo, candidatos compatibles, aceptación del reemplazo y trazabilidad. | HU16 |

### 4.6 Navegación sugerida por rol

- **Paciente:** P01 → P02 → P06 → P07.
- **Familiar autorizado:** P01 → P03 → P09 → P13 → P17 → P19.
- **Profesional/Prestador:** P01 → P04 → (P10 → P12) / P08 / P16 → P18.
- **Coordinador:** P01 → P05 → P11 / P14 → P15 / P20 / P21.

---

## 5. Estados y reglas de negocio

| Entidad | Estados previstos | Regla clave |
|---|---|---|
| Prestador | Pendiente de revisión, Observado, Aprobado, Rechazado | Solo Aprobado puede aparecer en asignaciones. |
| Plan domiciliario | Borrador, Confirmado | Solo un profesional autorizado confirma el contenido clínico. |
| Solicitud | Pendiente de asignación, Pendiente de aceptación, Confirmada | La falta de disponibilidad no elimina la solicitud. |
| Visita | Confirmada, Realizada, Cancelada | Guardar el historial de cambios. |
| Reprogramación | Propuesta, Pendiente de confirmación, Confirmada | Conservar fecha y horario originales. |
| Autorización familiar | Activa, Revocada | Una autorización revocada no habilita consultas. |

---

## 6. Plan de pruebas: 30 escenarios Given/When/Then

**Convenciones:** `E1` = escenario principal; `E2` = alternativo/negativo. Las oraciones siguientes son **especificaciones de prueba**, no resultados ejecutados. Deben compararse con los criterios definitivos del TF1 y conservar su significado.

### 6.1 Sprint 1 — Registro y plan (HU01–HU05)

#### HU01 — Acceso por roles

**HU01-E1 — Principal**  
**Dado** que un familiar autorizado ingresó al entorno demostrativo,  
**Cuando** abre el menú del sistema,  
**Entonces** solo observa las opciones permitidas para su rol.

**HU01-E2 — Alternativo**  
**Dado** que un familiar autorizado utiliza su vista,  
**Cuando** intenta acceder a la verificación de prestadores,  
**Entonces** se informa que la operación está restringida y no puede acceder.

#### HU02 — Registro de paciente

**HU02-E1 — Principal**  
**Dado** que una persona de 18 años o más reside en uno de los cuatro distritos permitidos,  
**Cuando** completa los datos obligatorios y confirma su registro,  
**Entonces** se crea su perfil y puede continuar al flujo de autorización familiar.

**HU02-E2 — Alternativo**  
**Dado** que la persona es menor de edad o tiene un domicilio fuera de la cobertura inicial,  
**Cuando** intenta registrar su perfil,  
**Entonces** se muestra que la solicitud no cumple el alcance del servicio y no se completa el registro.

#### HU03 — Autorización familiar

**HU03-E1 — Principal**  
**Dado** que existe un paciente registrado,  
**Cuando** autoriza a un familiar indicando el alcance del permiso,  
**Entonces** el familiar puede consultar la información permitida.

**HU03-E2 — Alternativo**  
**Dado** que existe una autorización familiar activa,  
**Cuando** el paciente la revoca,  
**Entonces** el familiar ya no puede consultar la información restringida.

#### HU04 — Registro y confirmación de plan

**HU04-E1 — Principal**  
**Dado** que un profesional autorizado tiene un paciente seleccionado,  
**Cuando** completa las actividades, frecuencia, duración y demás datos obligatorios y confirma el plan,  
**Entonces** el plan queda Confirmado y se muestra su nombre y fecha.

**HU04-E2 — Alternativo**  
**Dado** que el plan tiene datos obligatorios incompletos,  
**Cuando** se intenta confirmar,  
**Entonces** se indican los campos faltantes y el plan no cambia a Confirmado.

#### HU05 — Consulta del plan

**HU05-E1 — Principal**  
**Dado** que un familiar autorizado está vinculado a un paciente con plan confirmado,  
**Cuando** consulta el plan,  
**Entonces** observa las actividades y distingue las Pendientes de las Realizadas.

**HU05-E2 — Alternativo**  
**Dado** que un paciente autorizado no tiene un plan registrado,  
**Cuando** el familiar abre la consulta,  
**Entonces** aparece un mensaje indicando que todavía no existe plan domiciliario.

### 6.2 Sprint 2 — Prestadores y programación (HU06–HU11)

#### HU06 — Incorporación de prestadores

**HU06-E1 — Principal**  
**Dado** que un prestador desea incorporarse,  
**Cuando** completa los servicios, cobertura y documentos requeridos,  
**Entonces** se registra su solicitud como Pendiente de revisión.

**HU06-E2 — Alternativo**  
**Dado** que falta un documento obligatorio,  
**Cuando** el prestador intenta enviar la solicitud,  
**Entonces** se informa qué documento falta y no se presenta la solicitud como completa.

#### HU07 — Verificación de prestadores

**HU07-E1 — Principal**  
**Dado** que existe una solicitud con documentación conforme,  
**Cuando** el coordinador la aprueba,  
**Entonces** el prestador queda Aprobado y puede ser considerado para asignación.

**HU07-E2 — Alternativo**  
**Dado** que la documentación es inconsistente,  
**Cuando** el coordinador observa o rechaza la solicitud,  
**Entonces** registra un motivo y el prestador no aparece como disponible para asignación.

#### HU08 — Disponibilidad

**HU08-E1 — Principal**  
**Dado** que un prestador está Aprobado,  
**Cuando** actualiza sus distritos y horarios,  
**Entonces** la disponibilidad se muestra actualizada.

**HU08-E2 — Alternativo**  
**Dado** que una franja ya está ocupada por una visita aceptada,  
**Cuando** el prestador intenta publicarla como libre,  
**Entonces** el sistema no permite que quede disponible para otra asignación.

#### HU09 — Solicitud de atención

**HU09-E1 — Principal**  
**Dado** que el plan incluye una actividad pendiente,  
**Cuando** el paciente o familiar autorizado selecciona el servicio, revisa el resumen y confirma,  
**Entonces** la solicitud queda Pendiente de asignación.

**HU09-E2 — Alternativo**  
**Dado** que no existe una actividad del plan apta para solicitar,  
**Cuando** el usuario intenta generar la solicitud,  
**Entonces** se informa la restricción y no se crea una solicitud desvinculada del plan.

#### HU10 — Asignación de prestador

**HU10-E1 — Principal**  
**Dado** que existe una solicitud y un prestador aprobado, compatible y disponible,  
**Cuando** el coordinador realiza la asignación,  
**Entonces** la solicitud cambia a Pendiente de aceptación.

**HU10-E2 — Alternativo**  
**Dado** que no existen prestadores compatibles disponibles,  
**Cuando** el coordinador busca asignar la visita,  
**Entonces** se informa la falta de opciones y la solicitud permanece Pendiente de asignación.

#### HU11 — Aceptación y rechazo de visitas

**HU11-E1 — Principal**  
**Dado** que hay una visita asignada a un prestador,  
**Cuando** el prestador la acepta,  
**Entonces** la visita queda Confirmada y el horario pasa a Ocupado.

**HU11-E2 — Alternativo**  
**Dado** que hay una visita asignada a un prestador,  
**Cuando** el prestador la rechaza e indica el motivo,  
**Entonces** la solicitud vuelve al coordinador para una nueva asignación.

### 6.3 Sprint 3 — Seguimiento y cambios (HU12, HU13, HU15, HU16)

#### HU12 — Registro de atención realizada

**HU12-E1 — Principal**  
**Dado** que una visita está Confirmada y el profesional asignado tiene acceso,  
**Cuando** registra la fecha, actividad y observaciones de la atención,  
**Entonces** la actividad queda Realizada y aparece vinculada al historial del paciente.

**HU12-E2 — Alternativo**  
**Dado** que un profesional no fue asignado a esa visita,  
**Cuando** intenta registrar la atención,  
**Entonces** se deniega la operación y no se modifica el estado de la actividad.

#### HU13 — Historial de atenciones

**HU13-E1 — Principal**  
**Dado** que un familiar conserva una autorización vigente,  
**Cuando** consulta el historial de su paciente,  
**Entonces** se muestran fecha, servicio, profesional responsable y estado de cada atención.

**HU13-E2 — Alternativo**  
**Dado** que el paciente revocó la autorización del familiar,  
**Cuando** ese familiar intenta abrir el historial,  
**Entonces** se restringe el acceso a la información del paciente.

#### HU15 — Reprogramación

**HU15-E1 — Principal**  
**Dado** que una visita confirmada requiere cambio de horario,  
**Cuando** el coordinador propone una fecha disponible e inicia su confirmación,  
**Entonces** se conserva el horario original y el cambio queda registrado con estado Pendiente de confirmación hasta su aceptación.

**HU15-E2 — Alternativo**  
**Dado** que no hay disponibilidad para la fecha propuesta,  
**Cuando** el coordinador intenta reprogramar,  
**Entonces** se informa la indisponibilidad y se mantiene la referencia a la visita original.

#### HU16 — Reemplazo de prestador

**HU16-E1 — Principal**  
**Dado** que el prestador asignado no podrá asistir y existe un sustituto aprobado y compatible,  
**Cuando** el coordinador lo asigna y el reemplazo acepta,  
**Entonces** la visita queda reasignada y conserva el historial de la asignación anterior.

**HU16-E2 — Alternativo**  
**Dado** que no hay reemplazos compatibles disponibles,  
**Cuando** el coordinador intenta buscar un sustituto,  
**Entonces** se informa la situación y la atención continúa pendiente sin perder el registro original.

---

## 7. Datos ficticios para pruebas

| Dato | Ejemplo de prueba | Finalidad |
|---|---|---|
| Paciente A | Adulto de 42 años, domicilio en Santiago de Surco | Flujo principal. |
| Paciente B | Adulto de 67 años, domicilio en Miraflores, sin plan | Escenario HU05-E2. |
| Paciente C | Persona de 17 años | Escenario negativo de edad HU02-E2. |
| Familiar A | Familiar con autorización activa para Paciente A | Consultas de plan e historial. |
| Familiar B | Familiar con autorización revocada | Denegación de acceso. |
| Profesional A | Enfermería, aprobado, disponible | Asignación y atención. |
| Profesional B | Rehabilitación, aprobado, disponible | Reemplazo/alternativa. |
| Profesional C | Enfermería, pendiente de verificación | Bloqueo de asignación. |
| Plan A | Cuatro sesiones de enfermería; dos Pendientes y dos Realizadas | Consulta, solicitud y seguimiento. |

Todos estos datos son **ficticios** y no corresponden a pacientes reales.

---

## 8. Registro de ejecución de pruebas

Una vez que se ejecute cada escenario, registrar el resultado; no completar como “Cumple” antes de probarlo.

### 8.1 Plantilla por caso

```markdown
### Caso HUxx-E1 o HUxx-E2
- **Historia:** HUxx — [Título]
- **Escenario:** [Principal / Alternativo]
- **Fecha de ejecución:** [DD/MM/AAAA]
- **Responsable de la prueba:** [Nombre]
- **Versión o enlace del MVP:** [Versión/enlace]
- **Datos de prueba:** [Registros ficticios]
- **Pasos ejecutados:** [Secuencia]
- **Resultado esperado:** [Then]
- **Resultado observado:** [Lo que ocurrió]
- **Estado:** [Cumple / No cumple / No evaluado]
- **Evidencia:** [Nombre de captura, vídeo o enlace]
- **Incidencia:** [ID si falló; de lo contrario, N/A]
- **Fecha de reprueba:** [Si hubo corrección]
- **Resultado de reprueba:** [Si aplica]
```

### 8.2 Matriz de control inicial (sin resultados inventados)

| Historias | Escenarios | Estado inicial del registro |
|---|---|---|
| HU01–HU05 | HUxx-E1 y HUxx-E2 | No evaluado hasta contar con resultados reales. |
| HU06–HU11 | HUxx-E1 y HUxx-E2 | No evaluado hasta contar con resultados reales. |
| HU12–HU13 | HUxx-E1 y HUxx-E2 | No evaluado hasta contar con resultados reales. |
| HU15–HU16 | HUxx-E1 y HUxx-E2 | No evaluado hasta contar con resultados reales. |

> **Evidencia mínima recomendada:** captura o video por caso, fecha, responsable, resultado observado, incidencia cuando proceda y evidencia de reprueba si hubo corrección.

---

## 9. Métricas y Definition of Done

### 9.1 Métricas para el MVP

| Métrica | Cálculo / condición | Meta de planificación |
|---|---|---|
| Escenarios conformes en primera ejecución | `(Escenarios que cumplen a la primera / Escenarios ejecutados por primera vez) × 100` | ≥ 90 % |
| Cobertura de los escenarios del MVP | `(Escenarios ejecutados / 30) × 100` | 100 % |
| Cumplimiento para cerrar una HU | HU-E1 y HU-E2 conformes y demás condiciones de DoD | 100 % por HU declarada Terminada |
| Incidencias críticas abiertas al cierre | Conteo de defectos críticos sin resolver | 0 |
| Incidencias altas abiertas al cierre | Conteo de defectos altos sin resolver | Objetivo general propuesto: ≤ 2; **ninguna historia afectada puede cerrarse mientras tenga un defecto alto abierto**. |
| Historias terminadas del compromiso | `(Historias que cumplen DoD / Historias comprometidas) × 100` | Meta de seguimiento propuesta: ≥ 80 % |
| Usabilidad (segunda ronda) | `(Intentos completados sin ayuda / Intentos evaluados) × 100` | ≥ 80 % (según el Project Charter) |

**Nota:** verificar los valores-meta finales contra la versión vigente de la sección 2.5.1 del TF1. Estas metas no son resultados alcanzados.

### 9.2 Ejemplo de cálculo (ilustrativo, no real)

Si **27 de 30** escenarios cumplieran en su primera ejecución: `(27 / 30) × 100 = 90 %`. Los tres escenarios con fallas todavía necesitarían corrección y reprueba antes de dar por terminadas las historias correspondientes.

### 9.3 Checklist de Definition of Done por historia

- [ ] El recorrido principal puede completarse de principio a fin.
- [ ] El escenario principal (E1) tiene resultado **Cumple** y evidencia.
- [ ] El escenario alternativo (E2) tiene resultado **Cumple** y evidencia.
- [ ] Los mensajes de error o restricción son comprensibles.
- [ ] Los permisos de acceso se representan de forma consistente.
- [ ] Se utilizan exclusivamente datos ficticios.
- [ ] Otro integrante revisó el recorrido y quedó registrado.
- [ ] La revisión de regresión no detectó fallos bloqueantes en recorridos relacionados.
- [ ] No hay incidencias críticas ni altas abiertas vinculadas a la historia.
- [ ] Se actualizaron la tarjeta de seguimiento y la documentación afectada.
- [ ] Si se muestran pagos, están identificados como simulados y no utilizan datos bancarios reales.

### 9.4 Registro de incidencias

| Campo | Valor por registrar |
|---|---|
| ID | INC-001, INC-002… |
| Historia/Escenario | HUxx-Exx |
| Resumen | Descripción breve del defecto |
| Severidad | Crítica / Alta / Media / Baja (según clasificación del TF1) |
| Fecha y responsable | Datos reales |
| Estado | Abierta / En corrección / Corregida / Verificada / Cerrada |
| Captura o video | Archivo/enlace |
| Reprueba y fecha | Resultado después de la corrección |

---

## 10. Organización por sprints y capacidad

### 10.1 Asignación funcional propuesta

| Fase | Historias | Entregable previsto |
|---|---|---|
| Sprint 1 | HU01–HU05 | Registro, autorización y consulta del plan. |
| Sprint 2 | HU06–HU11 | Incorporación de prestadores y programación de visitas. |
| Sprint 3 | HU12, HU13, HU15, HU16 | Seguimiento, reprogramación y reemplazos. |
| Sprint 4 | Verificación integral del MVP y correcciones | Regresión, criterios de aceptación, pruebas de usabilidad y cierre. |

> Esta asignación del Sprint 4 **es una recomendación de replanificación** y no debe reemplazar el cronograma histórico del informe sin declarar el cambio. Si HU14, HU17–HU20 ya fueron desarrolladas, debe registrarse su estado verdadero.

### 10.2 Capacidad y factor de enfoque (planificación del TF1)

- Equipo histórico planificado: **3 integrantes**.
- Dedicación: **8 horas semanales por integrante** durante 14 semanas = **336 horas brutas para todo el proyecto**.
- Capacidad bruta de los cuatro sprints: **168 horas** (48 + 48 + 48 + 24).
- Factor de enfoque planificado: **81,25 %**.
- Capacidad comprometible en historias: **136,5 horas** (39 + 39 + 39 + 19,5).
- Reserva para ceremonias: **21 horas**.
- Reserva para imprevistos: **10,5 horas**.

Estas cifras corresponden a **estimaciones**. Para afirmar ejecución se requieren horas reales por integrante y sprint y un registro del uso de la reserva.

### 10.3 Tabla para actualizar esfuerzo real

| Sprint | Brutas planificadas | Historias planificadas | Horas reales de historias | Ceremonias reales | Imprevistos reales | Desviación / justificación |
|---|---:|---:|---:|---:|---:|---|
| 1 | 48 | 39 | Pendiente | Pendiente | Pendiente | Pendiente |
| 2 | 48 | 39 | Pendiente | Pendiente | Pendiente | Pendiente |
| 3 | 48 | 39 | Pendiente | Pendiente | Pendiente | Pendiente |
| 4 | 24 | 19,5 | Pendiente | Pendiente | Pendiente | Pendiente |

---

## 11. Evaluación con posibles usuarios

El Project Charter contempla **dos rondas** de evaluación del prototipo con al menos **cinco participantes diferentes en total**, representando tanto pacientes/familiares como profesionales/proveedores. En la segunda ronda se busca que **al menos el 80 %** de los intentos de tareas aplicables se complete sin ayuda.

Para cada sesión debe guardarse:

- Rol o segmento del participante, sin datos identificables innecesarios.
- Fecha, modalidad y versión del prototipo.
- Tareas solicitadas y criterio de éxito.
- Resultado: sin ayuda / con ayuda / no completado.
- Observaciones de comprensión y dificultades.
- Mejoras propuestas y relación con la historia de usuario.

**No declarar sesiones realizadas ni porcentajes alcanzados si no se dispone de registros.**

---

## 12. Evidencias recomendadas para la entrega TF1

- [ ] Enlace de la versión del MVP utilizada en la evaluación.
- [ ] Capturas de las pantallas y de los recorridos integrados.
- [ ] Matriz de las 30 pruebas ejecutadas con resultado y evidencia.
- [ ] Registro de incidencias y capturas de repruebas.
- [ ] Matriz DoD por historia, firmada o identificada con revisor.
- [ ] Cuadro con métricas reales y comparación con las metas.
- [ ] Estados reales de las tareas e historias en el tablero del sprint.
- [ ] Registro de horas reales, eventos Scrum y uso de reservas.
- [ ] Evidencia de revisiones de riesgos durante los sprints.
- [ ] Evidencia de entrevistas/evaluaciones con usuarios, si se realizaron.
- [ ] Demostración o video explicativo para la exposición.

---

## 13. Ajustes necesarios en el documento TF1

| Sección del TF1 | Actualización necesaria |
|---|---|
| **2.2.1 — Product Backlog** | Diferenciar HU del MVP y HU complementarias; registrar motivo de la selección sin eliminar las 20 historias. |
| **2.2.2 — Sprint Backlog** | Actualizar estado de tareas/historias con evidencia real; no convertir automáticamente «Por hacer» en «Terminado». |
| **2.2.4 — Control de cambios** | Documentar replanificación del Sprint 4, si el equipo adopta el alcance reducido. |
| **2.3.1 — Planificación de Sprints** | Mostrar planificación vigente y ejecución real por sprint; explicar ajustes y uso del 81,25 %. |
| **2.3.2 — Cronograma** | Identificar fechas efectivas y desviaciones si hubo cambios. |
| **2.5.1 — Estrategias de Calidad** | Añadir datos de ejecución: porcentaje conforme, incidencias por severidad/sprint y comparación con metas. |
| **2.5.2 — DoD** | Registrar cumplimiento real por historia, responsable y evidencia. |
| **2.5.3 — Criterios de aceptación** | Conservar los 40 escenarios del Product Backlog original; documentar resultado de los 30 que corresponden a este MVP (los demás: fuera de versión/no evaluados, según corresponda). |
| **2.6.3 — Capacidad** | Mantener separadas las 336 horas brutas globales y las 168 horas brutas de sprints; agregar ejecución cuando esté documentada. |
| **2.7.3 — Control de riesgos** | Registrar qué riesgos se materializaron durante el MVP, medidas tomadas y seguimiento real. |
| **Anexos** | Incorporar capturas, reportes de prueba, métricas y enlaces cuando existan. |

---

## 14. Orden de implementación y cierre recomendado

1. **Inventariar lo construido**: comprobar las 21 pantallas propuestas frente al MVP disponible.
2. **Conectar roles y estados**: confirmar permisos y consistencia de información entre las vistas.
3. **Ejecutar los 30 escenarios**: documentar resultado, evidencia, fecha y revisor.
4. **Registrar y corregir incidencias**: priorizar primero bloqueos y errores de permisos.
5. **Reprobar y verificar regresión**: ninguna historia se considera terminada sin su DoD.
6. **Calcular métricas reales**: separar primera ejecución, resultados posteriores y escenarios no evaluados.
7. **Actualizar el TF1**: sprints, alcance, horas, calidad, riesgos y evidencias.
8. **Preparar la demostración**: mostrar un flujo completo y un caso alternativo de reprogramación/reemplazo.

### 14.1 Guion técnico para la demostración (sin atribuir resultados no comprobados)

1. **Inicio:** presentar VitaDev y la selección de roles (P01).
2. **Paciente:** registro y autorización de un familiar (P06–P07).
3. **Profesional:** creación y confirmación del plan (P08).
4. **Familiar:** consulta del plan y solicitud de visita (P09/P13).
5. **Coordinador:** asignación de prestador compatible (P14/P15).
6. **Prestador:** aceptación y registro de atención (P16/P18).
7. **Familiar:** consulta de la atención en el historial (P19).
8. **Coordinador:** demostración de una ausencia y su reprogramación o reemplazo (P20/P21).

---

## 15. Información real que falta para cerrar el informe de ejecución

Antes de afirmar que el MVP está terminado, confirmar:

1. ¿Qué pantallas y HU funcionan actualmente y cuáles son solo simulaciones navegables?
2. ¿Es un prototipo Figma o una aplicación con persistencia y lógica implementada?
3. ¿En qué fechas se realizaron las pruebas y quién fue el revisor?
4. ¿Qué escenarios cumplieron, fallaron o no se ejecutaron?
5. ¿Qué incidencias se presentaron y cuáles se corrigieron?
6. ¿Cuántas horas trabajó cada integrante y qué ceremonias se realizaron?
7. ¿Qué riesgos se materializaron durante el desarrollo?
8. ¿Qué evidencias existen (capturas, videos, Trello, actas, registros)?

**Criterio de integridad académica:** un plan, una maqueta, una funcionalidad construida y una funcionalidad probada son evidencias diferentes. Solo presentar como resultados alcanzados los que tengan soporte verificable.

---

*Documento de trabajo preparado a partir de la definición del MVP recomendada en esta conversación y de la organización de historias y secciones del TF1 compartida previamente. Los ejemplos de escenarios, pantallas y datos son propuestas operativas; deben cotejarse con el comportamiento real del MVP antes de usarse como resultados de evaluación.*
