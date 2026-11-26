SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET NUMERIC_ROUNDABORT OFF;

IF DB_NAME() <> N'MonferiniCrmDemo'
    THROW 50000, 'Este script solo se puede ejecutar en MonferiniCrmDemo.', 1;

BEGIN TRANSACTION;

DECLARE @lock int;
EXEC @lock = sp_getapplock @Resource = N'MonferiniDemoFixtures', @LockMode = 'Exclusive', @LockOwner = 'Transaction';
IF @lock < 0 THROW 50001, 'No se pudo bloquear la carga de demostracion.', 1;

IF EXISTS (SELECT 1 FROM Contacts WHERE Name = N'[DEMO] Ana Robles' AND Notes = N'Demo Monferini v1')
BEGIN
    COMMIT;
    PRINT 'La demo ya tiene una carga de ejemplo. No se agregaron duplicados.';
    RETURN;
END;

IF EXISTS (SELECT 1 FROM Contacts) OR EXISTS (SELECT 1 FROM Properties) OR EXISTS (SELECT 1 FROM FinancialMovements)
    THROW 50002, 'La base demo ya tiene registros. Usa una base demo vacia para esta carga.', 1;

DECLARE @today date = CONVERT(date, SYSDATETIMEOFFSET() AT TIME ZONE 'Argentina Standard Time');
DECLARE @now datetimeoffset = SYSDATETIMEOFFSET() AT TIME ZONE 'UTC';
DECLARE @period char(7) = CONVERT(char(7), @today, 126);
DECLARE @contacts TABLE (Id int, Name nvarchar(120));
INSERT Contacts(Name, Email, Notes, CreatedAt, UpdatedAt)
OUTPUT inserted.ContactId, inserted.Name INTO @contacts
VALUES
    (N'[DEMO] Ana Robles', N'ana@example.invalid', N'Demo Monferini v1', @now, @now),
    (N'[DEMO] Bruno Lago', N'bruno@example.invalid', NULL, @now, @now),
    (N'[DEMO] Clara Varela', N'clara@example.invalid', NULL, @now, @now),
    (N'[DEMO] Diego Prado', N'diego@example.invalid', NULL, @now, @now),
    (N'[DEMO] Elena Pino', N'elena@example.invalid', NULL, @now, @now),
    (N'[DEMO] Taller Los Alerces', N'taller@example.invalid', NULL, @now, @now),
    (N'[DEMO] Felipe Mora', N'felipe@example.invalid', NULL, @now, @now);

DECLARE @ana int = (SELECT Id FROM @contacts WHERE Name = N'[DEMO] Ana Robles'),
        @bruno int = (SELECT Id FROM @contacts WHERE Name = N'[DEMO] Bruno Lago'),
        @clara int = (SELECT Id FROM @contacts WHERE Name = N'[DEMO] Clara Varela'),
        @diego int = (SELECT Id FROM @contacts WHERE Name = N'[DEMO] Diego Prado'),
        @elena int = (SELECT Id FROM @contacts WHERE Name = N'[DEMO] Elena Pino'),
        @taller int = (SELECT Id FROM @contacts WHERE Name = N'[DEMO] Taller Los Alerces'),
        @felipe int = (SELECT Id FROM @contacts WHERE Name = N'[DEMO] Felipe Mora');

INSERT ContactRoles(ContactId, RoleCode) VALUES
    (@ana, 'Owner'), (@ana, 'Landlord'), (@bruno, 'Tenant'), (@bruno, 'Buyer'), (@clara, 'Guarantor'),
    (@diego, 'Owner'), (@diego, 'Landlord'), (@diego, 'Seller'), (@elena, 'Tenant'), (@taller, 'Other'),
    (@felipe, 'Buyer'), (@felipe, 'Tenant');

