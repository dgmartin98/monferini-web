using System.Globalization;
using Microsoft.EntityFrameworkCore;

namespace Monferini;

internal sealed record ObligationInput(string? Concept, string? Period, decimal? Amount, Currency? Currency,
    DateOnly? DueDate, string? Notes);

internal sealed record PaymentInput(decimal? Amount, DateOnly? PaidAt, string? PaymentMethod,
    string? ReceiptReference, string? Notes);

internal enum ObligationStatus { Pending, Partial, Paid, Overdue, Voided }

internal sealed record ObligationResponse(int ObligationId, string Concept, string? Period,
    decimal Amount, Currency Currency, DateOnly DueDate, string? Notes, decimal Balance,
    ObligationStatus Status, Payment[] Payments, DateTimeOffset? ArchivedAt, string? ArchiveReason)
{
    public static ObligationResponse From(Obligation row, DateOnly today, IEnumerable<Payment>? loadedPayments = null)
    {
        var payments = (loadedPayments ?? row.Payments)
            .OrderBy(payment => payment.PaidAt).ThenBy(payment => payment.PaymentId).ToArray();
        var balance = row.ArchivedAt.HasValue ? 0 : row.Amount - payments.Where(payment => payment.ArchivedAt == null).Sum(payment => payment.Amount);
        var status = row.ArchivedAt.HasValue ? ObligationStatus.Voided : balance <= 0 ? ObligationStatus.Paid :
            row.DueDate < today ? ObligationStatus.Overdue :
            balance < row.Amount ? ObligationStatus.Partial : ObligationStatus.Pending;

        return new(row.ObligationId, row.Concept, row.Period, row.Amount, row.Currency, row.DueDate,
            row.Notes, Math.Max(0m, balance), status, payments, row.ArchivedAt, row.ArchiveReason);
    }
}

internal static class RentalObligationEndpoints
{
    public static void MapRentalObligations(this WebApplication app)
    {
        app.MapGet("/api/rental-contracts/payment-history", GetPaymentHistory);
        var routes = app.MapGroup("/api/rental-contracts/{contractId:int}/obligations");
        routes.MapGet("", async Task<IResult> (int contractId, ContactsDb db, CancellationToken cancellation) =>
        {
            if (!await ContractExists(db, contractId, cancellation)) return Results.NotFound();
            var rows = await db.Set<Obligation>().AsNoTracking().Include(row => row.Payments)
                .Where(row => row.RentalContractId == contractId)
                .OrderBy(row => row.DueDate).ThenBy(row => row.ObligationId).ToListAsync(cancellation);
            var today = BusinessDate.Today();
            return Results.Ok(rows.Select(row => ObligationResponse.From(row, today)).ToArray());
        });

        routes.MapPost("", (int contractId, ObligationInput input, ContactsDb db, CancellationToken ct) =>
            SaveObligation(contractId, null, input, db, ct));
        routes.MapPut("/{obligationId:int}", (int contractId, int obligationId, ObligationInput input, ContactsDb db, CancellationToken ct) =>
            SaveObligation(contractId, obligationId, input, db, ct));
        routes.MapPost("/{obligationId:int}/payments", (int contractId, int obligationId, PaymentInput input, ContactsDb db, CancellationToken ct) =>
            SavePayment(contractId, obligationId, null, input, db, ct));
        routes.MapPut("/{obligationId:int}/payments/{paymentId:int}", (int contractId, int obligationId, int paymentId, PaymentInput input, ContactsDb db, CancellationToken ct) =>
            SavePayment(contractId, obligationId, paymentId, input, db, ct));
    }

