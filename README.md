# CRM Inmobiliaria Monferini

Contactos, inmuebles, ofertas de venta o alquiler y contratos de alquiler. La interfaz está en español y se adapta a pantallas chicas.

## Requisitos en Windows

- SDK de .NET 10 y Node.js 22 o 24 LTS con npm.
- SQL Server Express con autenticación de Windows. Los comandos usan la instancia habitual `SQLEXPRESS`. Si tu instancia tiene otro nombre, reemplazá `.\SQLEXPRESS` por el nombre que usás para conectarte.
- Permiso de tu usuario de Windows para conectarse a SQL Server y crear la base `MonferiniCrm`, o acceso de escritura a una base con ese nombre ya creada.

## Backend y base de datos

Abrí PowerShell en la raíz del proyecto y ejecutá:

```powershell
$env:ASPNETCORE_ENVIRONMENT = 'Development'
dotnet tool restore
dotnet user-secrets set --project .\backend\Monferini.Api.csproj 'ConnectionStrings:Monferini' 'Server=.\SQLEXPRESS;Database=MonferiniCrm;Trusted_Connection=True;TrustServerCertificate=True'
dotnet ef database update --project .\backend\Monferini.Api.csproj
dotnet run --project .\backend\Monferini.Api.csproj --no-launch-profile -- --urls http://127.0.0.1:5080
```

La primera migración crea `Contacts` y `ContactRoles`. La migración `AddPropertiesAndOperations` agrega `Properties`, `PropertyContacts` y `PropertyOperations` a la misma base. La aplicación espera al menos un rol válido por contacto. El backend guarda las fechas en UTC, recorta espacios externos y almacena como nulos los campos opcionales vacíos. La cadena de conexión queda en User Secrets para desarrollo. `TrustServerCertificate=True` se usa para el certificado de la instancia local.

## Frontend

En otra terminal, desde la raíz:

```powershell
Set-Location .\frontend
npm.cmd install
npm.cmd run dev
```

Abrí http://127.0.0.1:3000. Next.js reenvía las llamadas a la API local mediante una regla en `next.config.ts`. Mantené libres los puertos 3000 y 5080.

El servidor de desarrollo escucha solo en la computadora. Para verificar el diseño de celular, usá la vista de dispositivo del navegador. Esta versión es para desarrollo local y el acceso por internet queda pendiente de autenticación.

## Actualizar una instalación de Etapa 0

En la terminal donde corre la API, presioná Ctrl+C. Conservá esa misma terminal si configuraste `$env:ConnectionStrings__Monferini` ahí. Desde la raíz del proyecto, aplicá la migración y volvé a arrancar la API:

```powershell
dotnet ef database update --project .\backend\Monferini.Api.csproj
dotnet run --project .\backend\Monferini.Api.csproj --no-launch-profile -- --urls http://127.0.0.1:5080
```

La migración agrega tres tablas y conserva los contactos existentes. Si el frontend no muestra la opción **Inmuebles**, reinicialo con `npm.cmd run dev`. En **Inmuebles**, registrá una dirección, vinculá los contactos propietarios y agregá las ofertas desde la ficha del inmueble. El vínculo de propiedad se guarda para ese inmueble y se administra desde su ficha.

## Contratos de alquiler

Aplicá la migración `AddRentalContractsAndParties` con el mismo comando `dotnet ef database update` de los pasos anteriores. Reiniciá la API y el frontend, y abrí http://127.0.0.1:3000/contratos. El formulario vincula un inmueble y permite seleccionar contactos para cada rol del contrato.

## Obligaciones y pagos

Aplicá `AddObligationsAndPayments` con el mismo comando `dotnet ef database update` y reiniciá la API. En la ficha de **Contratos**, usá **Nueva obligación** y **Registrar pago**. Los pagos se cargan en la moneda de la obligación. El saldo y el estado se calculan al consultar, usando la fecha de Buenos Aires para el vencimiento.

## Búsqueda de contratos e historial de pagos