DECLARE @properties TABLE (Id int, Kind nvarchar(16));
INSERT Properties(PropertyType, Address, AddressComplement, Neighborhood, City, Province, CoveredAreaM2)
OUTPUT inserted.PropertyId, inserted.PropertyType INTO @properties
VALUES
    ('Apartment', N'[DEMO] Pasaje del Jacarandá 120', N'2 B', N'Caballito', N'Buenos Aires', N'CABA', 65),
    ('House', N'[DEMO] Calle Los Tilos 840', NULL, N'Villa Urquiza', N'Buenos Aires', N'CABA', 112),
    ('Commercial', N'[DEMO] Avenida del Mirador 350', N'Local 1', N'Palermo', N'Buenos Aires', N'CABA', 44),
    ('Garage', N'[DEMO] Calle Las Magnolias 95', N'UF 14', N'Belgrano', N'Buenos Aires', N'CABA', 13),
    ('PH', N'[DEMO] Pasaje del Ceibo 510', N'Unidad 3', N'Almagro', N'Buenos Aires', N'CABA', 52);

DECLARE @ap int = (SELECT Id FROM @properties WHERE Kind = 'Apartment'),
        @house int = (SELECT Id FROM @properties WHERE Kind = 'House'),
        @local int = (SELECT Id FROM @properties WHERE Kind = 'Commercial'),
        @garage int = (SELECT Id FROM @properties WHERE Kind = 'Garage'),
        @ph int = (SELECT Id FROM @properties WHERE Kind = 'PH');

INSERT PropertyContacts(PropertyId, ContactId, RelationshipType) VALUES
    (@ap, @ana, 'Owner'), (@ap, @diego, 'Owner'), (@house, @diego, 'Owner'),
    (@local, @ana, 'Owner'), (@garage, @diego, 'Owner'), (@ph, @ana, 'Owner');

INSERT PropertyOperations(PropertyId, OperationType, Price, Currency, ExpensesAmount, Status, CreatedAt, UpdatedAt) VALUES
    (@ap, 'Rent', 500000, 'ARS', 65000, 'Closed', @now, @now),
    (@ap, 'Sale', 120000, 'USD', NULL, 'Paused', @now, @now),
    (@house, 'Sale', 185000, 'USD', NULL, 'Active', @now, @now),
    (@local, 'Rent', 850, 'USD', 80, 'Closed', @now, @now),
    (@garage, 'Sale', 18000, 'USD', NULL, 'Reserved', @now, @now),
    (@ph, 'Rent', 410000, 'ARS', 22000, 'Draft', @now, @now);

DECLARE @contracts TABLE (Id int, PropertyId int);
INSERT RentalContracts(PropertyId, StartDate, EndDate, MonthlyRent, Currency, Status)
OUTPUT inserted.RentalContractId, inserted.PropertyId INTO @contracts
VALUES
    (@ap, DATEADD(month,-5,@today), DATEADD(month,19,@today), 500000, 'ARS', 'Active'),
    (@local, DATEADD(month,-2,@today), DATEADD(month,10,@today), 850, 'USD', 'Active'),
    (@garage, DATEADD(month,-13,@today), DATEADD(month,-1,@today), 85000, 'ARS', 'Ended'),
    (@ph, DATEADD(month,1,@today), DATEADD(month,13,@today), 410000, 'ARS', 'Draft');

DECLARE @main int = (SELECT Id FROM @contracts WHERE PropertyId = @ap),
        @commercial int = (SELECT Id FROM @contracts WHERE PropertyId = @local),
        @ended int = (SELECT Id FROM @contracts WHERE PropertyId = @garage),
        @draft int = (SELECT Id FROM @contracts WHERE PropertyId = @ph);

INSERT ContractParties(RentalContractId, ContactId, Role) VALUES
    (@main,@ana,'Landlord'), (@main,@diego,'Landlord'), (@main,@bruno,'Tenant'), (@main,@clara,'Guarantor'),
    (@commercial,@ana,'Landlord'), (@commercial,@elena,'Tenant'), (@ended,@diego,'Landlord'),
    (@ended,@felipe,'Tenant'), (@draft,@ana,'Landlord'), (@draft,@felipe,'Tenant');

