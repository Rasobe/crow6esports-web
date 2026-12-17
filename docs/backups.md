# Copias de seguridad de Supabase

El plan gratuito de Supabase no deja descargar copias, así que las hace GitHub Actions (`.github/workflows/backup.yml`):

- **Cuándo:** cada noche a las 03:17 UTC, y a mano desde la pestaña Actions ("Copia de seguridad de Supabase" → "Run workflow").
- **Qué guarda:** la base de datos en tres ficheros (`roles.sql`, `schema.sql` y `data.sql`), comprimidos y cifrados con age en un único `supabase-<fecha>.tar.gz.age`.
- **Qué no guarda:** los ficheros del almacenamiento (capturas de resultados y logos de equipos).
- **Dónde:** como artefacto de la ejecución, durante 30 días.
- **Si falla:** GitHub manda un correo a quien modificó el workflow por última vez.

El repositorio es público y cualquiera con cuenta de GitHub puede descargar los artefactos. Por eso la copia sale cifrada con una clave pública: el runner solo sabe cifrar, y para abrirla hace falta la clave privada, que no está en GitHub.

GitHub desactiva las tareas programadas de un repositorio público tras 60 días sin actividad. Si eso pasa, se reactivan desde la pestaña Actions.

## Puesta en marcha (una vez)

1. **Instalar age** en el Mac: `brew install age`. Hace falta la 1.4 o posterior, que genera claves post-cuánticas (`age1pq…`); el workflow usa la misma versión.
2. **Generar las claves:** `age-keygen -o crow6-backup.key`. El comando muestra la clave pública (`age1…`).
3. **Guardar la clave privada:** copia el contenido entero de `crow6-backup.key` en una nota segura de Bitwarden y borra el fichero. Sin ella no se puede abrir ninguna copia.
4. **Configurar GitHub** en Settings → Secrets and variables → Actions:
   - **Variables:** `BACKUP_AGE_RECIPIENT` con la clave pública `age1…`. No es secreta.
   - **Secrets:** `SUPABASE_DB_URL` con la cadena del **Session pooler**, que está en Supabase → Connect → Session pooler, con la contraseña de la base de datos. La conexión directa no sirve porque los runners de GitHub no tienen IPv6.
5. **Probar:** lanza el workflow a mano y descifra la copia siguiendo los pasos de abajo.

## Restaurar una copia

1. **Descargar:** desde la ejecución en la pestaña Actions, o con `gh run download <id> -n supabase-<fecha>`.
2. **Descifrar,** con la clave privada guardada en un fichero temporal:

   ```bash
   mkdir restore
   age -d -i crow6-backup.key supabase-<fecha>.tar.gz.age | tar -xzf - -C restore
   ```

3. **Cargar en un proyecto de Supabase nuevo y vacío,** nunca encima del de producción sin pensarlo antes:

   ```bash
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file restore/roles.sql \
     --file restore/schema.sql \
     --command 'SET session_replication_role = replica' \
     --file restore/data.sql \
     --dbname "<cadena de conexión del proyecto nuevo>"
   ```

   `session_replication_role = replica` desactiva los triggers mientras se cargan los datos, para que no se disparen avisos ni reinicios de revisiones.

4. **Comprobar los secretos de Vault** (`cron_minute_url` y `cron_secret`, ver §37 de la especificación de torneos): si no están, crearlos otra vez. Después, apuntar las variables de Vercel al proyecto nuevo.
5. **Borrar** la carpeta `restore` y el fichero de la clave privada.