La opción **Historial de pagos** (http://127.0.0.1:3000/pagos) filtra por inmueble, contacto del contrato, período, vencimiento, fecha de pago y estado de la obligación. Al filtrar por fecha de pago se buscan obligaciones con algún pago dentro del rango y se muestra su desglose completo para conservar el contexto del saldo. Cada resultado enlaza a la ficha del contrato. En **Contratos** se puede filtrar el listado por inmueble, contacto y estado. Esta etapa usa las migraciones existentes.

## Aumentos de alquiler

Aplicá la migración `AddContractRentAdjustments` con `dotnet ef database update --project .\backend\Monferini.Api.csproj` y reiniciá la API. Abrí **Aumentos** (http://127.0.0.1:3000/aumentos) o el enlace de la ficha del contrato. Seleccioná un contrato, ingresá la fecha y el porcentaje, elegí **Calcular** y revisá la vista previa antes de guardar.

El nuevo alquiler se obtiene multiplicando el importe anterior por `(1 + porcentaje / 100)`, con redondeo a dos decimales y los medios centavos hacia arriba. El primer aumento parte del alquiler inicial. Los siguientes parten del último aumento guardado y se registran con fechas de vigencia crecientes. Cuando hay aumentos registrados, el monto inicial y la moneda se conservan al editar el contrato.

El alquiler vigente se calcula con el último aumento cuya fecha ya llegó en Buenos Aires. Si todavía no hay uno, se muestra el alquiler inicial. Las obligaciones y pagos siguen su circuito de carga manual.

## Ingresos y egresos generales

Aplicá la migración `AddFinancialMovements` con el mismo comando `dotnet ef database update` y reiniciá la API y el frontend. En **Movimientos** (http://127.0.0.1:3000/movimientos) podés registrar, consultar y editar ingresos y egresos generales. Los filtros por período, fechas, tipo, categoría, contacto y rol se pueden combinar. Los totales se calculan sobre el resultado filtrado y se muestran por separado para ARS y USD.

El rol elegido debe pertenecer al contacto. Si un movimiento usa un rol, editá primero el movimiento antes de quitar ese rol del contacto. Los cobros ya asentados en **Obligaciones y pagos** se consultan en **Historial de pagos** y se registran una sola vez.

## Datos de demostración

Con las migraciones aplicadas a `MonferiniCrmDemo`, ejecutá desde la raíz:

```powershell
sqlcmd -S '.\SQLEXPRESS' -E -C -b -d MonferiniCrmDemo -f 65001 -i .\scripts\demo\insertar.sql
```

La carga trae contactos con varios roles, inmuebles con copropietarios y ofertas, contratos activos y finalizados, obligaciones en distintos estados, pagos parciales, aumentos vigentes y futuros, y movimientos en ARS y USD. Una segunda ejecución reconoce la carga inicial y evita duplicados.

Para **borrar todos los registros de negocio de la demo**, incluidos los que hayas agregado desde la interfaz, ejecutá:

```powershell
sqlcmd -S '.\SQLEXPRESS' -E -C -b -d MonferiniCrmDemo -f 65001 -i .\scripts\demo\vaciar.sql -v Confirmar=VACIAR_DEMO
```

El vaciado conserva el esquema y el historial de migraciones. Ambos scripts comprueban el nombre de la base antes de modificar datos.

## Usuarios y bajas desde la aplicación

Aplicá `AddAccountsAndRecordArchives` a la base que va a usar la API. Si vas a probar con los ejemplos, configurá explícitamente la conexión a `MonferiniCrmDemo` en tu terminal de PowerShell:

```powershell
$env:ASPNETCORE_ENVIRONMENT = 'Development'
$env:ConnectionStrings__Monferini = 'Server=.\SQLEXPRESS;Database=MonferiniCrmDemo;Trusted_Connection=True;TrustServerCertificate=True'
dotnet ef database update --configuration Release --project .\backend\Monferini.Api.csproj
$env:CrmBootstrap__Username = 'admin'
$env:CrmBootstrap__Password = Read-Host 'Elegí una contraseña de al menos 12 caracteres' -MaskInput
dotnet run --configuration Release --project .\backend\Monferini.Api.csproj --no-launch-profile -- --urls http://127.0.0.1:5080
```

Liberá el puerto 5080 antes de arrancar la API. El usuario inicial se crea solo si la base todavía no tiene cuentas. En futuros arranques alcanza con configurar la conexión y el entorno de desarrollo. Al terminar el primer arranque, podés quitar las variables `CrmBootstrap__Username` y `CrmBootstrap__Password` de la terminal. Reiniciá el frontend para que tome las rutas nuevas y abrí http://127.0.0.1:3000.

- **Administrador** puede dar altas, editar, archivar o anular y gestionar usuarios desde **Usuarios**.
- **Operador** puede dar altas y editar.
- **Consulta** puede abrir los módulos y consultar los registros.

Las bajas conservan el registro, la fecha, el usuario y el motivo. Para anular una obligación, anulá primero sus pagos activos. Para corregir el importe o la fecha de un aumento, anulalo y registrá el ajuste correcto en orden de vigencia. Las notas de un aumento se pueden editar directamente. El vaciado por SQL conserva también las cuentas de usuario.

## Consultas, seguimientos e importación de Mercado Libre

Las migraciones `AddInquiriesAndFollowUps` y `AddInquiryImportSourceData` agregan consultas, seguimientos y la fila original de importaciones para revisar su origen. Aplicalas con:

```powershell
dotnet ef database update --project .\backend\Monferini.Api.csproj
```

En **Consultas y seguimientos** se pueden registrar y editar consultas y seguimientos, filtrar por contacto, estado y fechas, y consultar el historial desde la ficha del contacto o de una consulta. La API valida que una consulta y el seguimiento vinculado pertenezcan al mismo contacto.

En **Importar Excel**, cargá un archivo `.xlsx` (primera hoja, hasta 10 MB y 5000 filas), asigná las columnas y revisá cada fila antes de importarla. Las coincidencias por correo, teléfono o nombre se muestran como posibles duplicados; elegí un contacto existente o confirmá explícitamente la creación de uno nuevo y su rol. Ninguna fila se descarta en silencio. Se guarda la fila de origen en la consulta. El canal importado queda como `Portal`; las fechas reconocidas se conservan y, si no se selecciona una fecha, se usa el momento de importación.

La guía de circuito para revisar con Monferini está en [ALQUILERES_FLUJO_PARA_VALIDAR.md](ALQUILERES_FLUJO_PARA_VALIDAR.md). No se implementan liquidaciones ni reglas de negocio pendientes de confirmar.

## Estructura

- `backend/` contiene la API ASP.NET Core, el modelo de Entity Framework Core y la migración inicial.
- `frontend/` contiene la interfaz Next.js y la conexión local con la API.
- `.config/dotnet-tools.json` fija la versión de la herramienta de migración.
- `CRM_Inmobiliaria_Monferini_Copilot.txt` contiene la guía de producto y los prompts actualizados.