INSERT ContractRentAdjustments(RentalContractId, EffectiveDate, PreviousMonthlyRent, IncreasePercentage, NewMonthlyRent, Currency, Notes) VALUES
    (@main, DATEADD(day,-15,@today), 500000, 10, 550000, 'ARS', N'Aumento vigente.'),
    (@main, DATEADD(day,20,@today), 550000, 5, 577500, 'ARS', N'Aumento programado.');

DECLARE @obligations TABLE (Id int, Concept nvarchar(120));
INSERT Obligations(RentalContractId, Concept, Period, Amount, Currency, DueDate)
OUTPUT inserted.ObligationId, inserted.Concept INTO @obligations
VALUES
    (@main, N'Alquiler mensual', @period, 550000, 'ARS', DATEADD(day,7,@today)),
    (@main, N'Expensas', @period, 65000, 'ARS', DATEADD(day,-4,@today)),
    (@main, N'Depósito', NULL, 275000, 'ARS', DATEADD(day,20,@today)),
    (@commercial, N'Alquiler comercial', @period, 850, 'USD', DATEADD(day,-15,@today)),
    (@commercial, N'Expensas comerciales', @period, 80, 'USD', DATEADD(day,20,@today)),
    (@ended, N'Último alquiler', CONVERT(char(7), DATEADD(month,-1,@today), 126), 85000, 'ARS', DATEADD(month,-1,@today));

DECLARE @rent int = (SELECT Id FROM @obligations WHERE Concept = N'Alquiler mensual'),
        @commercialRent int = (SELECT Id FROM @obligations WHERE Concept = N'Alquiler comercial'),
        @lastRent int = (SELECT Id FROM @obligations WHERE Concept = N'Último alquiler');
INSERT Payments(ObligationId, Amount, PaidAt, PaymentMethod, ReceiptReference) VALUES
    (@rent, 200000, DATEADD(day,-2,@today), N'Transferencia', N'DEMO-001'),
    (@rent, 100000, DATEADD(day,-1,@today), N'Efectivo', N'DEMO-002'),
    (@commercialRent, 850, DATEADD(day,-15,@today), N'Transferencia', N'DEMO-003'),
    (@lastRent, 85000, DATEADD(month,-1,@today), N'Transferencia', N'DEMO-004');

INSERT FinancialMovements(MovementType, MovementDate, Concept, Category, Amount, Currency, ContactId, ContactRoleCode, PaymentMethod, ReceiptReference) VALUES
    ('Income', @today, N'Comisión de administración', N'Comisiones', 65000, 'ARS', @ana, 'Landlord', N'Transferencia', N'MOV-DEMO-001'),
    ('Expense', @today, N'Reparación de cerradura', N'Mantenimiento', 18500, 'ARS', @taller, 'Other', N'Transferencia', N'MOV-DEMO-002'),
    ('Expense', DATEADD(day,-1,@today), N'Servicio de fotografía', N'Publicidad', 12000, 'ARS', NULL, NULL, N'Efectivo', N'MOV-DEMO-003'),
    ('Income', @today, N'Comisión por operación comercial', N'Comisiones', 240, 'USD', @diego, 'Seller', N'Transferencia', N'MOV-DEMO-004'),
    ('Expense', @today, N'Servicio de publicación', N'Publicidad', 35, 'USD', NULL, NULL, N'Tarjeta', N'MOV-DEMO-005'),
    ('Income', DATEADD(month,-1,@today), N'Honorarios de tasación', N'Tasaciones', 30000, 'ARS', @felipe, NULL, N'Transferencia', N'MOV-DEMO-006');

COMMIT;
PRINT 'Datos ficticios cargados en MonferiniCrmDemo.';
