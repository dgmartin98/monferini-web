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

IF N'$(Confirmar)' <> N'VACIAR_DEMO' COLLATE Latin1_General_100_BIN2
    THROW 50001, 'Confirma con -v Confirmar=VACIAR_DEMO.', 1;

BEGIN TRANSACTION;

DECLARE @lock int;
EXEC @lock = sp_getapplock @Resource = N'MonferiniDemoFixtures', @LockMode = 'Exclusive', @LockOwner = 'Transaction';
IF @lock < 0 THROW 50002, 'No se pudo bloquear el vaciado de demostracion.', 1;

DELETE FROM Payments;
DELETE FROM Obligations;
DELETE FROM ContractRentAdjustments;
DELETE FROM ContractParties;
DELETE FROM RentalContracts;
DELETE FROM FinancialMovements;
DELETE FROM PropertyOperations;
DELETE FROM PropertyContacts;
DELETE FROM Properties;
DELETE FROM ContactRoles;
DELETE FROM Contacts;

COMMIT;
PRINT 'Se eliminaron todos los registros de negocio de MonferiniCrmDemo.';
