# Puesta en producción de cuentas privadas

La migración 002 toma los datos preexistentes como datos de Nicki. Asigna su
cuenta a todos los clientes, turnos y cronómetros anteriores. Conserva los
identificadores, importes, estados, tiempos y vínculos. La cuenta reservada
`nicki` queda sin acceso hasta que se establezca su contraseña. Cada otra
cuenta comienza con listas vacías.

## Respaldo y ensayo

1. Identificar la rama y la base de producción en Neon. Usar la conexión directa
   y una cuenta administrativa. Verificar el esquema real y confirmar que los
   datos sin propietario pertenecen a Nicki.
2. Pausar las escrituras de la versión antigua antes del corte. Preparar una
   copia verificable con `pg_dump --format=custom --file=turnos-pre-cuentas.dump`,
   usando configuración de conexión y credenciales seguras fuera del repositorio.
   Conservar el archivo cifrado y con acceso restringido.
3. Restaurar el archivo en una base aislada con `pg_restore --exit-on-error`.
   Comparar conteos y comprobar datos de turnos, pagos y cronómetros. Aplicar
   `psql -v ON_ERROR_STOP=1 -f backend/migrations/002_private_accounts.sql` allí
   primero. La migración requiere PostgreSQL con `btree_gist` y permiso para
   crear y conceder el rol `booking_tenant`. Si el ensayo revela solapamientos
   preexistentes u otras diferencias de esquema, resolverlas con la propietaria
   antes del corte. La migración se revierte entera si falla.
4. Repetir sobre producción con un respaldo actualizado y verificado. Comprobar
   que se mantienen los conteos y las relaciones.

## Contraseñas y despliegue

Ejecutar `node scripts/account.js nicki` desde `backend`, pasando la contraseña
por stdin desde una entrada protegida. Usar el mismo comando con otro nombre
para aprovisionar otra cuenta o restablecer su contraseña. El restablecimiento
revoca sesiones. Usar una contraseña única de al menos 15 caracteres. Entregar
las credenciales por un canal privado. El API no habilita el registro público.

Antes de abrir el acceso público, invalidar las credenciales de base utilizadas
por **todas** las versiones antiguas del backend, incluidas las URLs históricas
de Vercel, y terminar las conexiones anteriores. Configurar una credencial de
ejecución nueva que pueda asumir `booking_tenant` y que tenga permisos sobre
cuentas, sesiones e intentos de login. Usar `APP_ORIGIN` con la URL HTTPS
principal del frontend. El frontend reenvía `/api` al backend para que la cookie
de sesión pertenezca al mismo sitio.

Publicar backend y frontend durante el corte. Verificar que una solicitud sin
sesión recibe 401 desde la nueva API y que las versiones anteriores ya no pueden
leer la base, que Nicki ve sus registros y que otra cuenta parte vacía y recibe
404 al solicitar IDs ajenos. Luego abrir el acceso y conservar el respaldo.
Si falla el corte, mantener el acceso bloqueado hasta corregirlo o restaurar
en una base separada e identificar el punto seguro de recuperación. Evitar
sobrescribir escrituras nuevas con un respaldo anterior.

La aplicación usa HTTPS en producción y verifica TLS hacia PostgreSQL. Las
contraseñas se guardan con scrypt y sal. Las sesiones se guardan del lado
servidor y expiran en 12 horas o en 30 días si se recuerda el dispositivo.
Los horarios laborales usan la fecha y hora local del turno. Se aplican a
reservas nuevas, cambios de fecha u hora y reactivaciones. Cada día admite
un tramo de trabajo y los turnos existentes siguen disponibles.

## Panel administrativo

Aplicar también `backend/migrations/003_account_administration.sql` sobre la
copia restaurada antes de usar el panel. Crear una cuenta administrativa
separada con `node scripts/account.js nombre-del-admin --admin`, pasando su
contraseña por stdin con el mismo método protegido descrito arriba. Reservar
esa cuenta para la administración del servicio. Configurar el rol de ejecución
para consultar y actualizar la metadata de cuentas y crear usuarios ordinarios.

Para un rol de ejecución dedicado `booking_runtime` creado con LOGIN y una
credencial nueva, los permisos mínimos ensayados son:

```sql
GRANT booking_tenant TO booking_runtime WITH INHERIT FALSE;
GRANT USAGE ON SCHEMA public TO booking_runtime;
CREATE POLICY booking_runtime_metadata ON app_accounts TO booking_runtime
  USING (true) WITH CHECK (true);
GRANT SELECT ON app_accounts TO booking_runtime;
GRANT INSERT (username, password_hash, temporary_password_until),
  UPDATE (password_hash, temporary_password_until, session_version, suspended_at,
          accent, avatar, work_hours, last_paid_on, subscription_due_on)
  ON app_accounts TO booking_runtime;
GRANT SELECT, INSERT, DELETE ON app_sessions TO booking_runtime;
GRANT SELECT, INSERT, UPDATE ON app_login_limits TO booking_runtime;
```

El rol de ejecución solo lee los turnos tras asumir `booking_tenant` dentro de
una transacción con el identificador de cuenta.

El administrador genera el usuario y comparte la contraseña temporal por un
canal privado. La contraseña se muestra al emitirla y vence en 48 horas. La
primera sesión solo permite definir una contraseña nueva o cerrar sesión.
Generar otra contraseña temporal revoca las sesiones anteriores.

Registrar, al confirmar el cobro, la fecha del último pago y el próximo
vencimiento. Los avisos se muestran dentro de la app desde siete días antes
del vencimiento, según la fecha de Cuiabá. Los vencimientos y las suspensiones
se gestionan por separado. La suspensión revoca sesiones y conserva los
registros. La reactivación habilita un nuevo inicio de sesión.