    private static async Task<IResult> GetPaymentHistory(ContactsDb db, CancellationToken cancellation,
        int? propertyId, int? contactId, string? period, DateOnly? dueFrom, DateOnly? dueTo,
        DateOnly? paidFrom, DateOnly? paidTo, ObligationStatus? status)
    {
        if (dueFrom > dueTo || paidFrom > paidTo)
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["dates"] = ["La fecha final debe ser igual o posterior a la inicial."]
            });

        var contracts = db.Set<RentalContract>().AsNoTracking();
        if (propertyId is int property) contracts = contracts.Where(row => row.PropertyId == property);
        if (contactId is int contact) contracts = contracts.Where(row => row.Parties.Any(party => party.ContactId == contact));

        var obligations = db.Set<Obligation>().AsNoTracking();
        if (!string.IsNullOrWhiteSpace(period)) obligations = obligations.Where(row => row.Period == period);
        if (dueFrom is DateOnly firstDue) obligations = obligations.Where(row => row.DueDate >= firstDue);
        if (dueTo is DateOnly lastDue) obligations = obligations.Where(row => row.DueDate <= lastDue);
        if (paidFrom.HasValue || paidTo.HasValue)
            obligations = obligations.Where(row => row.Payments.Any(payment =>
                (paidFrom == null || payment.PaidAt >= paidFrom) &&
                (paidTo == null || payment.PaidAt <= paidTo)));

        var matches = await (
            from obligation in obligations
            join contract in contracts on obligation.RentalContractId equals contract.RentalContractId
            orderby obligation.DueDate descending, obligation.ObligationId descending
            select new
            {
                contract.RentalContractId,
                contract.Property.Address,
                contract.Property.AddressComplement,
                Obligation = obligation,
                Payments = obligation.Payments.ToArray()
            }).ToListAsync(cancellation);

        var today = BusinessDate.Today();
        var rows = matches.Select(row => new
        {
            row.RentalContractId,
            row.Address,
            row.AddressComplement,
            Obligation = ObligationResponse.From(row.Obligation, today, row.Payments)
        }).Where(row => status is null || row.Obligation.Status == status);
        return Results.Ok(rows.ToArray());
    }

    private static async Task<IResult> SaveObligation(int contractId, int? obligationId, ObligationInput input,
        ContactsDb db, CancellationToken cancellation)
    {
        var concept = PropertyValidation.Clean(input.Concept);
        var period = PropertyValidation.Clean(input.Period);
        var errors = new Dictionary<string, string[]>();
        if (concept is null or { Length: > 120 }) errors["concept"] = ["Ingresá un concepto de hasta 120 caracteres."];
        if (period is not null && (period.Length != 7 || !DateOnly.TryParseExact(
            period + "-01", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _)))
            errors["period"] = ["Ingresá el período en formato AAAA-MM."];
        if (!ValidAmount(input.Amount)) errors["amount"] = ["Ingresá un importe mayor a cero con hasta dos decimales."];
        if (input.Currency is null) errors["currency"] = ["Elegí la moneda."];
        if (input.DueDate is null) errors["dueDate"] = ["Ingresá el vencimiento."];
        if (errors.Count > 0) return Results.ValidationProblem(errors);
        await using var transaction = await db.Database.BeginTransactionAsync(cancellation);
        var contract = await RentalContractEndpoints.LockContract(db, contractId).SingleOrDefaultAsync(cancellation);
        if (contract is null) return Results.NotFound();
        if (contract.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();
        var row = obligationId is null ? new Obligation { RentalContractId = contractId } :
            await LockObligation(db, obligationId.Value).Include(value => value.Payments)
                .SingleOrDefaultAsync(value => value.RentalContractId == contractId, cancellation);
        if (row is null) return Results.NotFound();
        if (row.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();
        var paid = row.Payments.Where(payment => payment.ArchivedAt == null).Sum(payment => payment.Amount);
        if ((row.Payments.Count > 0 && input.Currency != row.Currency) || input.Amount < paid)
            return Results.Conflict(new { detail = "Con pagos registrados se conserva la moneda. El importe debe cubrir lo cobrado vigente." });
        row.Concept = concept!;
        row.Period = period;
        row.Amount = input.Amount!.Value;
        row.Currency = input.Currency!.Value;
        row.DueDate = input.DueDate!.Value;
        row.Notes = PropertyValidation.Clean(input.Notes);
        if (obligationId is null) db.Add(row);
        await db.SaveChangesAsync(cancellation);
        await transaction.CommitAsync(cancellation);
        return Results.Json(ObligationResponse.From(row, BusinessDate.Today()), statusCode: obligationId is null ? 201 : 200);
    }

    private static async Task<IResult> SavePayment(int contractId, int obligationId, int? paymentId, PaymentInput input,
        ContactsDb db, CancellationToken cancellation)
    {
        var errors = new Dictionary<string, string[]>();
        if (!ValidAmount(input.Amount)) errors["amount"] = ["Ingresá un importe mayor a cero con hasta dos decimales."];
        if (input.PaidAt is null) errors["paidAt"] = ["Ingresá la fecha del pago."];
        if (errors.Count > 0) return Results.ValidationProblem(errors);

        await using var transaction = await db.Database.BeginTransactionAsync(cancellation);
        var contract = await RentalContractEndpoints.LockContract(db, contractId).SingleOrDefaultAsync(cancellation);
        if (contract is null) return Results.NotFound();
        if (contract.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();
        var row = await LockObligation(db, obligationId).Include(value => value.Payments)
            .SingleOrDefaultAsync(value => value.RentalContractId == contractId, cancellation);
        if (row is null) return Results.NotFound();
        if (row.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();
        var payment = paymentId is null ? new Payment() : row.Payments.SingleOrDefault(value => value.PaymentId == paymentId);
        if (payment is null) return Results.NotFound();
        if (payment.ArchivedAt.HasValue) return RecordArchives.AlreadyArchived();

        var amount = input.Amount!.Value;
        if (amount > row.Amount - row.Payments.Where(value => value.ArchivedAt == null && value.PaymentId != paymentId).Sum(value => value.Amount))
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["amount"] = ["El pago supera el saldo pendiente de la obligación."]
            });

        payment.Amount = amount;
        payment.PaidAt = input.PaidAt!.Value;
        payment.PaymentMethod = PropertyValidation.Clean(input.PaymentMethod);
        payment.ReceiptReference = PropertyValidation.Clean(input.ReceiptReference);
        payment.Notes = PropertyValidation.Clean(input.Notes);
        if (paymentId is null) row.Payments.Add(payment);
        await db.SaveChangesAsync(cancellation);
        await transaction.CommitAsync(cancellation);
        return Results.Json(ObligationResponse.From(row, BusinessDate.Today()), statusCode: paymentId is null ? 201 : 200);
    }

    internal static IQueryable<Obligation> LockObligation(ContactsDb db, int id) =>
        db.Set<Obligation>().FromSqlInterpolated($"SELECT * FROM [Obligations] WITH (UPDLOCK) WHERE [ObligationId] = {id}");

    private static Task<bool> ContractExists(ContactsDb db, int id, CancellationToken cancellation) =>
        db.Set<RentalContract>().AnyAsync(row => row.RentalContractId == id, cancellation);

    private static bool ValidAmount(decimal? amount) => amount > 0 && PropertyValidation.ValidDecimal(amount);
}
