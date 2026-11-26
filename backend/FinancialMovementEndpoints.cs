using System.Globalization;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Monferini;

internal sealed record MovementInput(MovementType? MovementType, DateOnly? MovementDate, string? Concept,
    string? Category, decimal? Amount, Currency? Currency, int? ContactId, RoleCode? ContactRoleCode,
    string? PaymentMethod, string? ReceiptReference, string? Notes);

internal sealed record MovementResponse(int FinancialMovementId, MovementType MovementType, DateOnly MovementDate,
    string Concept, string? Category, decimal Amount, Currency Currency, int? ContactId, string? ContactName,
    RoleCode? ContactRoleCode, string? PaymentMethod, string? ReceiptReference, string? Notes, DateTimeOffset? ArchivedAt, string? ArchiveReason)
{
    public static MovementResponse From(FinancialMovement row, string? contactName) =>
        new(row.FinancialMovementId, row.MovementType, row.MovementDate, row.Concept, row.Category, row.Amount,
            row.Currency, row.ContactId, contactName, row.ContactRoleCode, row.PaymentMethod, row.ReceiptReference, row.Notes, row.ArchivedAt, row.ArchiveReason);
}

internal static class FinancialMovementEndpoints
{
    public static void MapFinancialMovements(this WebApplication app)
    {
        var routes = app.MapGroup("/api/financial-movements");
        routes.MapGet("", List);
        routes.MapGet("/{id:int}", async Task<IResult> (int id, ContactsDb db, CancellationToken cancellation) =>
        {
            var row = await db.Set<FinancialMovement>().AsNoTracking().Include(row => row.Contact)
                .SingleOrDefaultAsync(row => row.FinancialMovementId == id, cancellation);
            return row is null ? Results.NotFound() : Results.Ok(MovementResponse.From(row, row.Contact?.Name));
        });
        routes.MapPost("", (MovementInput input, ContactsDb db, CancellationToken cancellation) =>
            Save(null, input, db, cancellation));
        routes.MapPut("/{id:int}", (int id, MovementInput input, ContactsDb db, CancellationToken cancellation) =>
            Save(id, input, db, cancellation));
    }

    private static async Task<IResult> List(ContactsDb db, CancellationToken cancellation,
        string? period, DateOnly? from, DateOnly? to, MovementType? movementType, string? category,
        int? contactId, RoleCode? contactRoleCode)
    {
        if (from > to)
            return Invalid("dates", "La fecha final debe ser igual o posterior a la inicial.");

        var query = db.Set<FinancialMovement>().AsNoTracking().AsQueryable();
        if (PropertyValidation.Clean(period) is string month)
        {
            if (!DateOnly.TryParseExact(month + "-01", "yyyy-MM-dd", CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var first))
                return Invalid("period", "Ingresá el período en formato AAAA-MM.");
            var last = new DateOnly(first.Year, first.Month, DateTime.DaysInMonth(first.Year, first.Month));
            query = query.Where(row => row.MovementDate >= first && row.MovementDate <= last);
        }
        if (from is DateOnly start) query = query.Where(row => row.MovementDate >= start);
        if (to is DateOnly end) query = query.Where(row => row.MovementDate <= end);
        if (movementType is MovementType type) query = query.Where(row => row.MovementType == type);
        if (PropertyValidation.Clean(category) is string text)
            query = query.Where(row => row.Category != null && row.Category.Contains(text));
        if (contactId is int contact) query = query.Where(row => row.ContactId == contact);
        if (contactRoleCode is RoleCode role) query = query.Where(row => row.ContactRoleCode == role);

        var rows = await query.Include(row => row.Contact).OrderByDescending(row => row.MovementDate)
            .ThenByDescending(row => row.FinancialMovementId).ToListAsync(cancellation);
        var totals = Enum.GetValues<Currency>().Select(currency =>
        {
            var movements = rows.Where(row => row.Currency == currency && row.ArchivedAt == null);
            var income = movements.Where(row => row.MovementType == MovementType.Income).Sum(row => row.Amount);
            var expense = movements.Where(row => row.MovementType == MovementType.Expense).Sum(row => row.Amount);
            return new { Currency = currency, Income = income, Expense = expense, Difference = income - expense };
        });
        return Results.Ok(new { Rows = rows.Select(row => MovementResponse.From(row, row.Contact?.Name)), Totals = totals });
    }

