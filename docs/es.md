# Happiest Baby Snoo

Cuna inteligente Snoo: nivel de balanceo, ruido blanco y estados de sueño

## Instalación

1. En Gladys, abre **Integraciones** y luego la tienda de integraciones externas.
2. Busca **Happiest Baby Snoo** y haz clic en **Instalar**.
3. Espera a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abre la pestaña **Configuración** e introduce el **correo** y la **contraseña** de tu cuenta de la app Happiest Baby (Snoo). Se quedan en tu Gladys y solo se envían a Happiest Baby (conexión en la nube, requiere internet). Opcionalmente ajusta la **duración del ruido blanco** al iniciarlo desde Gladys (de 5 a 180 minutos). Guarda y pulsa **Probar la conexión**: la integración indica cuántos Snoo ha encontrado.

## Uso

Cada Snoo de la cuenta aparece en la pestaña Descubrimiento: añádelo a Gladys. Expone:

- **Balanceo** (encendido/apagado) y **Nivel de balanceo** (0 detenido, 1 base, 2 a 5 = niveles 1 a 4);
- **Mantener nivel**, para conservar el nivel actual (el Snoo debe estar en marcha);
- **Ruido blanco** (encendido/apagado);
- **Estado de sueño** (baseline, level1, timeout...) y **Tiempo restante** en segundos;
- **Clip de seguridad izquierdo / derecho abierto** (1 = clip suelto).

El estado es en directo (la integración escucha al Snoo a través de la nube) y se pide al Snoo su estado cada minuto. Los comandos requieren que el Snoo esté en línea.

## Escenas y paneles

- **Disparadores**: _Estado de sueño modificado_ (filtro por Snoo y nuevo estado), _El bebé llora_, _Clip de seguridad abierto_ (filtro por lado).
- **Acciones**: _Ajustar el nivel de balanceo_ (parada, base, niveles 1 a 4), _Ajustar el ruido blanco_ (encendido/apagado y duración), _Actualizar el estado_. Cada una devuelve `sent`.
- **Widget** _Cuna Snoo_: nivel, estado de sueño y ruido blanco, con botones de inicio / parada y de ruido blanco.

## Ayuda

¿Una pregunta o un problema? Pregunta en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abre una incidencia en el [repositorio de GitHub](https://github.com/gboulvin/gladys-happiest-baby-snoo/issues).

Integración no oficial, sin relación con Happiest Baby. Usa la misma API en la nube que la app Snoo, que Happiest Baby puede cambiar en cualquier momento.
