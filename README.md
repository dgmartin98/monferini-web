# CRM Inmobiliaria Monferini

Etapas 0 y 1. Agenda de contactos, inmuebles, propietarios y ofertas de venta o alquiler. La interfaz está en español y se adapta a pantallas chicas.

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

## Estructura

- `backend/` contiene la API ASP.NET Core, el modelo de Entity Framework Core y la migración inicial.
- `frontend/` contiene la interfaz Next.js y la conexión local con la API.
- `.config/dotnet-tools.json` fija la versión de la herramienta de migración.
- `CRM_Inmobiliaria_Monferini_Copilot.txt` contiene la guía de producto original.