    private static async Task<IResult> Save(int? id, MovementInput input, ContactsDb db, CancellationToken cancellation)
    {
        var concept = PropertyValidation.Clean(input.Concept);
        var errors = new Dictionary<string, string[]>();
        if (input.MovementType is null) errors["movementType"] = ["Elegí ingreso o egreso."];
        if (input.MovementDate is null) errors["movementDate"] = ["Ingresá la fecha del movimiento."];
        if (concept is null or { Length: > 120 }) errors["concept"] = ["Ingresá un concepto de hasta 120 caracteres."];
        if (input.Amount is null or <= 0 || !PropertyValidation.ValidDecimal(input.Amount))
            errors["amount"] = ["Ingresá un importe mayor a cero con hasta dos decimales."];
        if (input.Currency is null) errors["currency"] = ["Elegí la moneda."];
        if (input.ContactId is <= 0 || (input.ContactRoleCode.HasValue && !input.ContactId.HasValue))
            errors["contactId"] = ["Seleccioná un contacto válido para vincular el rol."];
        if (errors.Count > 0) return Results.ValidationProblem(errors);

        Contact? contact = null;
        if (input.ContactId is int contactId)
        {
            contact = await db.Contacts.AsNoTracking().Include(value => value.Roles)
                .SingleOrDefaultAsync(value => value.ContactId == contactId, cancellation);
            if (contact is null) return Invalid("contactId", "El contacto seleccionado no existe.");
            if (input.ContactRoleCode is RoleCode role && !contact.Roles.Any(value => value.RoleCode == role))
                return Invalid("contactRoleCode", "El rol debe estar asignado al contacto seleccionado.");
        }

        var movements = db.Set<FinancialMovement>();
        var row = id is null ? new FinancialMovement() : await movements.FindAsync([id.Value], cancellation);
        if (row is null) return Results.NotFound();
        if (row.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();
        if (contact?.ArchivedAt.HasValue == true && (row.ContactId != input.ContactId || row.ContactRoleCode != input.ContactRoleCode))
            return Results.Conflict(new { detail = "Elegí un contacto sin archivar para el nuevo vínculo." });
        row.MovementType = input.MovementType!.Value;
        row.MovementDate = input.MovementDate!.Value;
        row.Concept = concept!;
        row.Category = PropertyValidation.Clean(input.Category);
        row.Amount = input.Amount!.Value;
        row.Currency = input.Currency!.Value;
        row.ContactId = input.ContactId;
        row.ContactRoleCode = input.ContactRoleCode;
        row.PaymentMethod = PropertyValidation.Clean(input.PaymentMethod);
        row.ReceiptReference = PropertyValidation.Clean(input.ReceiptReference);
        row.Notes = PropertyValidation.Clean(input.Notes);
        if (id is null) movements.Add(row);
        try { await db.SaveChangesAsync(cancellation); }
        catch (DbUpdateConcurrencyException) { return Results.NotFound(); }
        catch (DbUpdateException error) when (IsContactConstraint(error, FinancialMovementModel.ContactRoleConstraint) ||
            IsContactConstraint(error, FinancialMovementModel.ContactConstraint))
        {
            return Results.Conflict(new { detail = "El contacto o su rol cambió. Actualizá la selección y volvé a intentar." });
        }

        var response = MovementResponse.From(row, contact?.Name);
        return id is null ? Results.Created($"/api/financial-movements/{row.FinancialMovementId}", response) : Results.Ok(response);
    }

    internal static bool IsContactConstraint(DbUpdateException error, string constraint) =>
        error.InnerException is SqlException { Number: 547 } sql &&
        sql.Message.Contains(constraint, StringComparison.Ordinal);

    private static IResult Invalid(string field, string message) =>
        Results.ValidationProblem(new Dictionary<string, string[]> { [field] = [message] });
}
