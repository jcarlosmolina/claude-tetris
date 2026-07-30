---
description: Crea un git worktree aislado en .trees/[nombre] y ejecuta en él las instrucciones dadas
argument-hint: [instrucciones del requerimiento]
---

El usuario ha solicitado el siguiente trabajo, que debe implementarse en un worktree de git aislado del código principal:

"${ARGUMENTS}"

Sigue estos pasos:

1. A partir del requerimiento anterior, decide un nombre corto en kebab-case (2-4 palabras) que lo describa. Este será `[nombre]`.
2. Crea el worktree ejecutando: `git worktree add .trees/[nombre]` (crea una rama nueva con ese mismo nombre si no existe una rama adecuada; usa `git worktree add -b [nombre] .trees/[nombre]` si necesitas crear la rama explícitamente).
3. Cambia tu directorio de trabajo a `.trees/[nombre]` para todas las acciones siguientes de esta tarea — el resto de la implementación debe ocurrir exclusivamente ahí, sin tocar el checkout principal.
4. Implementa el requerimiento del usuario dentro de ese worktree.
5. Informa al usuario, de forma breve, el nombre del worktree/rama creado y un resumen de lo hecho.

No mezcles cambios de este trabajo con el árbol de trabajo principal.
